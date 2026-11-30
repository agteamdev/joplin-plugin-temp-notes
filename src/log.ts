import joplin from 'api';
import { Mode } from './storage';
import { PluginSettings } from './settings';

export interface LogEntry {
	title: string;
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

export async function recordDeletion(settings: PluginSettings, entry: LogEntry): Promise<void> {
	if (!settings.logEnabled) return;
	// Read the stored log fresh: several notes can be deleted within one tick.
	const current = parseLog(String(await joplin.settings.value('deletionLog')));
	const next = appendToLog(current, entry, settings.logMax);
	await joplin.settings.setValue('deletionLog', JSON.stringify(next));
}

export async function readLog(): Promise<LogEntry[]> {
	return parseLog(String(await joplin.settings.value('deletionLog')));
}
