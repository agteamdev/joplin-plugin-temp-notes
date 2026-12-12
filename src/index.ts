import joplin from 'api';
import { MenuItemLocation, ToolbarButtonLocation } from 'api/types';
import { initI18n, t } from './i18n';
import { registerSettings } from './settings';
import { loadFolderIndex } from './storage';
import { Engine } from './engine';
import {
	askBulkDelete, createDialogs, runAutoModeChange, runAutoNotebookChange, runCancelNotebook, runListFlow,
	runSetDeadlineFlow, setMobile, showLog,
} from './ui';

// Dropdown for the "automatic deadline" setting: notebook id -> "Parent / Child".
async function notebookOptions(): Promise<Record<string, string>> {
	try {
		const index = await loadFolderIndex();
		const pathOf = (id: string): string => {
			const parts: string[] = [];
			const seen = new Set<string>();
			let current = id;
			while (current && !seen.has(current) && index.byId.has(current)) {
				seen.add(current);
				const f = index.byId.get(current)!;
				parts.unshift(f.title || '?');
				current = f.parent_id;
			}
			return parts.join(' / ');
		};
		const entries = [...index.byId.keys()].map(id => [id, pathOf(id)] as [string, string]);
		entries.sort((a, b) => a[1].localeCompare(b[1]));
		return Object.fromEntries(entries);
	} catch (_e) {
		return {};
	}
}

// Selected notes on desktop; on mobile the open note (selection may be empty).
async function currentNoteIds(): Promise<string[]> {
	const ids = await joplin.workspace.selectedNoteIds();
	if (ids && ids.length) return ids;
	const note = await joplin.workspace.selectedNote();
	return note && note.id ? [note.id] : [];
}

joplin.plugins.register({
	onStart: async function() {
		await initI18n();
		await registerSettings(await notebookOptions());

		const platform = (await joplin.versionInfo()).platform;
		const isDesktop = platform === 'desktop';
		setMobile(!isDesktop);

		const engine = new Engine();
		engine.askBulk = askBulkDelete;
		const dialogs = await createDialogs();

		const SET = 'tempNotes.setDeadline';
		const LIST = 'tempNotes.showList';
		const LOG = 'tempNotes.showLog';
		const CANCEL_NB = 'tempNotes.cancelNotebook';

		await joplin.commands.register({
			name: SET,
			label: t('cmd.set'),
			iconName: 'fas fa-clock',
			// The enable condition is desktop-only: it is not known to work on mobile.
			...(isDesktop ? { enabledCondition: 'oneNoteSelected || someNotesSelected' } : {}),
			execute: async () => {
				await runSetDeadlineFlow(dialogs, engine, await currentNoteIds());
			},
		});

		await joplin.commands.register({
			name: LIST,
			label: t('cmd.list'),
			iconName: 'fas fa-list',
			execute: async () => { await runListFlow(dialogs, engine); },
		});

		await joplin.commands.register({
			name: LOG,
			label: t('cmd.log'),
			execute: async () => { await showLog(dialogs); },
		});

		await joplin.commands.register({
			name: CANCEL_NB,
			label: t('cmd.cancelNotebook'),
			execute: async () => { await runCancelNotebook(engine); },
		});

		// Button above the note: the note toolbar on desktop, the editor toolbar on mobile.
		await joplin.views.toolbarButtons.create(
			'tempNotes.toolbarSet',
			SET,
			isDesktop ? ToolbarButtonLocation.NoteToolbar : ToolbarButtonLocation.EditorToolbar,
		);

		// Menus exist on desktop only.
		if (isDesktop) {
			await joplin.views.menuItems.create('tempNotes.menuSet', SET, MenuItemLocation.Tools, { accelerator: 'CmdOrCtrl+Alt+Shift+D' });
			await joplin.views.menuItems.create('tempNotes.menuList', LIST, MenuItemLocation.Tools);
			await joplin.views.menuItems.create('tempNotes.menuLog', LOG, MenuItemLocation.Tools);
			await joplin.views.menuItems.create('tempNotes.menuCancelNb', CANCEL_NB, MenuItemLocation.Tools);
			await joplin.views.menuItems.create('tempNotes.ctxSet', SET, MenuItemLocation.NoteListContextMenu);
		}

		await joplin.settings.onChange(async (event: any) => {
			const keys: string[] = (event && event.keys) || [];
			if (keys.includes('tickMinutes')) await engine.restartTimer();
			if (keys.includes('markTitles')) await engine.refresh();
			if (keys.includes('autoMode')) await runAutoModeChange();
			if (keys.includes('autoNotebook')) await runAutoNotebookChange(engine);
		});
		await joplin.workspace.onSyncStart(() => { engine.noteSyncStart(); });
		await joplin.workspace.onSyncComplete(async (event: any) => {
			engine.noteSyncComplete(!!(event && event.withErrors));
			await engine.tick();
		});

		await engine.start();
		// A notebook chosen in the settings but never confirmed (for example, set before this version).
		void runAutoNotebookChange(engine);
		console.info(`[temp-notes] started (${platform})`);
	},
});
