import joplin from 'api';
import {
	Deadline, FolderIndex, NoteInfo, clearAutoMarker, clearDeadline, ensureMark, folderAndDescendants, getDeadline, hasAutoMarker,
	isInProtectedFolder, listIndexedNotes, listNotesInFolder, loadFolderIndex, loadNote, parseProtectedList,
	removeMark, setAutoMarker, setDeadline,
} from './storage';
import { AUTO_OFF, PluginSettings, readSettings } from './settings';
import { recordDeletion } from './log';
import { addMark, hasMark, stripMark } from './titleMark';
import { HOUR, floorToMinute } from './time';

export interface TrackedNote {
	id: string;
	parent_id: string;
	title: string;
	is_todo: number;
	todo_completed: number;
	deadline: Deadline;
}

export interface EngineStatus {
	waitingForSync: boolean; // expired notes exist, but no recent sync yet
	bulkPostponed: boolean; // the user declined a bulk deletion; it is offered again later
}

export type BulkAsker = (entries: TrackedNote[]) => Promise<boolean>;

const PREFIX = '[temp-notes]';
const ORPHAN_TICKS_BEFORE_CLEANUP = 3;
const BULK_REASK_MS = HOUR;

// Never put note titles or bodies into the console log.
function info(msg: string) { console.info(`${PREFIX} ${msg}`); }
function warn(msg: string) { console.warn(`${PREFIX} ${msg}`); }

export class Engine {
	private timer: ReturnType<typeof setInterval> | null = null;
	private firstTick: ReturnType<typeof setTimeout> | null = null;
	private running = false;
	private orphans = new Map<string, number>();
	private tracked: TrackedNote[] = [];

	private syncing = false;
	private lastSyncOk: number | null = null;
	private bulkDeclinedUntil = 0;
	private autoSeen = new Set<string>();

	public status: EngineStatus = { waitingForSync: false, bulkPostponed: false };
	public onChange: () => void = () => {};
	// Replaced by the UI: asks the user before a large batch is deleted.
	public askBulk: BulkAsker = async () => true;

	getTracked(): TrackedNote[] {
		return this.tracked;
	}

	noteSyncStart(): void {
		this.syncing = true;
	}

	noteSyncComplete(withErrors: boolean): void {
		this.syncing = false;
		if (!withErrors) this.lastSyncOk = Date.now();
	}

	resetAuto(): void {
		this.autoSeen.clear();
	}

	async start(): Promise<void> {
		await this.restartTimer();
		// First tick shortly after start, so overdue notes are handled on launch.
		this.firstTick = setTimeout(() => { void this.tick(); }, 10 * 1000);
	}

	async restartTimer(): Promise<void> {
		if (this.timer) clearInterval(this.timer);
		const s = await readSettings();
		this.timer = setInterval(() => { void this.tick(); }, s.tickMinutes * 60 * 1000);
	}

	stop(): void {
		if (this.timer) clearInterval(this.timer);
		if (this.firstTick) clearTimeout(this.firstTick);
	}

	// Rebuilds the in-memory list without deleting anything (used after edits).
	async refresh(): Promise<void> {
		await this.tick(false);
	}

	private async syncConfigured(): Promise<boolean> {
		try {
			const values = await joplin.settings.globalValues(['sync.target']);
			return Number(values && values[0]) > 0;
		} catch (_e) {
			return false; // unknown: do not block deletions forever
		}
	}

	private async syncAllows(settings: PluginSettings): Promise<boolean> {
		if (settings.syncGuardMinutes <= 0) return true;
		if (!(await this.syncConfigured())) return true;
		if (this.syncing || this.lastSyncOk === null) return false;
		return Date.now() - this.lastSyncOk <= settings.syncGuardMinutes * 60 * 1000;
	}

