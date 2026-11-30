// Pure time helpers (no Joplin API) so they can be unit-tested in isolation.

export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export type PresetId = 'h1' | 'h24' | 'd7' | 'eod' | 'eow';

export interface Units {
	d: string;
	h: string;
	min: string;
	lessThanMinute: string;
	now: string;
}

function pad(n: number): string {
	return String(n).padStart(2, '0');
}

export function floorToMinute(ms: number): number {
	return Math.floor(ms / MINUTE) * MINUTE;
}

export function toDateInput(ms: number): string {
	const d = new Date(ms);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function toTimeInput(ms: number): string {
	const d = new Date(ms);
	return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatLocal(ms: number): string {
	return `${toDateInput(ms)} ${toTimeInput(ms)}`;
}

// Parses "YYYY-MM-DD" + "HH:MM" as local time. Returns null for anything
// invalid, including impossible dates such as 2026-02-31.
export function parseLocalDateTime(date: unknown, time: unknown): number | null {
	if (typeof date !== 'string' || typeof time !== 'string') return null;
	const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
	const tm = /^(\d{2}):(\d{2})$/.exec(time.trim());
	if (!dm || !tm) return null;
	const [y, mo, d] = [Number(dm[1]), Number(dm[2]), Number(dm[3])];
	const [h, mi] = [Number(tm[1]), Number(tm[2])];
	const result = new Date(y, mo - 1, d, h, mi, 0, 0);
	if (
		result.getFullYear() !== y ||
		result.getMonth() !== mo - 1 ||
		result.getDate() !== d ||
		result.getHours() !== h ||
		result.getMinutes() !== mi
	) {
		return null;
	}
	return result.getTime();
}

// "End of day" = today 23:59. "End of week" = coming Sunday 23:59 (today if
// it is already Sunday). Both are in local time.
export function presetToTimestamp(preset: PresetId, now: Date): number {
	const base = floorToMinute(now.getTime());
	switch (preset) {
	case 'h1': return base + HOUR;
	case 'h24': return base + DAY;
	case 'd7': return base + 7 * DAY;
	case 'eod': return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 0, 0).getTime();
	case 'eow': {
		const daysToSunday = (7 - now.getDay()) % 7;
		return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToSunday, 23, 59, 0, 0).getTime();
	}
	}
}

// Human-readable remaining time: "2 d 4 h", "3 h 5 min", "37 min".
export function formatRemaining(remainingMs: number, units: Units): string {
	if (remainingMs <= 0) return units.now;
	const totalMinutes = Math.floor(remainingMs / MINUTE);
	if (totalMinutes < 1) return units.lessThanMinute;
	const days = Math.floor(totalMinutes / (24 * 60));
	const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
	const minutes = totalMinutes % 60;
	if (days > 0) return `${days} ${units.d} ${hours} ${units.h}`;
	if (hours > 0) return `${hours} ${units.h} ${minutes} ${units.min}`;
	return `${minutes} ${units.min}`;
}

export function escapeHtml(s: string): string {
	return s
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}
