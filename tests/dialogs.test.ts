import './fake-api/register';
import assert from 'node:assert';
import joplin, { db } from 'api';
import { Engine } from '../src/engine';
import { createDialogs, runListFlow, runSetDeadlineFlow, setMobile } from '../src/ui';
import { setDeadline, getDeadline } from '../src/storage';
import { initI18n } from '../src/i18n';
import { HOUR, DAY } from '../src/time';

const now = Date.now();
const note = (id: string) => db.notes.set(id, { id, parent_id: 'f1', title: 'T-' + id, is_todo: 0, todo_completed: 0, deleted_time: 0 });
async function setup() {
	db.notes.clear(); db.tags.clear(); db.noteTags.clear(); db.userData.clear(); db.settings.clear(); db.dlg.queue.length = 0; db.dlg.boxes.length = 0;
	db.folders = [{ id: 'f1', title: 'Inbox', parent_id: '', children: [] }];
	const d: any = { tickMinutes: 2, defaultMode: 'trash', completedTodo: 'delete', warnPermanent: true, protectedNotebooks: '', logEnabled: true, logMax: 50, logTitles: 'trash',
		cleanRevisions: true, syncGuardMinutes: 0, bulkConfirmCount: 0, autoNotebook: 'none', autoHours: 24, autoMode: 'trash', markTitles: false, autoConfirmed: '', deletionLog: '[]' };
	for (const [k, v] of Object.entries(d)) db.settings.set(k, v);
	note('a'); note('b');
	await setDeadline('a', { at: now + 2 * HOUR, mode: 'trash' }); await setDeadline('b', { at: now + 3 * HOUR, mode: 'permanent' });
}
const ids = (h: string) => db.dlg.buttons[h].map((b: any) => b.id);

(async () => {
	await initI18n();
	const dialogs = await createDialogs();
	const engine = new Engine();

	// ---- desktop: five real buttons, the pressed button is the action ----
	await setup(); setMobile(false);
	db.dlg.queue.push({ id: 'plus1h', formData: { tnList: { sel: 'a' } } }, { id: 'close' });
	await runListFlow(dialogs, engine);
	assert.deepEqual(ids(dialogs.list), ['edit', 'plus1h', 'plus1d', 'remove', 'close']);
	assert.ok(!db.dlg.html[dialogs.list].includes('name="action"'), 'no in-dialog action selector on desktop');
	assert.equal((await getDeadline('a'))!.at, now + 3 * HOUR, '+1 hour applied from the current deadline');

	// ---- phone: only OK and Close; the action comes from the selector inside the dialog ----
	await setup(); setMobile(true);
	db.dlg.queue.push(
		{ id: 'ok', formData: { tnList: { sel: 'b', action: 'plus1d' } } },
		{ id: 'ok', formData: { tnList: { sel: 'a', action: 'remove' } } },
		{ id: 'close' },
	);
	await runListFlow(dialogs, engine);
	assert.deepEqual(ids(dialogs.list), ['ok', 'log', 'close']);
	assert.ok(db.dlg.html[dialogs.list].includes('name="action"') && db.dlg.html[dialogs.list].includes('value="plus1h"') && db.dlg.html[dialogs.list].includes('name="sel"'));
	assert.equal((await getDeadline('b'))!.at, now + 3 * HOUR + DAY, '+1 day via the selector'); assert.equal((await getDeadline('b'))!.mode, 'permanent');
	assert.equal(await getDeadline('a'), null, 'remove via the selector');

	// default action is "edit": it opens the deadline dialog, which has three buttons on a phone
	await setup(); setMobile(true);
	db.dlg.queue.push({ id: 'ok', formData: { tnList: { sel: 'a', action: 'edit' } } }, { id: 'cancel' }, { id: 'close' });
	await runListFlow(dialogs, engine);
	assert.deepEqual(ids(dialogs.deadline), ['ok', 'cancel', 'list']);
	assert.ok(db.dlg.html[dialogs.list].includes('value="edit" checked'), 'edit is preselected');
	// the "All deadlines" button of the deadline dialog opens the list
	await setup(); setMobile(true);
	db.dlg.queue.push({ id: 'list' }, { id: 'close' });
	await runSetDeadlineFlow(dialogs, engine, ['a']);
	assert.deepEqual(ids(dialogs.deadline), ['ok', 'cancel', 'list']); assert.deepEqual(ids(dialogs.list), ['ok', 'log', 'close']);
	// no selected row on a phone: nothing happens, the dialog is shown again
	await setup(); setMobile(true);
	db.dlg.queue.push({ id: 'ok', formData: { tnList: { action: 'remove' } } }, { id: 'close' });
	await runListFlow(dialogs, engine); assert.ok(await getDeadline('a'), 'no row selected: deadline kept');
	// empty list on a phone: only Close, no selector
	await setup(); db.noteTags.clear(); db.userData.clear(); setMobile(true);
	db.dlg.queue.push({ id: 'close' }); await runListFlow(dialogs, engine);
	assert.deepEqual(ids(dialogs.list), ['log', 'close']); assert.ok(!db.dlg.html[dialogs.list].includes('name="action"'));

	// ---- desktop deadline dialog keeps the four buttons (Remove only when a deadline exists) ----
	await setup(); setMobile(false);
	db.dlg.queue.push({ id: 'cancel' }); await runSetDeadlineFlow(dialogs, engine, ['a']);
	assert.deepEqual(ids(dialogs.deadline), ['ok', 'cancel', 'remove', 'list']);
	db.userData.delete('a::deadline'); db.dlg.queue.push({ id: 'cancel' }); await runSetDeadlineFlow(dialogs, engine, ['a']);
	assert.deepEqual(ids(dialogs.deadline), ['ok', 'cancel', 'list']);
	console.log('ui flows: all assertions passed');
})().catch(e => { console.error(e); process.exit(1); });
