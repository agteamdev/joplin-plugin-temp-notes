import joplin from 'api';
import { ModelType } from 'api/types';
import { addMark, hasMark, stripMark } from './titleMark';

export type Mode = 'trash' | 'permanent';

export interface Deadline {
	at: number; // Unix time in ms
	mode: Mode;
	// Id of the note the deadline was set on (format 2+). Duplicating a note in
	// Joplin copies its plugin data, so a mismatch means "this is a copy".
	owner?: string;
	// Id of the notebook whose automatic rule created this deadline. If the note is moved out of
	// that notebook (and its sub-notebooks), the deadline is removed. Absent for deadlines you set yourself.
	autoFolder?: string;
}

export interface NoteInfo {
	id: string;
	parent_id: string;
	title: string;
	is_todo: number;
	todo_completed: number;
	deleted_time: number;
	updated_time: number;
}

export const NOTE_FIELDS = ['id', 'parent_id', 'title', 'is_todo', 'todo_completed', 'deleted_time', 'updated_time'];

// The deadline lives in note user data (synced, independent of the note body).
// A plugin-owned tag is the queryable index of notes that have a deadline.
const USERDATA_KEY = 'deadline';
const CURRENT_FORMAT = 2;
// Joplin before 3.5 lower-cases tag titles, so titles are always compared case-insensitively.
export const INDEX_TAG_TITLE = '🕒 Temp Notes';
// Names used by earlier builds. The tag is renamed in place on first use, so its notes keep their deadlines.
const LEGACY_TAG_TITLES = ['Temp Notes', 'temp-notes'];

// Reads any stored format and returns the current in-memory shape.
// Add a new case here whenever CURRENT_FORMAT changes, so old data survives.
export function normalizeDeadline(raw: any): Deadline | null {
	if (!raw || typeof raw !== 'object') return null;
	switch (raw.v) {
	case 1: {
		// Format 1 had no owner id.
		if (typeof raw.at !== 'number' || !isFinite(raw.at)) return null;
		const mode: Mode = raw.mode === 'permanent' ? 'permanent' : 'trash';
		return { at: raw.at, mode };
	}
	case 2: {
		if (typeof raw.at !== 'number' || !isFinite(raw.at) || typeof raw.nid !== 'string' || !raw.nid) return null;
		const mode: Mode = raw.mode === 'permanent' ? 'permanent' : 'trash';
		const deadline: Deadline = { at: raw.at, mode, owner: raw.nid };
		if (typeof raw.af === 'string' && raw.af) deadline.autoFolder = raw.af;
		return deadline;
	}
	default:
		return null;
	}
}

export async function getAll(path: string[], query: Record<string, any> = {}): Promise<any[]> {
	const items: any[] = [];
	let page = 1;
	for (;;) {
		const res = await joplin.data.get(path, { ...query, page, limit: 100 });
		if (res && Array.isArray(res.items)) items.push(...res.items);
		if (!res || !res.has_more) break;
		page++;
	}
	return items;
}

let tagIdCache: string | null = null;

export async function findIndexTagId(): Promise<string | null> {
	if (tagIdCache) {
		try {
			await joplin.data.get(['tags', tagIdCache], { fields: ['id'] });
			return tagIdCache;
		} catch (_e) {
			tagIdCache = null;
		}
	}
	const tags = await getAll(['tags'], { fields: ['id', 'title'] });
	const sameTitle = (t: any, title: string) => String(t.title).trim().toLowerCase() === title.toLowerCase();
	const current = tags.find(t => sameTitle(t, INDEX_TAG_TITLE));
	if (current) {
		tagIdCache = current.id;
		return tagIdCache;
	}
	// Migrate an old tag name in place.
	for (const legacyTitle of LEGACY_TAG_TITLES) {
		const legacy = tags.find(t => sameTitle(t, legacyTitle));
		if (!legacy) continue;
		try {
			await joplin.data.put(['tags', legacy.id], null, { title: INDEX_TAG_TITLE });
		} catch (_e) { /* keep working with the old name */ }
		tagIdCache = legacy.id;
		return tagIdCache;
	}
	return null;
}

