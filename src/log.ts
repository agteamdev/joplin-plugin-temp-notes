import joplin from 'api';
import { Mode } from './storage';
import { PluginSettings } from './settings';
import { stripMark } from './titleMark';

export interface LogEntry {
	title?: string; // absent when the "note titles in the log" setting says not to store it
	id: string;
	deadline: number;
	deletedAt: number;
	mode: Mode;
}

export function parseLog(raw: string): LogEntry[] {
	try {
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed : [];
	} catch (_e) {
		return [];
	}
}

// Appends one entry and drops the oldest ones above the configured limit.
export function appendToLog(entries: LogEntry[], entry: LogEntry, max: number): LogEntry[] {
	const next = [...entries, entry];
	return next.length > max ? next.slice(next.length - max) : next;
}

// Applies the "note titles in the log" setting; the optional title mark never reaches the log.
export function entryForLog(settings: PluginSettings, entry: LogEntry): LogEntry {
	const keepTitle = settings.logTitles === 'always' || (settings.logTitles === 'trash' && entry.mode === 'trash');
	const { title, ...rest } = entry;
	return keepTitle && title !== undefined ? { ...rest, title: stripMark(title) } : rest;
}

export async function clearLog(): Promise<void> {
	await joplin.settings.setValue('deletionLog', '[]');
}

export async function recordDeletion(settings: PluginSettings, rawEntry: LogEntry): Promise<void> {
	if (!settings.logEnabled) return;
	const entry = entryForLog(settings, rawEntry);
	// Read the stored log fresh: several notes can be deleted within one tick.
	const current = parseLog(String(await joplin.settings.value('deletionLog')));
	const next = appendToLog(current, entry, settings.logMax);
	await joplin.settings.setValue('deletionLog', JSON.stringify(next));
}

export async function readLog(): Promise<LogEntry[]> {
	return parseLog(String(await joplin.settings.value('deletionLog')));
}
