// A tiny in-memory stand-in for the Joplin plugin API, used by the tests only. It mirrors the behaviour the
// plugin depends on, including strictness the real data API has (for example, query flags are strings).
// Minimal in-memory fake of the Joplin plugin API (data, settings, dialogs) for sandbox tests.
export const db = {
	notes: new Map<string, any>(), tags: new Map<string, any>(), noteTags: new Set<string>(), folders: [] as any[],
	userData: new Map<string, any>(), settings: new Map<string, any>(), calls: [] as string[],
	ignorePermanent: false, ignoreRestore: false, globalSettings: new Map<string, any>(),
	dlg: { queue: [] as any[], buttons: {} as Record<string, any[]>, html: {} as Record<string, string>, boxes: [] as string[], boxAnswer: 0 },
};
const ud = (id: string, k: string) => `${id}::${k}`;
const joplin: any = {
	data: {
		async get(path: string[]) {
			if (path[0] === 'tags' && path.length === 1) return { items: [...db.tags.values()], has_more: false };
			if (path[0] === 'tags' && path[2] === 'notes') return { items: [...db.noteTags].filter(k => k.startsWith(path[1] + '|')).map(k => db.notes.get(k.split('|')[1])).filter(Boolean), has_more: false };
			if (path[0] === 'tags') { if (!db.tags.has(path[1])) throw new Error('404'); return db.tags.get(path[1]); }
			if (path[0] === 'notes') { const n = db.notes.get(path[1]); if (!n) throw new Error('404'); return { ...n }; }
			if (path[0] === 'folders' && path.length === 2) { const find = (list: any[]): any => { for (const f of list) { if (f.id === path[1]) return f; const c = find(f.children || []); if (c) return c; } return null; }; const f = find(db.folders); if (!f) throw new Error('404'); return { id: f.id }; }
			if (path[0] === 'folders' && path[2] === 'notes') return { items: [...db.notes.values()].filter(n => n.parent_id === path[1] && !(n.deleted_time > 0)), has_more: false };
			if (path[0] === 'folders') return { items: db.folders, has_more: false };
			throw new Error('unhandled get ' + path.join('/'));
		},
		async post(path: string[], _q: any, body: any) {
			if (path[0] === 'tags' && path.length === 1) { const t = { id: 'tag' + db.tags.size, title: body.title }; db.tags.set(t.id, t); return t; }
			if (path[0] === 'tags' && path[2] === 'notes') { db.noteTags.add(`${path[1]}|${body.id}`); return {}; }
			throw new Error('unhandled post');
		},
		async put(path: string[], _q: any, body: any) {
			if (path[0] === 'tags') { db.tags.get(path[1]).title = body.title; return {}; }
			if (path[0] === 'notes') { const b = { ...body }; if (db.ignoreRestore) delete b.deleted_time; Object.assign(db.notes.get(path[1]), b); return {}; }
			throw new Error('unhandled put');
		},
		async delete(path: string[], q: any = {}) {
			const permanent = !db.ignorePermanent && !!q && q.permanent === '1'; // the real route compares with the string '1'
			db.calls.push(`DELETE ${path.join('/')}${permanent ? '?permanent=1' : ''}`);
			if (path[0] === 'tags' && path[2] === 'notes') { db.noteTags.delete(`${path[1]}|${path[3]}`); return; }
			if (path[0] === 'notes' && path.length === 2) { const n = db.notes.get(path[1]); if (!n) throw new Error('404'); if (permanent) { db.notes.delete(path[1]); for (const k of [...db.noteTags]) if (k.endsWith('|' + path[1])) db.noteTags.delete(k); } else n.deleted_time = Date.now(); }
		},
		async userDataGet(_t: number, id: string, k: string) { return db.userData.get(ud(id, k)); },
		async userDataSet(_t: number, id: string, k: string, v: any) { db.userData.set(ud(id, k), v); },
		async userDataDelete(_t: number, id: string, k: string) { db.userData.delete(ud(id, k)); },
	},
	settings: {
		async values(keys: string[]) { const o: any = {}; for (const k of keys) o[k] = db.settings.get(k); return o; },
		async value(k: string) { return db.settings.get(k); },
		async setValue(k: string, v: any) { db.settings.set(k, v); },
		async globalValues(keys: string[]) { return keys.map(k => k === 'locale' ? (process.env.TEMP_NOTES_TEST_LOCALE || 'en_GB') : (db.globalSettings.get(k) ?? 0)); },
	},
	views: { dialogs: {
		async create(id: string) { return id; },
		async addScript() {},
		async setHtml(h: string, html: string) { db.dlg.html[h] = html; },
		async setButtons(h: string, b: any[]) { db.dlg.buttons[h] = b; },
		async open(h: string) { const next = db.dlg.queue.shift(); if (!next) throw new Error('unexpected dialog open: ' + h); return typeof next === 'function' ? next(h) : next; },
		async showMessageBox(text: string) { db.dlg.boxes.push(text); return db.dlg.boxAnswer; },
	} },
};
export default joplin;
