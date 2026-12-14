import './fake-api/register';
import assert from 'node:assert';
import joplin, { db } from 'api';
import { Engine } from '../src/engine';
import { createDialogs, runListFlow, setMobile, showLog } from '../src/ui';
import { setDeadline, getDeadline, clearDeadline, extendDeadline, hasAutoMarker, restoreFromTrash, normalizeDeadline } from '../src/storage';
import { parseLog } from '../src/log';
import { readSettings } from '../src/settings';
import { initI18n } from '../src/i18n';
import { HOUR } from '../src/time';
import { buildLogHtml } from '../src/dialogHtml';

const now = Date.now();
const note = (id: string, over: any = {}) => db.notes.set(id, { id, parent_id: 'f1', title: 'T-' + id, is_todo: 0, todo_completed: 0, deleted_time: 0, updated_time: 0, ...over });
function reset(settings: any = {}) {
	db.notes.clear(); db.tags.clear(); db.noteTags.clear(); db.userData.clear(); db.calls.length = 0; db.settings.clear(); db.globalSettings.clear();
	db.ignorePermanent = false; db.ignoreRestore = false; db.dlg.queue.length = 0; db.dlg.boxes.length = 0; db.dlg.boxAnswer = 0;
	db.folders = [
		{ id: 'f1', title: 'Inbox', parent_id: '', children: [] },
		{ id: 'other', title: 'Other', parent_id: '', children: [] },
		{ id: 'tmp', title: 'Temp', parent_id: '', children: [{ id: 'tmp2', title: 'Sub', parent_id: 'tmp', children: [] }] },
	];
	const d: any = { tickMinutes: 2, defaultMode: 'trash', completedTodo: 'delete', warnPermanent: true, protectedNotebooks: '', logEnabled: true, logMax: 50, logTitles: 'always',
		cleanRevisions: true, syncGuardMinutes: 0, bulkConfirmCount: 0, editGuardMinutes: 0, autoNotebook: 'none', autoHours: 24, autoMode: 'trash', markTitles: false, autoConfirmed: '', deletionLog: '[]' };
	for (const [k, v] of Object.entries({ ...d, ...settings })) db.settings.set(k, v);
}
const eng = () => new Engine();
const gone = (id: string) => !db.notes.has(id) || db.notes.get(id).deleted_time > 0;
const ids = (h: string) => db.dlg.buttons[h].map((b: any) => b.id);
const tol = (a: number, b: number) => Math.abs(a - b) < 5 * 60000;

