import joplin from 'api';
import { t } from './i18n';
import { readSettings } from './settings';
import {
	Deadline, Mode, NoteInfo, clearDeadline, extendDeadline, folderAndDescendants, getDeadline, isInProtectedFolder,
	loadFolderIndex, loadNote, parseProtectedList, setDeadline,
} from './storage';
import { stripMark } from './titleMark';
import {
	HOUR, DAY, Units, floorToMinute, formatLocal, formatRemaining, parseLocalDateTime, toDateInput, toTimeInput,
} from './time';
import { buildDialogHtml, buildListHtml, buildLogHtml } from './dialogHtml';
import { clearLog, readLog } from './log';
import { Engine, TrackedNote } from './engine';
import { AUTO_OFF } from './settings';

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
	await joplin.views.dialogs.addScript(log, './webview/dialog-wide.css');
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
	await joplin.views.dialogs.setButtons(handle, [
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

		await joplin.views.dialogs.setHtml(dialogs.list, buildListHtml(rows, notices));
		await joplin.views.dialogs.setButtons(dialogs.list, [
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

		const id = result.formData && result.formData.tnList ? String(result.formData.tnList.sel || '') : '';
		if (!id) continue;
		if (result.id === 'edit') await runSetDeadlineFlow(dialogs, engine, [id]);
		else if (result.id === 'plus1h') await extendDeadline(id, HOUR);
		else if (result.id === 'plus1d') await extendDeadline(id, DAY);
		else if (result.id === 'remove') await runRemoveDeadline(engine, id);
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

export async function showLog(dialogs: Dialogs): Promise<void> {
	for (;;) {
		const entries = (await readLog()).slice().reverse();
		const rows = entries.map(e => ({
			title: e.title !== undefined ? e.title : t('log.noTitle'),
			id: e.id,
			deadline: formatLocal(e.deadline),
			deletedAt: formatLocal(e.deletedAt),
			mode: t(e.mode === 'permanent' ? 'panel.permanent' : 'panel.trash'),
		}));
		await joplin.views.dialogs.setHtml(dialogs.log, buildLogHtml(rows));
		await joplin.views.dialogs.setButtons(dialogs.log, [
			{ id: 'close', title: t('log.close') },
			...(rows.length ? [{ id: 'clear', title: t('log.clear') }] : []),
		]);
		const result: any = await joplin.views.dialogs.open(dialogs.log);
		if (result.id !== 'clear') return;
		if (await confirm(t('confirm.clearLog'))) await clearLog();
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
