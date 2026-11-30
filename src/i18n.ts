import joplin from 'api';
import en from './locales/en';
import uk from './locales/uk';
import ru from './locales/ru';

// Joplin has no built-in plugin localisation API, so the plugin reads the
// app locale and picks one of its own dictionaries. English is the fallback.
const dictionaries: Record<string, Record<string, string>> = { en, uk, ru };
let active: Record<string, string> = en;

export async function initI18n(): Promise<void> {
	let locale = 'en';
	try {
		const values = await joplin.settings.globalValues(['locale']);
		if (values && values[0]) locale = String(values[0]);
	} catch (_e) { /* keep fallback */ }
	const lang = locale.toLowerCase().split(/[_-]/)[0];
	active = dictionaries[lang] || en;
}

export function t(key: string, params: Record<string, string | number> = {}): string {
	let s = active[key] ?? en[key] ?? key;
	for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
	return s;
}
