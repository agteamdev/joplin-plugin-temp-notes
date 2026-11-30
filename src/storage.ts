import joplin from 'api';
import { ModelType } from 'api/types';

export type Mode = 'trash' | 'permanent';

export interface Deadline {
	at: number; // Unix time in ms
	mode: Mode;
	// Id of the note the deadline was set on (format 2+). Duplicating a note in
	// Joplin copies its plugin data, so a mismatch means "this is a copy".
	owner?: string;
}

export interface NoteInfo {
	id: string;
	parent_id: string;
	title: string;
	is_todo: number;
	todo_completed: number;
	deleted_time: number;
}

export const NOTE_FIELDS = ['id', 'parent_id', 'title', 'is_todo', 'todo_completed', 'deleted_time'];

// The deadline lives in note user data (synced, independent of the note body).
// A plugin-owned tag is the queryable index of notes that have a deadline.
const USERDATA_KEY = 'deadline';
const CURRENT_FORMAT = 2;
// Joplin before 3.5 lower-cases tag titles, so titles are always compared case-insensitively.
export const INDEX_TAG_TITLE = 'Temp Notes';
const LEGACY_TAG_TITLE = 'temp-notes'; // name used by early test builds; renamed on first use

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
		return { at: raw.at, mode, owner: raw.nid };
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
	// Migrate the old tag name in place, so notes keep their deadlines.
	const legacy = tags.find(t => sameTitle(t, LEGACY_TAG_TITLE));
	if (legacy) {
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
	});
}

export async function setDeadline(noteId: string, deadline: Deadline): Promise<void> {
	await writeDeadline(noteId, deadline);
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