	async tick(execute = true): Promise<void> {
		if (this.running) return;
		this.running = true;
		try {
			const settings = await readSettings();
			const protectedTitles = parseProtectedList(settings.protectedNotebooks);

			let folders: FolderIndex | null = null;
			const getFolders = async () => (folders = folders || await loadFolderIndex());

			// New notes in the automatic notebook get their deadline before the list is built.
			const autoActive = settings.autoNotebook !== AUTO_OFF && settings.autoConfirmed === settings.autoNotebook;
			if (autoActive) await this.scanAuto(settings, await getFolders(), protectedTitles);

			const notes = await listIndexedNotes();
			const entries: TrackedNote[] = [];
			const now = Date.now();

			for (const n of notes) {
				if (n.deleted_time > 0) {
					// Deleted by the user (or by us): drop the leftover record.
					await clearDeadline(n.id);
					this.orphans.delete(n.id);
					continue;
				}
				const deadline = await getDeadline(n.id);
				if (!deadline) {
					// Tagged but no data. Data may still be syncing, so wait a few ticks.
					const count = (this.orphans.get(n.id) || 0) + 1;
					this.orphans.set(n.id, count);
					if (count >= ORPHAN_TICKS_BEFORE_CLEANUP) {
						await clearDeadline(n.id);
						this.orphans.delete(n.id);
					}
					continue;
				}
				this.orphans.delete(n.id);
				const entry: TrackedNote = {
					id: n.id, parent_id: n.parent_id, title: n.title, is_todo: n.is_todo,
					todo_completed: n.todo_completed, deadline,
				};
				entries.push(entry);
			}

			// An automatic deadline goes away when its note is moved out of the notebook that created it.
			const next: TrackedNote[] = [];
			const memberOf = new Map<string, Set<string>>();
			for (const entry of entries) {
				const origin = entry.deadline.autoFolder;
				if (origin) {
					const f = await getFolders();
					if (f.byId.has(origin)) { // if the notebook itself is gone, leave the deadline alone
						if (!memberOf.has(origin)) memberOf.set(origin, folderAndDescendants(origin, f));
						if (!memberOf.get(origin)!.has(entry.parent_id)) {
							await clearDeadline(entry.id);
							await clearAutoMarker(entry.id); // moving it back in later schedules it again
							info(`removed the automatic deadline of ${entry.id}: moved out of its notebook`);
							continue;
						}
					}
				}
				next.push(entry);
			}
			const due = next.filter(e => now > e.deadline.at);

			// Drop counters for notes that are no longer indexed (deleted, or copies we cleaned).
			const indexed = new Set(notes.map(n => n.id));
			for (const id of [...this.orphans.keys()]) if (!indexed.has(id)) this.orphans.delete(id);

			await this.reconcileMarks(settings, next);
			this.tracked = next;

			if (execute && due.length) {
				const f = await getFolders();
				const isProtected = (e: TrackedNote) => isInProtectedFolder(e.parent_id, f, protectedTitles);
				const candidates = due.filter(e =>
					!isProtected(e) && !(e.is_todo && e.todo_completed > 0 && settings.completedTodo === 'skip'));

				let proceed = candidates.length > 0;
				this.status.waitingForSync = false;
				this.status.bulkPostponed = false;

				if (proceed && !(await this.syncAllows(settings))) {
					this.status.waitingForSync = true;
					proceed = false;
					info(`${candidates.length} expired note(s) wait for a recent sync`);
				}
				if (proceed && settings.bulkConfirmCount > 0 && candidates.length > settings.bulkConfirmCount) {
					if (Date.now() < this.bulkDeclinedUntil) {
						proceed = false;
					} else if (!(await this.askBulk(candidates))) {
						this.bulkDeclinedUntil = Date.now() + BULK_REASK_MS;
						proceed = false;
					}
					this.status.bulkPostponed = !proceed;
				}

				if (proceed) {
					for (const entry of candidates) await this.processDue(entry, settings, () => isProtected(entry));
					const remaining: TrackedNote[] = [];
					for (const e of this.tracked) {
						if (await getDeadline(e.id)) remaining.push(e);
					}
					this.tracked = remaining;
				}
			} else if (execute) {
				this.status.waitingForSync = false;
				this.status.bulkPostponed = false;
			}
		} catch (e) {
			warn(`tick failed: ${e instanceof Error ? e.message : String(e)}`);
		} finally {
			this.running = false;
			this.onChange();
		}
	}

	// Keeps the optional title mark in line with the setting.
	private async reconcileMarks(settings: PluginSettings, tracked: TrackedNote[]): Promise<void> {
		for (const e of tracked) {
			if (settings.markTitles && !hasMark(e.title)) {
				await ensureMark(e.id);
				e.title = addMark(e.title);
			} else if (!settings.markTitles && hasMark(e.title)) {
				await removeMark(e.id);
				e.title = stripMark(e.title);
			}
		}
	}