async function ensureIndexTagId(): Promise<string> {
	const existing = await findIndexTagId();
	if (existing) return existing;
	const created = await joplin.data.post(['tags'], null, { title: INDEX_TAG_TITLE });
	tagIdCache = created.id;
	return created.id;
}


// ---- optional title mark -------------------------------------------------

async function markTitlesEnabled(): Promise<boolean> {
	try {
		return !!(await joplin.settings.value('markTitles'));
	} catch (_e) {
		return false;
	}
}

export async function ensureMark(noteId: string): Promise<void> {
	try {
		const note = await joplin.data.get(['notes', noteId], { fields: ['title'] });
		if (!hasMark(note.title)) await joplin.data.put(['notes', noteId], null, { title: addMark(note.title) });
	} catch (_e) { /* note gone: nothing to mark */ }
}

export async function removeMark(noteId: string): Promise<void> {
	try {
		const note = await joplin.data.get(['notes', noteId], { fields: ['title'] });
		if (hasMark(note.title)) await joplin.data.put(['notes', noteId], null, { title: stripMark(note.title) });
	} catch (_e) { /* note gone: nothing to clean */ }
}

// ---- automatic deadline marker (so a note is handled only once) ----------

const AUTO_KEY = 'auto';

export async function hasAutoMarker(noteId: string): Promise<boolean> {
	try {
		const raw: any = await joplin.data.userDataGet(ModelType.Note, noteId, AUTO_KEY);
		// A duplicated note carries the original's marker: it does not count as handled.
		return !!raw && raw.v === 1 && raw.nid === noteId;
	} catch (_e) {
		return false;
	}
}

export async function clearAutoMarker(noteId: string): Promise<void> {
	try {
		await joplin.data.userDataDelete(ModelType.Note, noteId, AUTO_KEY);
	} catch (_e) { /* no marker */ }
}

export async function setAutoMarker(noteId: string): Promise<void> {
	await joplin.data.userDataSet(ModelType.Note, noteId, AUTO_KEY, { v: 1, nid: noteId });
}

export async function listNotesInFolder(folderId: string): Promise<NoteInfo[]> {
	return await getAll(['folders', folderId, 'notes'], { fields: NOTE_FIELDS });
}

// Moves a deadline later. Starts from the current deadline, or from now if it already passed.
export async function extendDeadline(noteId: string, deltaMs: number, now: number = Date.now()): Promise<boolean> {
	const current = await getDeadline(noteId);
	if (!current) return false;
	// A time change keeps the origin of the deadline (automatic or not).
	await setDeadline(noteId, { at: Math.max(current.at, now) + deltaMs, mode: current.mode, autoFolder: current.autoFolder });
	return true;
}

export async function getDeadline(noteId: string): Promise<Deadline | null> {
	let raw: any;
	try {
		raw = await joplin.data.userDataGet(ModelType.Note, noteId, USERDATA_KEY);
	} catch (_e) {
		return null;
	}
	const deadline = normalizeDeadline(raw);
	if (!deadline) return null;

	if (deadline.owner && deadline.owner !== noteId) {
		// The note was duplicated: the copy must not inherit the self-destruct deadline.
		await clearDeadline(noteId);
		return null;
	}
	if (!deadline.owner) {
		// Upgrade format 1 in place so future copies can be recognised.
		try { await writeDeadline(noteId, deadline); } catch (_e) { /* retry on the next read */ }
		return { at: deadline.at, mode: deadline.mode, owner: noteId };
	}
	return deadline;
}

async function writeDeadline(noteId: string, deadline: Deadline): Promise<void> {
	await joplin.data.userDataSet(ModelType.Note, noteId, USERDATA_KEY, {
		v: CURRENT_FORMAT, at: deadline.at, mode: deadline.mode, nid: noteId,
		...(deadline.autoFolder ? { af: deadline.autoFolder } : {}),
	});
}

