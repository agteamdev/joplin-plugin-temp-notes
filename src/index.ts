import joplin from 'api';
import { MenuItemLocation, ToolbarButtonLocation } from 'api/types';
import { initI18n, t } from './i18n';
import { registerSettings } from './settings';
import { Engine } from './engine';
import { createDialogs, runCancelNotebook, runListFlow, runSetDeadlineFlow, showLog } from './ui';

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
		await registerSettings();

		const platform = (await joplin.versionInfo()).platform;
		const isDesktop = platform === 'desktop';

		const engine = new Engine();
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
			if (event.keys && event.keys.includes('tickMinutes')) await engine.restartTimer();
		});
		await joplin.workspace.onSyncComplete(async () => { await engine.tick(); });

		await engine.start();
		console.info(`[temp-notes] started (${platform})`);
	},
});