(async () => {
	await initI18n();
	const dialogs = await createDialogs();

	// ===== core behaviour (regression) =====
	reset(); note('a'); note('b'); await setDeadline('a', { at: now - 1, mode: 'trash' }); await setDeadline('b', { at: now + HOUR, mode: 'trash' });
	let e = eng(); await e.tick();
	assert.ok(gone('a') && !gone('b') && !(await getDeadline('a')) && parseLog(String(db.settings.get('deletionLog'))).length === 1, 'trash mode');
	reset(); note('p'); await setDeadline('p', { at: now - 1, mode: 'permanent' }); await eng().tick();
	assert.ok(!db.notes.has('p') && db.calls.includes('DELETE notes/p?permanent=1'), "permanent: really gone (string '1')");
	reset(); db.ignorePermanent = true; note('p'); await setDeadline('p', { at: now - 1, mode: 'permanent' }); await eng().tick();
	assert.equal(parseLog(String(db.settings.get('deletionLog')))[0].mode, 'trash', 'the log tells the truth');
	reset({ protectedNotebooks: 'temp', completedTodo: 'skip' }); note('s', { parent_id: 'tmp2' }); note('t', { is_todo: 1, todo_completed: 5 });
	await setDeadline('s', { at: now - 1, mode: 'trash' }); await setDeadline('t', { at: now - 1, mode: 'trash' }); await eng().tick();
	assert.ok(!gone('s') && !gone('t'), 'protected notebook and completed to-do are skipped');
	reset(); note('orig'); await setDeadline('orig', { at: now + HOUR, mode: 'trash' }); note('copy'); db.userData.set('copy::deadline', { ...db.userData.get('orig::deadline') });
	db.noteTags.add([...db.noteTags][0].split('|')[0] + '|copy'); e = eng(); await e.refresh(); assert.deepEqual(e.getTracked().map(x => x.id), ['orig'], 'a copy loses the deadline');
	reset({ syncGuardMinutes: 30 }); db.globalSettings.set('sync.target', 7); note('g'); await setDeadline('g', { at: now - 1, mode: 'trash' });
	e = eng(); await e.tick(); assert.ok(!gone('g') && e.status.waitingForSync); e.noteSyncComplete(false); await e.tick(); assert.ok(gone('g'), 'sync guard');
	reset({ bulkConfirmCount: 2 }); for (const i of ['1', '2', '3']) { note(i); await setDeadline(i, { at: now - 1, mode: 'trash' }); }
	e = eng(); e.askBulk = async () => false; await e.tick(); assert.ok(!gone('1') && e.status.bulkPostponed, 'bulk confirmation');

	// ===== activity guard: a note edited a moment ago is not deleted =====
	reset({ editGuardMinutes: 5 }); note('busy', { updated_time: Date.now() - 60 * 1000 }); note('idle', { updated_time: Date.now() - 20 * 60 * 1000 }); note('never');
	for (const i of ['busy', 'idle', 'never']) await setDeadline(i, { at: now - 1, mode: 'trash' });
	e = eng(); await e.tick(); assert.ok(!gone('busy') && gone('idle') && gone('never'), 'recently edited note is postponed');
	db.notes.get('busy').updated_time = Date.now() - 6 * 60 * 1000; await e.tick(); assert.ok(gone('busy'), 'deleted once it has been left alone');
	reset({ editGuardMinutes: 0 }); note('busy', { updated_time: Date.now() - 1000 }); await setDeadline('busy', { at: now - 1, mode: 'trash' }); await eng().tick(); assert.ok(gone('busy'), 'guard off');

	// ===== automatic deadline: moving a note out of the notebook removes it =====
	reset({ autoNotebook: 'tmp', autoConfirmed: 'tmp', autoHours: 2 });
	note('x', { parent_id: 'tmp' }); note('w', { parent_id: 'tmp2' }); note('m', { parent_id: 'tmp' });
	e = eng(); await e.refresh();
	assert.equal((await getDeadline('x'))!.autoFolder, 'tmp'); assert.ok(tol((await getDeadline('x'))!.at, now + 2 * HOUR));
	db.notes.get('w').parent_id = 'tmp'; await e.refresh(); assert.ok(await getDeadline('w'), 'moved to another notebook of the same tree: kept');
	db.notes.get('x').parent_id = 'other'; await e.refresh();
	assert.equal(await getDeadline('x'), null, 'moved out: the automatic deadline is gone'); assert.equal(await hasAutoMarker('x'), false); assert.ok(!e.getTracked().some(t => t.id === 'x'));
	e.resetAuto(); db.notes.get('x').parent_id = 'tmp2'; await e.refresh(); assert.ok(await getDeadline('x'), 'moved back in: scheduled again');
	// a deadline set by hand survives the move; an extension keeps the automatic origin
	await setDeadline('m', { at: now + 50 * HOUR, mode: 'trash' }); db.notes.get('m').parent_id = 'other'; await e.refresh(); assert.ok(await getDeadline('m'), 'manual deadline stays');
	note('y', { parent_id: 'tmp' }); e.resetAuto(); await e.refresh(); await extendDeadline('y', HOUR); assert.equal((await getDeadline('y'))!.autoFolder, 'tmp', 'extending keeps the origin');
	db.notes.get('y').parent_id = 'other'; await e.refresh(); assert.equal(await getDeadline('y'), null, 'extended automatic deadline is still removed on move');
	// an automatic deadline due at the moment of the move is not executed
	reset({ autoNotebook: 'tmp', autoConfirmed: 'tmp' }); note('d', { parent_id: 'other' }); await setDeadline('d', { at: now - 1, mode: 'permanent', autoFolder: 'tmp' });
	await eng().tick(); assert.ok(db.notes.has('d') && !gone('d') && (await getDeadline('d')) === null, 'moved-out note is never deleted');
	// the originating notebook was deleted: leave the deadline alone
	reset(); note('z', { parent_id: 'other' }); await setDeadline('z', { at: now + HOUR, mode: 'trash', autoFolder: 'vanished' }); e = eng(); await e.refresh(); assert.ok(await getDeadline('z'));
	assert.deepEqual(normalizeDeadline({ v: 2, at: 5, mode: 'trash', nid: 'q', af: 'tmp' }), { at: 5, mode: 'trash', owner: 'q', autoFolder: 'tmp' });
	assert.deepEqual(normalizeDeadline({ v: 2, at: 5, mode: 'trash', nid: 'q' }), { at: 5, mode: 'trash', owner: 'q' });

	// ===== restore from the trash =====
	reset(); note('r', { deleted_time: 123 }); assert.equal(await restoreFromTrash('r'), 'restored'); assert.equal(db.notes.get('r').deleted_time, 0);
	assert.equal(await restoreFromTrash('r'), 'restored', 'already restored is fine'); assert.equal(await restoreFromTrash('nope'), 'missing');
	note('nf', { parent_id: 'deleted-folder', deleted_time: 5 }); assert.equal(await restoreFromTrash('nf'), 'no-folder'); assert.ok(db.notes.get('nf').deleted_time > 0);
	db.ignoreRestore = true; note('ff', { deleted_time: 5 }); assert.equal(await restoreFromTrash('ff'), 'failed', 'a restore that did not work is reported');

	// ===== log dialog =====
	reset({ logTitles: 'always' });
	const mkEntry = (id: string, mode: string, title?: string) => ({ id, mode, deadline: now - 1000, deletedAt: now, ...(title ? { title } : {}) });
	db.settings.set('deletionLog', JSON.stringify([mkEntry('gone1', 'permanent', 'Secret'), mkEntry('t1', 'trash', 'Shopping'), mkEntry('t2', 'trash')]));
	note('t1', { deleted_time: 9 }); note('t2', { deleted_time: 0 }); // t1 is in the trash, t2 was already restored by hand
	db.dlg.queue.push({ id: 'restore', formData: { tnLog: { sel: 't1' } } }, { id: 'close' });
	await showLog(dialogs);
	assert.equal(db.notes.get('t1').deleted_time, 0, 'restored from the log');
	assert.ok(db.dlg.html[dialogs.log].includes('Shopping'), 'log lists the entries');
	const firstHtml = buildLogHtml([{ id: 'a"b', title: '<b>x</b>', deletedAt: 'now', deadline: 'now', permanent: false, modeLabel: 'trash', restorable: true }, { id: 'c', title: 'y', deletedAt: 'now', deadline: 'now', permanent: true, modeLabel: 'permanent', restorable: false }]);
	assert.ok(!firstHtml.includes('<b>x') && (firstHtml.match(/type="radio"/g) || []).length === 1 && firstHtml.includes('checked'), 'only restorable rows have a radio, markup is escaped');
	reset({ logTitles: 'always' }); db.settings.set('deletionLog', JSON.stringify([mkEntry('p1', 'permanent', 'Secret')]));
	db.dlg.queue.push({ id: 'close' }); await showLog(dialogs); assert.deepEqual(ids(dialogs.log), ['clear', 'close'], 'nothing restorable: no Restore button');
	reset(); db.settings.set('deletionLog', JSON.stringify([mkEntry('t1', 'trash', 'S')])); note('t1', { deleted_time: 9 });
	db.dlg.queue.push({ id: 'clear' }, { id: 'close' }); await showLog(dialogs); assert.equal(String(db.settings.get('deletionLog')), '[]', 'clear log'); 
	reset(); db.settings.set('deletionLog', JSON.stringify([mkEntry('t1', 'trash', 'S')])); note('t1', { deleted_time: 9 }); db.ignoreRestore = true;
	db.dlg.queue.push({ id: 'restore', formData: { tnLog: { sel: 't1' } } }, { id: 'close' }); await showLog(dialogs); assert.ok(db.dlg.boxes.length === 1, 'failed restore tells the user');
	// the phone list reaches the log through its own button
	reset(); setMobile(true); note('n1'); await setDeadline('n1', { at: now + HOUR, mode: 'trash' });
	db.dlg.queue.push({ id: 'log' }, { id: 'close' }, { id: 'close' }); await runListFlow(dialogs, eng());
	assert.deepEqual(ids(dialogs.list), ['ok', 'log', 'close']); setMobile(false);

	// ===== settings clamp =====
	reset({ editGuardMinutes: 999 }); assert.equal((await readSettings()).editGuardMinutes, 120); reset({ editGuardMinutes: 'abc' }); assert.equal((await readSettings()).editGuardMinutes, 5);
	console.log('all: assertions passed');
})().catch(err => { console.error(err); process.exit(1); });
