import './fake-api/register';
import assert from 'node:assert';
import { parseLocalDateTime, presetToTimestamp, formatRemaining, floorToMinute, toDateInput, toTimeInput, HOUR, DAY, MINUTE } from '../src/time';
import { addMark, hasMark, stripMark } from '../src/titleMark';

const u = { d: 'd', h: 'h', min: 'min', lessThanMinute: '<1 min', now: 'now' };

const ts = parseLocalDateTime('2026-12-01', '09:30')!;
assert.equal(toDateInput(ts), '2026-12-01');
assert.equal(toTimeInput(ts), '09:30');
for (const [d, t] of [['2026-02-31', '10:00'], ['2026-12-01', '24:00'], ['2026-12-01', '9:5'], ['', ''], [undefined, '10:00']] as any[]) {
	assert.equal(parseLocalDateTime(d, t), null, `${d} ${t} must be rejected`);
}

const now = new Date(2026, 10, 28, 15, 42, 37); // Saturday
assert.equal(presetToTimestamp('h1', now), floorToMinute(now.getTime()) + HOUR);
assert.equal(presetToTimestamp('h24', now), floorToMinute(now.getTime()) + DAY);
assert.equal(presetToTimestamp('d7', now), floorToMinute(now.getTime()) + 7 * DAY);
assert.equal(new Date(presetToTimestamp('eod', now)).getHours(), 23);
assert.equal(new Date(presetToTimestamp('eow', now)).getDate(), 29); // the coming Sunday
assert.equal(new Date(presetToTimestamp('eow', new Date(2026, 10, 29, 8, 0, 0))).getDate(), 29); // Sunday stays
assert.equal(new Date(presetToTimestamp('eow', new Date(2026, 10, 30, 8, 0, 0))).getDate(), 6); // crosses the month end

assert.equal(formatRemaining(-5, u), 'now');
assert.equal(formatRemaining(30 * 1000, u), '<1 min');
assert.equal(formatRemaining(37 * MINUTE, u), '37 min');
assert.equal(formatRemaining(3 * HOUR + 5 * MINUTE, u), '3 h 5 min');
assert.equal(formatRemaining(2 * DAY + 4 * HOUR + 59 * MINUTE, u), '2 d 4 h');

assert.ok(hasMark('🕒 A') && !hasMark('A') && addMark('🕒 A') === '🕒 A' && addMark('') === '🕒');
assert.equal(stripMark('🕒 🕒 A'), 'A');
assert.equal(stripMark('🕒'), '');
