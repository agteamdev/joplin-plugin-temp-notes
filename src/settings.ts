import joplin from 'api';
import { SettingItemType } from 'api/types';
import { t } from './i18n';
import { Mode } from './storage';

export const SECTION = 'tempNotes';

export interface PluginSettings {
	tickMinutes: number;
	defaultMode: Mode;
	completedTodo: 'delete' | 'skip';
	warnPermanent: boolean;
	protectedNotebooks: string;
	logEnabled: boolean;
	logMax: number;
	cleanRevisions: boolean;
	permanentConfirmed: boolean;
	deletionLog: string;
}

const KEYS: (keyof PluginSettings)[] = [
	'tickMinutes', 'defaultMode', 'completedTodo', 'warnPermanent', 'protectedNotebooks',
	'logEnabled', 'logMax', 'cleanRevisions', 'permanentConfirmed', 'deletionLog',
];

export async function registerSettings(): Promise<void> {
	await joplin.settings.registerSection(SECTION, {
		label: t('settings.section'),
		iconName: 'fas fa-clock',
	});

	await joplin.settings.registerSettings({
		tickMinutes: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 2,
			minimum: 1, maximum: 60, step: 1,
			label: t('settings.tick.label'), description: t('settings.tick.desc'),
		},
		defaultMode: {
			section: SECTION, public: true, type: SettingItemType.String, value: 'trash',
			isEnum: true, options: { trash: t('mode.trash'), permanent: t('mode.permanent') },
			label: t('settings.mode.label'), description: t('settings.mode.desc'),
		},
		completedTodo: {
			section: SECTION, public: true, type: SettingItemType.String, value: 'delete',
			isEnum: true, options: { delete: t('completed.delete'), skip: t('completed.skip') },
			label: t('settings.completed.label'),
		},
		warnPermanent: {
			section: SECTION, public: true, type: SettingItemType.Bool, value: true,
			label: t('settings.warnPermanent.label'), description: t('settings.warnPermanent.desc'),
		},
		protectedNotebooks: {
			section: SECTION, public: true, type: SettingItemType.String, value: '',
			label: t('settings.protected.label'), description: t('settings.protected.desc'),
		},
		cleanRevisions: {
			section: SECTION, public: true, type: SettingItemType.Bool, value: true,
			label: t('settings.revisions.label'), description: t('settings.revisions.desc'),
		},
		logEnabled: {
			section: SECTION, public: true, type: SettingItemType.Bool, value: true,
			label: t('settings.log.label'),
		},
		logMax: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 200,
			minimum: 10, maximum: 5000, step: 10,
			label: t('settings.logMax.label'),
		},
		// Internal state, not shown on the settings page.
		permanentConfirmed: { section: SECTION, public: false, type: SettingItemType.Bool, value: false, label: 'permanentConfirmed' },
		deletionLog: { section: SECTION, public: false, type: SettingItemType.String, value: '[]', label: 'deletionLog' },
	});
}

export async function readSettings(): Promise<PluginSettings> {
	const v = await joplin.settings.values(KEYS as string[]);
	const tick = Number(v.tickMinutes);
	return {
		tickMinutes: isFinite(tick) && tick >= 1 ? Math.min(60, Math.floor(tick)) : 2,
		defaultMode: v.defaultMode === 'permanent' ? 'permanent' : 'trash',
		completedTodo: v.completedTodo === 'skip' ? 'skip' : 'delete',
		warnPermanent: !!v.warnPermanent,
		protectedNotebooks: String(v.protectedNotebooks || ''),
		logEnabled: !!v.logEnabled,
		logMax: Math.max(10, Number(v.logMax) || 200),
		cleanRevisions: !!v.cleanRevisions,
		permanentConfirmed: !!v.permanentConfirmed,
		deletionLog: String(v.deletionLog || '[]'),
	};
}
