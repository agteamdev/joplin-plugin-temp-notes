import joplin from 'api';
import { t } from './i18n';
import { readSettings } from './settings';
import {
	Deadline, Mode, NoteInfo, clearDeadline, extendDeadline, folderAndDescendants, getDeadline, isInProtectedFolder,
	loadFolderIndex, loadNote, parseProtectedList, restoreFromTrash, setDeadline,
} from './storage';
import { stripMark } from './titleMark';
import {
	HOUR, DAY, Units, floorToMinute, formatLocal, formatRemaining, parseLocalDateTime, toDateInput, toTimeInput,
} from './time';
import { LogRow, buildDialogHtml, buildListHtml, buildLogHtml } from './dialogHtml';
import { clearLog, readLog } from './log';
import { Engine, TrackedNote } from './engine';
import { AUTO_OFF } from './settings';

// Phones fit only two or three dialog buttons in a row (Joplin does not wrap them), so on mobile
// the dialogs use fewer buttons and the list takes its action from a selector inside the dialog.
let mobile = false;
export function setMobile(value: boolean): void {
	mobile = value;
}

export interface Dialogs {
	deadline: string;
	list: string;
	log: string;
}

export async function createDialogs(): Promise<Dialogs> {
	const deadline = await joplin.views.dialogs.create('tempNotesDeadlineDialog');
	await joplin.views.dialogs.addScript(deadline, './webview/dialog.css');
	await joplin.views.dialogs.addScript(deadline, './webview/dialog.js');
	const list = await joplin.views.dialogs.create('tempNotesListDialog');
	await joplin.views.dialogs.addScript(list, './webview/dialog.css');
	await joplin.views.dialogs.addScript(list, './webview/dialog.js');
	const log = await joplin.views.dialogs.create('tempNotesLogDialog');
	await joplin.views.dialogs.addScript(log, './webview/dialog.css');
	await joplin.views.dialogs.addScript(log, './webview/dialog.js');
	return { deadline, list, log };
}

async function message(text: string): Promise<void> {
	await joplin.views.dialogs.showMessageBox(text);
}

// showMessageBox returns the clicked button index: 0 = OK, 1 = Cancel.
async function confirm(text: string): Promise<boolean> {
	return (await joplin.views.dialogs.showMessageBox(text)) === 0;
}

function truthy(v: unknown): boolean {
	return v === true || v === '1' || v === 'true' || v === 'on';
}

export async function runSetDeadlineFlow(dialogs: Dialogs, engine: Engine, noteIds: string[]): Promise<void> {
	const settings = await readSettings();

	// 1. Keep only real notes/to-dos that are not in the trash or in conflict.
	const loaded: NoteInfo[] = [];
	for (const id of noteIds) {
		const n: any = await loadNote(id);
		if (n && !n.is_conflict && !(n.deleted_time > 0)) loaded.push(n);
	}
	if (!loaded.length) {
		await message(t('err.noNotes'));
		return;
	}

	// 2. Drop notes in protected notebooks.
	const folders = await loadFolderIndex();
	const protectedTitles = parseProtectedList(settings.protectedNotebooks);
	const notes = loaded.filter(n => !isInProtectedFolder(n.parent_id, folders, protectedTitles));
	const skipped = loaded.length - notes.length;
	if (!notes.length) {
		await message(t('err.allProtected'));
		return;
	}
	if (skipped > 0) await message(t('info.someProtected', { n: skipped }));

	// 3. Initial dialog values: existing deadline of the first note, else now + 24 h.
	const existing: (Deadline | null)[] = [];
	for (const n of notes) existing.push(await getDeadline(n.id));
	const first = existing[0];
	const hasAny = existing.some(Boolean);
	const initialAt = first ? first.at : floorToMinute(Date.now()) + DAY;
	const state = {
		noteTitle: stripMark(notes[0].title),
		count: notes.length,
		date: toDateInput(initialAt),
		time: toTimeInput(initialAt),
		permanent: (first ? first.mode : settings.defaultMode) === 'permanent',
		error: '',
	};

	const handle = dialogs.deadline;
	await joplin.views.dialogs.setButtons(handle, mobile
		? [
			// Removing a deadline on a phone: open the list and choose "Remove deadline".
			{ id: 'ok', title: t('dialog.ok') },
			{ id: 'cancel', title: t('dialog.cancel') },
			{ id: 'list', title: t('dialog.listBtn') },
		]
		: [
			{ id: 'ok', title: t('dialog.ok') },
			{ id: 'cancel', title: t('dialog.cancel') },
			...(hasAny ? [{ id: 'remove', title: t('dialog.remove') }] : []),
			{ id: 'list', title: t('dialog.listBtn') },
		]);

	for (;;) {
		await joplin.views.dialogs.setHtml(handle, buildDialogHtml(state));
		const result: any = await joplin.views.dialogs.open(handle);

		if (result.id === 'cancel') return;

		if (result.id === 'list') {
			await runListFlow(dialogs, engine);
			return;
		}

		if (result.id === 'remove') {
			for (const n of notes) await clearDeadline(n.id);
			await engine.refresh();
			return;
		}

		const form = (result.formData && result.formData.tnForm) || {};
		state.date = String(form.date || '');
		state.time = String(form.time || '');
		state.permanent = truthy(form.permanent);

		const at = parseLocalDateTime(state.date, state.time);
		if (at === null) { state.error = t('err.invalid'); continue; }
		if (at <= Date.now()) { state.error = t('err.past'); continue; }
		state.error = '';

		if (at - Date.now() < HOUR && !(await confirm(t('confirm.short')))) continue;

		if (state.permanent && settings.warnPermanent && !settings.permanentConfirmed) {
			if (!(await confirm(t('confirm.firstPermanent')))) continue;
			await joplin.settings.setValue('permanentConfirmed', true);
		}

		const mode: Mode = state.permanent ? 'permanent' : 'trash';
		for (const n of notes) await setDeadline(n.id, { at, mode });
		await engine.refresh();
		return;
	}
}

