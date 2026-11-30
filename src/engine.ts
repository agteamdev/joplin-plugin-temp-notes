import joplin from 'api';
import {
	Deadline, NoteInfo, clearDeadline, getDeadline, listIndexedNotes, loadFolderIndex, loadNote,
	isInProtectedFolder, parseProtectedList,
} from './storage';
import { PluginSettings, readSettings } from './settings';
import { recordDeletion } from './log';

export interface TrackedNote {
	id: string;
	parent_id: string;
	title: string;
	is_todo: number;
	deadline: Deadline;
}

const PREFIX = '[temp-notes]';
const ORPHAN_TICKS_BEFORE_CLEANUP = 3;

// Never put note titles or bodies into the console log.
function info(msg: string) { console.info(`${PREFIX} ${msg}`); }
function warn(msg: string) { console.warn(`${PREFIX} ${msg}`); }

export class Engine {
	private timer: ReturnType<typeof setInterval> | null = null;
	private firstTick: ReturnType<typeof setTimeout> | null = null;
	private running = false;
	private orphans = new Map<string, number>();
	private tracked: TrackedNote[] = [];
	public onChange: () => void = () => {};

	getTracked(): TrackedNote[] {
		return this.tracked;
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

	async tick(execute = true): Promise<void> {
		if (this.running) return;
		this.running = true;
		try {
			const settings = await readSettings();
			const notes = await listIndexedNotes();
			const next: TrackedNote[] = [];
			const due: TrackedNote[] = [];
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
					id: n.id, parent_id: n.parent_id, title: n.title, is_todo: n.is_todo, deadline,
				};
				next.push(entry);
				if (now > deadline.at) due.push(entry);
			}

			// Drop counters for notes that are no longer indexed (deleted, or copies we cleaned).
			const indexed = new Set(notes.map(n => n.id));
			for (const id of [...this.orphans.keys()]) if (!indexed.has(id)) this.orphans.delete(id);

			this.tracked = next;

			if (execute && due.length) {
				const folders = await loadFolderIndex();
				const protectedTitles = parseProtectedList(settings.protectedNotebooks);
				for (const entry of due) {
					await this.processDue(entry, settings, () => isInProtectedFolder(entry.parent_id, folders, protectedTitles));
				}
				// Reflect deletions in the list.
				const remaining: TrackedNote[] = [];
				for (const e of this.tracked) {
					if (await getDeadline(e.id)) remaining.push(e);
				}
				this.tracked = remaining;
			}
		} catch (e) {
			warn(`tick failed: ${e instanceof Error ? e.message : String(e)}`);
		} finally {
			this.running = false;
			this.onChange();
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

		try {
			if (deadline.mode === 'permanent') {
				if (settings.cleanRevisions) {
					try {
						await joplin.data.delete(['notes', entry.id, 'revisions']);
					} catch (e) {
						warn(`could not delete revisions of ${entry.id}: ${e instanceof Error ? e.message : String(e)}`);
					}
				}
				await joplin.data.delete(['notes', entry.id], { permanent: 1 });
			} else {
				await joplin.data.delete(['notes', entry.id]);
			}
		} catch (e) {
			warn(`delete failed for ${entry.id}: ${e instanceof Error ? e.message : String(e)}`);
			return; // keep the deadline, try again next tick
		}

		// Clear the deadline so a note restored from the trash is not deleted again.
		await clearDeadline(entry.id);
		await recordDeletion(settings, {
			title: note.title, id: entry.id, deadline: deadline.at, deletedAt: Date.now(), mode: deadline.mode,
		});
		info(`deleted ${entry.id} (${deadline.mode})`);
	}
}