export async function setDeadline(noteId: string, deadline: Deadline): Promise<void> {
	await writeDeadline(noteId, deadline);
	if (await markTitlesEnabled()) await ensureMark(noteId);
	const tagId = await ensureIndexTagId();
	try {
		await joplin.data.post(['tags', tagId, 'notes'], null, { id: noteId });
	} catch (_e) {
		// Already tagged: nothing to do.
	}
}

// Removes the deadline and the index entry. Never throws: it is also used to
// tidy up records of notes that no longer exist.
export async function clearDeadline(noteId: string): Promise<void> {
	try {
		await joplin.data.userDataDelete(ModelType.Note, noteId, USERDATA_KEY);
	} catch (_e) { /* note gone or no data */ }
	await removeMark(noteId);
	try {
		const tagId = await findIndexTagId();
		if (tagId) await joplin.data.delete(['tags', tagId, 'notes', noteId]);
	} catch (_e) { /* note gone or not tagged */ }
}

export async function listIndexedNotes(): Promise<NoteInfo[]> {
	const tagId = await findIndexTagId();
	if (!tagId) return [];
	return await getAll(['tags', tagId, 'notes'], { fields: NOTE_FIELDS });
}

export async function loadNote(noteId: string): Promise<NoteInfo | null> {
	try {
		return await joplin.data.get(['notes', noteId], { fields: [...NOTE_FIELDS, 'is_conflict'] });
	} catch (_e) {
		return null;
	}
}

export interface FolderIndex {
	byId: Map<string, { id: string; title: string; parent_id: string }>;
	children: Map<string, string[]>;
}

export async function loadFolderIndex(): Promise<FolderIndex> {
	const roots = await getAll(['folders']);
	const byId: FolderIndex['byId'] = new Map();
	const children: FolderIndex['children'] = new Map();
	const walk = (f: any) => {
		byId.set(f.id, { id: f.id, title: f.title, parent_id: f.parent_id || '' });
		if (f.parent_id) {
			const list = children.get(f.parent_id) || [];
			list.push(f.id);
			children.set(f.parent_id, list);
		}
		for (const c of f.children || []) walk(c);
	};
	roots.forEach(walk);
	return { byId, children };
}

export function isInProtectedFolder(folderId: string, index: FolderIndex, protectedTitles: Set<string>): boolean {
	if (!protectedTitles.size) return false;
	let current = folderId;
	const seen = new Set<string>();
	while (current && !seen.has(current)) {
		seen.add(current);
		const f = index.byId.get(current);
		if (!f) return false;
		if (protectedTitles.has(f.title.trim().toLowerCase())) return true;
		current = f.parent_id;
	}
	return false;
}

export function folderAndDescendants(folderId: string, index: FolderIndex): Set<string> {
	const result = new Set<string>();
	const stack = [folderId];
	while (stack.length) {
		const id = stack.pop()!;
		if (result.has(id)) continue;
		result.add(id);
		for (const c of index.children.get(id) || []) stack.push(c);
	}
	return result;
}

export function parseProtectedList(raw: string): Set<string> {
	return new Set(
		String(raw || '')
			.split(/[\n,;]/)
			.map(s => s.trim().toLowerCase())
			.filter(Boolean),
	);
}

export type RestoreResult = 'restored' | 'missing' | 'no-folder' | 'failed';

// Brings a note back from the trash by clearing its deleted_time, then checks that it worked.
export async function restoreFromTrash(noteId: string): Promise<RestoreResult> {
	const note = await loadNote(noteId);
	if (!note) return 'missing';
	if (!(note.deleted_time > 0)) return 'restored';
	try {
		await joplin.data.get(['folders', note.parent_id], { fields: ['id'] });
	} catch (_e) {
		return 'no-folder'; // the notebook is gone: restoring would leave an orphan
	}
	try {
		await joplin.data.put(['notes', noteId], null, { deleted_time: 0 });
	} catch (_e) {
		return 'failed';
	}
	const after = await loadNote(noteId);
	return after && !(after.deleted_time > 0) ? 'restored' : 'failed';
}