function units(): Units {
	return {
		d: t('unit.d'), h: t('unit.h'), min: t('unit.min'),
		lessThanMinute: t('remaining.lessThanMinute'), now: t('remaining.now'),
	};
}

// Lists every note with a deadline; the buttons act on the selected row.
export async function runListFlow(dialogs: Dialogs, engine: Engine): Promise<void> {
	for (;;) {
		await engine.refresh();
		const now = Date.now();
		const u = units();
		const rows = engine.getTracked()
			.slice()
			.sort((a, b) => a.deadline.at - b.deadline.at)
			.map(n => ({
				id: n.id,
				title: stripMark(n.title),
				remaining: formatRemaining(n.deadline.at - now, u),
				deadline: formatLocal(n.deadline.at),
				permanent: n.deadline.mode === 'permanent',
				modeLabel: t(n.deadline.mode === 'permanent' ? 'panel.permanent' : 'panel.trash'),
			}));
		const notices: string[] = [];
		if (engine.status.waitingForSync) notices.push(t('list.waitSync'));
		if (engine.status.bulkPostponed) notices.push(t('list.bulkPostponed'));

		await joplin.views.dialogs.setHtml(dialogs.list, buildListHtml(rows, notices, mobile && rows.length > 0));
		await joplin.views.dialogs.setButtons(dialogs.list, mobile
			? [
				...(rows.length ? [{ id: 'ok', title: t('dialog.ok') }] : []),
				// The Tools menu does not exist on a phone, so the log is reached from here.
				{ id: 'log', title: t('list.logBtn') },
				{ id: 'close', title: t('list.close') },
			]
			: [
				...(rows.length ? [
					{ id: 'edit', title: t('list.edit') },
					{ id: 'plus1h', title: t('list.plus1h') },
					{ id: 'plus1d', title: t('list.plus1d') },
					{ id: 'remove', title: t('list.remove') },
				] : []),
				{ id: 'close', title: t('list.close') },
			]);
		const result: any = await joplin.views.dialogs.open(dialogs.list);
		if (result.id === 'close') return;
		if (result.id === 'log') {
			await showLog(dialogs);
			continue;
		}

		const form = (result.formData && result.formData.tnList) || {};
		const id = String(form.sel || '');
		if (!id) continue;
		// Desktop: the pressed button is the action. Phone: OK, with the action chosen inside the dialog.
		const action = mobile ? String(form.action || 'edit') : String(result.id);
		if (action === 'edit') await runSetDeadlineFlow(dialogs, engine, [id]);
		else if (action === 'plus1h') await extendDeadline(id, HOUR);
		else if (action === 'plus1d') await extendDeadline(id, DAY);
		else if (action === 'remove') await runRemoveDeadline(engine, id);
	}
}

export async function runRemoveDeadline(engine: Engine, noteId: string): Promise<void> {
	await clearDeadline(noteId);
	await engine.refresh();
}

