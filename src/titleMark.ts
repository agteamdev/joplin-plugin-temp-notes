// Optional visual mark in the note title. Pure helpers, no Joplin API.
export const TITLE_MARK = '🕒';

export function hasMark(title: string): boolean {
	return title === TITLE_MARK || title.startsWith(`${TITLE_MARK} `);
}

export function addMark(title: string): string {
	return hasMark(title) ? title : `${TITLE_MARK} ${title}`.trimEnd();
}

export function stripMark(title: string): string {
	let result = title;
	while (result.startsWith(TITLE_MARK)) result = result.slice(TITLE_MARK.length).trimStart();
	return result;
}
