import './fake-api/register';
import assert from 'node:assert';
import * as fs from 'fs';
import * as path from 'path';
import en from '../src/locales/en';
import uk from '../src/locales/uk';
import ru from '../src/locales/ru';

// Every language must have exactly the keys of English, no empty strings, and the same {placeholders}.
const placeholders = (s: string) => (s.match(/\{\w+\}/g) || []).sort().join();
const base = Object.keys(en).sort();
for (const [name, dict] of Object.entries({ uk, ru }) as [string, Record<string, string>][]) {
	assert.deepEqual(Object.keys(dict).sort(), base, `${name}: keys differ from English`);
	for (const key of base) {
		assert.ok(dict[key].trim().length > 0, `${name}.${key} is empty`);
		assert.equal(placeholders(dict[key]), placeholders(en[key]), `${name}.${key}: placeholders differ`);
	}
}

// Every key used in the source exists.
const srcDir = path.join(__dirname, '..', '..', 'src');
const used = new Set<string>(['preset.h1', 'preset.h24', 'preset.d7', 'preset.eod', 'preset.eow']);
for (const file of fs.readdirSync(srcDir).filter(f => f.endsWith('.ts'))) {
	for (const m of fs.readFileSync(path.join(srcDir, file), 'utf8').matchAll(/\bt\)?\(\s*['"]([\w.]+)['"]/g)) used.add(m[1]);
	for (const m of fs.readFileSync(path.join(srcDir, file), 'utf8').matchAll(/['"]((?:panel|list|log|dialog|confirm|err|info|settings|mode|completed|auto|logTitles|remaining|unit|cmd|preset)\.[\w.]+)['"]/g)) used.add(m[1]);
}
const missing = [...used].filter(k => !(k in en));
assert.deepEqual(missing, [], `keys used in the code but missing from English: ${missing.join(', ')}`);