	private async processDue(entry: TrackedNote, settings: PluginSettings, isProtected: () => boolean): Promise<void> {
		// Re-check right before deleting: the note may have changed since the scan.
		const note: NoteInfo | null = await loadNote(entry.id);
		if (!note) {
			await clearDeadline(entry.id);
			return;
		}
		if (note.deleted_time > 0) {
			await clearDeadline(entry.id);
			return;
		}
		const deadline = await getDeadline(entry.id);
		if (!deadline) return;
		if (!(Date.now() > deadline.at)) return; // deadline was moved
		if (isProtected()) {
			info(`skipped ${entry.id}: protected notebook`);
			return;
		}
		if (note.is_todo && note.todo_completed > 0 && settings.completedTodo === 'skip') {
			info(`skipped ${entry.id}: completed to-do`);
			return;
		}

		if (settings.editGuardMinutes > 0 && note.updated_time > 0
			&& Date.now() - note.updated_time < settings.editGuardMinutes * 60 * 1000) {
			info(`postponed ${entry.id}: edited in the last ${settings.editGuardMinutes} minute(s)`);
			return; // try again on a later check, once the note has been left alone
		}

		try {
			if (deadline.mode === 'permanent') {
				if (settings.cleanRevisions) {
					try {
						await joplin.data.delete(['notes', entry.id, 'revisions']);
					} catch (e) {
						warn(`could not delete revisions of ${entry.id}: ${e instanceof Error ? e.message : String(e)}`);
					}
				}
				// The data API takes query values as strings: the route compares with '1', so a number would not match.
				await joplin.data.delete(['notes', entry.id], { permanent: '1' });
			} else {
				// The note may be restored later: give it back its plain title.
				await removeMark(entry.id);
				await joplin.data.delete(['notes', entry.id]);
			}
		} catch (e) {
			warn(`delete failed for ${entry.id}: ${e instanceof Error ? e.message : String(e)}`);
			return; // keep the deadline, try again next tick
		}

		// Check the outcome: a "permanent" deletion must really leave nothing behind.
		let outcome: Deadline['mode'] = deadline.mode;
		if (deadline.mode === 'permanent' && await loadNote(entry.id)) {
			outcome = 'trash';
			warn(`permanent deletion of ${entry.id} ended in the trash`);
		}

		// Clear the deadline so a note restored from the trash is not deleted again.
		await clearDeadline(entry.id);
		await recordDeletion(settings, {
			title: note.title, id: entry.id, deadline: deadline.at, deletedAt: Date.now(), mode: outcome,
		});
		info(`deleted ${entry.id} (${outcome})`);
	}

	// ---- automatic deadline for a chosen notebook --------------------------

	private async notesOfAutoNotebook(folderId: string, folders: FolderIndex, protectedTitles: Set<string>): Promise<NoteInfo[]> {
		const result: NoteInfo[] = [];
		if (!folders.byId.has(folderId)) return result;
		for (const fid of folderAndDescendants(folderId, folders)) {
			if (isInProtectedFolder(fid, folders, protectedTitles)) continue;
			for (const n of await listNotesInFolder(fid)) if (!(n.deleted_time > 0)) result.push(n);
		}
		return result;
	}

	// Applies the automatic deadline once per note. A note that already has a deadline keeps it.
	private async autoApply(noteId: string, settings: PluginSettings, withDeadline: boolean, folderId: string): Promise<void> {
		if (await hasAutoMarker(noteId)) return;
		if (withDeadline && !(await getDeadline(noteId))) {
			await setDeadline(noteId, {
				at: floorToMinute(Date.now()) + settings.autoHours * HOUR, mode: settings.autoMode, autoFolder: folderId,
			});
		}
		await setAutoMarker(noteId);
	}

	private async scanAuto(settings: PluginSettings, folders: FolderIndex, protectedTitles: Set<string>): Promise<void> {
		for (const n of await this.notesOfAutoNotebook(settings.autoNotebook, folders, protectedTitles)) {
			if (this.autoSeen.has(n.id)) continue;
			await this.autoApply(n.id, settings, true, settings.autoNotebook);
			this.autoSeen.add(n.id);
		}
	}

	// Notes already in the notebook that were never handled (used before the first activation).
	async autoUnhandled(folderId: string, settings: PluginSettings): Promise<string[]> {
		const folders = await loadFolderIndex();
		const ids: string[] = [];
		for (const n of await this.notesOfAutoNotebook(folderId, folders, parseProtectedList(settings.protectedNotebooks))) {
			if (!(await hasAutoMarker(n.id))) ids.push(n.id);
		}
		return ids;
	}

	// First activation: either schedule the existing notes too, or just mark them as handled.
	async autoSetup(folderId: string, settings: PluginSettings, applyToExisting: boolean): Promise<void> {
		const folders = await loadFolderIndex();
		for (const n of await this.notesOfAutoNotebook(folderId, folders, parseProtectedList(settings.protectedNotebooks))) {
			await this.autoApply(n.id, settings, applyToExisting, folderId);
		}
		this.resetAuto();
	}
}
