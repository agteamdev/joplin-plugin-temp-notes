import { t } from './i18n';
import { escapeHtml } from './time';

// Note with a clock inside; drawn with currentColor so it follows the theme.
const GLYPH = `<svg class="tn-glyph" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 21H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h8l4 4v3.5"/><path d="M14 3v4h4"/><circle cx="16" cy="16" r="5.5" fill="var(--joplin-background-color)"/><path d="M16 13v3.2l2 1.2"/></svg>`;

export interface DialogState {
	noteTitle: string; // shown when exactly one note is selected
	count: number;
	date: string;
	time: string;
	permanent: boolean;
	error: string;
}

// Deadline dialog markup. Colours come only from Joplin's --joplin-* theme
// variables (see webview/dialog.css); behaviour lives in webview/dialog.js.
export function buildDialogHtml(s: DialogState): string {
	const subtitle = s.count > 1 ? t('dialog.noteCount', { n: s.count }) : s.noteTitle || t('list.untitled');
	const presets = (['h1', 'h24', 'd7', 'eod', 'eow'] as const)
		.map(id => `<button type="button" class="tn-chip" data-preset="${id}">${escapeHtml(t(`preset.${id}`))}</button>`)
		.join('');
	return `
<div class="tn-root tn-w500">
	<div class="tn-title">${GLYPH}<span>${escapeHtml(t('dialog.title'))}</span></div>
	<div class="tn-sub">${escapeHtml(subtitle)}</div>
	${s.error ? `<div class="tn-error"><i class="fas fa-exclamation-circle"></i><span>${escapeHtml(s.error)}</span></div>` : ''}
	<form name="tnForm">
		<div class="tn-grid">
			<label class="tn-field"><span class="tn-label">${escapeHtml(t('dialog.date'))}</span>
				<input class="tn-input" type="date" name="date" value="${escapeHtml(s.date)}" required></label>
			<label class="tn-field"><span class="tn-label">${escapeHtml(t('dialog.time'))}</span>
				<input class="tn-input" type="time" name="time" value="${escapeHtml(s.time)}" required></label>
		</div>
		<div class="tn-label">${escapeHtml(t('dialog.presets'))}</div>
		<div class="tn-chips">${presets}</div>
		<label class="tn-check">
			<input type="checkbox" id="tn-perm-box" ${s.permanent ? 'checked' : ''}>
			<span>${escapeHtml(t('dialog.permanent'))}</span>
		</label>
		<input type="hidden" name="permanent" id="tn-perm-value" value="${s.permanent ? '1' : '0'}">
		<div class="tn-danger" id="tn-perm-warn" ${s.permanent ? '' : 'hidden'}>
			<i class="fas fa-exclamation-triangle"></i><span>${escapeHtml(t('dialog.permWarn'))}</span>
		</div>
	</form>
</div>`;
}

export interface ListRow {
	id: string;
	title: string;
	remaining: string;
	deadline: string;
	permanent: boolean;
	modeLabel: string;
}

export type ListAction = 'edit' | 'plus1h' | 'plus1d' | 'remove';
const LIST_ACTIONS: { id: ListAction; key: string }[] = [
	{ id: 'edit', key: 'list.edit' },
	{ id: 'plus1h', key: 'list.plus1h' },
	{ id: 'plus1d', key: 'list.plus1d' },
	{ id: 'remove', key: 'list.remove' },
];

// withActions: show the action choice inside the dialog (phones have room for only two or three real buttons).
export function buildListHtml(rows: ListRow[], notices: string[] = [], withActions = false): string {
	const actionsHtml = withActions
		? `<div class="tn-label tn-actions-label">${escapeHtml(t('list.action'))}</div><div class="tn-actions">${LIST_ACTIONS.map((a, i) =>
			`<label class="tn-chipradio"><input type="radio" name="action" value="${a.id}" ${i === 0 ? 'checked' : ''}><span>${escapeHtml(t(a.key))}</span></label>`).join('')}</div>`
		: '';
	const body = rows.length
		? `<form name="tnList"><div class="tn-list">${rows.map((r, i) => `
			<label class="tn-item">
				<input type="radio" name="sel" value="${escapeHtml(r.id)}" ${i === 0 ? 'checked' : ''}>
				<span class="tn-item-main">
					<span class="tn-item-title">${escapeHtml(r.title || t('list.untitled'))}</span>
					<span class="tn-item-sub">${escapeHtml(r.remaining)} · ${escapeHtml(r.deadline)}
						<span class="tn-badge ${r.permanent ? 'tn-badge-danger' : ''}">${escapeHtml(r.modeLabel)}</span></span>
				</span>
			</label>`).join('')}</div>${actionsHtml}</form>`
		: `<p class="tn-sub">${escapeHtml(t('list.empty'))}</p>`;
	const noticeHtml = notices.map(n => `<div class="tn-notice"><i class="fas fa-info-circle"></i><span>${escapeHtml(n)}</span></div>`).join('');
	return `<div class="tn-root tn-w600">
		<div class="tn-title">${GLYPH}<span>${escapeHtml(t('list.title'))}</span></div>
		${noticeHtml}${body}</div>`;
}

export interface LogRow {
	id: string;
	title: string;
	deletedAt: string;
	deadline: string;
	permanent: boolean;
	modeLabel: string;
	restorable: boolean; // moved to the trash and still there
}

export function buildLogHtml(rows: LogRow[]): string {
	let firstRestorable = true;
	const items = rows.map(r => {
		const radio = r.restorable
			? `<input type="radio" name="sel" value="${escapeHtml(r.id)}" ${firstRestorable ? 'checked' : ''}>`
			: '<span class="tn-spacer"></span>';
		if (r.restorable) firstRestorable = false;
		const badges = `<span class="tn-badge ${r.permanent ? 'tn-badge-danger' : ''}">${escapeHtml(r.modeLabel)}</span>`
			+ (r.restorable ? ` <span class="tn-badge">${escapeHtml(t('log.inTrash'))}</span>` : '');
		return `
			<${r.restorable ? 'label' : 'div'} class="tn-item ${r.restorable ? '' : 'tn-item-plain'}">
				${radio}
				<span class="tn-item-main">
					<span class="tn-item-title">${escapeHtml(r.title)}</span>
					<span class="tn-item-sub">${escapeHtml(r.deletedAt)} ${badges}</span>
					<span class="tn-mono">${escapeHtml(r.id)}</span>
				</span>
			</${r.restorable ? 'label' : 'div'}>`;
	}).join('');
	const body = rows.length
		? `<form name="tnLog"><div class="tn-list">${items}</div></form>`
		: `<p class="tn-sub">${escapeHtml(t('log.empty'))}</p>`;
	return `<div class="tn-root tn-w600">
		<div class="tn-title"><i class="fas fa-history"></i><span>${escapeHtml(t('log.title'))}</span></div>
		<p class="tn-sub">${escapeHtml(t('log.note'))}</p>${body}</div>`;
}