export async function runCancelNotebook(engine: Engine): Promise<void> {
	const folder: any = await joplin.workspace.selectedFolder();
	if (!folder || !folder.id) {
		await message(t('info.noNotebook'));
		return;
	}
	const index = await loadFolderIndex();
	const ids = folderAndDescendants(folder.id, index);
	const targets = engine.getTracked().filter(n => ids.has(n.parent_id));
	if (!targets.length) {
		await message(t('info.noneInNotebook'));
		return;
	}
	if (!(await confirm(t('confirm.cancelNotebook', { n: targets.length })))) return;
	for (const n of targets) await clearDeadline(n.id);
	await engine.refresh();
}

const LOG_RESTORE_CHECK_LIMIT = 100; // only the newest entries are checked against the trash

export async function showLog(dialogs: Dialogs): Promise<void> {
	for (;;) {
		const entries = (await readLog()).slice().reverse();
		const rows: LogRow[] = [];
		for (let i = 0; i < entries.length; i++) {
			const e = entries[i];
			let restorable = false;
			if (e.mode === 'trash' && i < LOG_RESTORE_CHECK_LIMIT) {
				const n = await loadNote(e.id);
				restorable = !!n && n.deleted_time > 0;
			}
			rows.push({
				id: e.id,
				title: e.title !== undefined ? e.title : t('log.noTitle'),
				deletedAt: formatLocal(e.deletedAt),
				deadline: formatLocal(e.deadline),
				permanent: e.mode === 'permanent',
				modeLabel: t(e.mode === 'permanent' ? 'panel.permanent' : 'panel.trash'),
				restorable,
			});
		}

		await joplin.views.dialogs.setHtml(dialogs.log, buildLogHtml(rows));
		await joplin.views.dialogs.setButtons(dialogs.log, [
			...(rows.some(r => r.restorable) ? [{ id: 'restore', title: t('log.restore') }] : []),
			...(rows.length ? [{ id: 'clear', title: t('log.clear') }] : []),
			{ id: 'close', title: t('log.close') },
		]);
		const result: any = await joplin.views.dialogs.open(dialogs.log);

		if (result.id === 'clear') {
			if (await confirm(t('confirm.clearLog'))) await clearLog();
		} else if (result.id === 'restore') {
			const id = result.formData && result.formData.tnLog ? String(result.formData.tnLog.sel || '') : '';
			if (!id) continue;
			const outcome = await restoreFromTrash(id);
			if (outcome === 'missing') await message(t('log.restoreMissing'));
			else if (outcome === 'no-folder') await message(t('log.restoreNoFolder'));
			else if (outcome === 'failed') await message(t('log.restoreFailed'));
		} else {
			return;
		}
	}
}

// Asks before a large batch of expired notes is deleted (clock errors, long breaks).
export async function askBulkDelete(entries: TrackedNote[]): Promise<boolean> {
	const shown = entries.slice(0, 8).map(e => `- ${stripMark(e.title) || t('list.untitled')}`);
	if (entries.length > shown.length) shown.push(t('confirm.bulkMore', { n: entries.length - shown.length }));
	return await confirm(t('confirm.bulk', { n: entries.length, list: shown.join('\n') }));
}

// ---- automatic deadline for a notebook (settings) --------------------------

// Runs when the notebook setting changes, or at start if it was never confirmed.
export async function runAutoNotebookChange(engine: Engine): Promise<void> {
	const s = await readSettings();
	if (s.autoNotebook === AUTO_OFF) {
		if (s.autoConfirmed) await joplin.settings.setValue('autoConfirmed', '');
		engine.resetAuto();
		return;
	}
	if (s.autoNotebook === s.autoConfirmed) return;

	const index = await loadFolderIndex();
	if (!index.byId.has(s.autoNotebook)) return;

	// Existing notes are never scheduled silently: ask first.
	const unhandled = await engine.autoUnhandled(s.autoNotebook, s);
	const applyToExisting = unhandled.length > 0
		&& await confirm(t('confirm.autoExisting', { hours: s.autoHours, n: unhandled.length }));
	await engine.autoSetup(s.autoNotebook, s, applyToExisting);
	await joplin.settings.setValue('autoConfirmed', s.autoNotebook);
	await engine.refresh();
}

// Switching the automatic mode to "permanent" needs the same explicit confirmation.
export async function runAutoModeChange(): Promise<void> {
	const s = await readSettings();
	if (s.autoMode !== 'permanent' || s.permanentConfirmed) return;
	if (await confirm(t('confirm.autoPermanent'))) {
		await joplin.settings.setValue('permanentConfirmed', true);
	} else {
		await joplin.settings.setValue('autoMode', 'trash');
	}
}
