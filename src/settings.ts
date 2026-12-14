import joplin from 'api';
import { SettingItemType } from 'api/types';
import { t } from './i18n';
import { Mode } from './storage';

export const SECTION = 'tempNotes';
export const AUTO_OFF = 'none';

export interface PluginSettings {
	tickMinutes: number;
	defaultMode: Mode;
	completedTodo: 'delete' | 'skip';
	warnPermanent: boolean;
	protectedNotebooks: string;
	logEnabled: boolean;
	logMax: number;
	logTitles: 'always' | 'trash' | 'never';
	cleanRevisions: boolean;
	syncGuardMinutes: number;
	bulkConfirmCount: number;
	editGuardMinutes: number;
	autoNotebook: string;
	autoHours: number;
	autoMode: Mode;
	markTitles: boolean;
	permanentConfirmed: boolean;
	autoConfirmed: string;
	deletionLog: string;
}

const KEYS: (keyof PluginSettings)[] = [
	'tickMinutes', 'defaultMode', 'completedTodo', 'warnPermanent', 'protectedNotebooks',
	'logEnabled', 'logMax', 'logTitles', 'cleanRevisions', 'syncGuardMinutes', 'bulkConfirmCount', 'editGuardMinutes',
	'autoNotebook', 'autoHours', 'autoMode', 'markTitles', 'permanentConfirmed', 'autoConfirmed', 'deletionLog',
];

// folderOptions: notebook id -> readable path, shown in the "automatic deadline" dropdown.
export async function registerSettings(folderOptions: Record<string, string>): Promise<void> {
	await joplin.settings.registerSection(SECTION, {
		label: t('settings.section'),
		iconName: 'fas fa-clock',
	});

	const modeOptions = { trash: t('mode.trash'), permanent: t('mode.permanent') };

	await joplin.settings.registerSettings({
		tickMinutes: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 2,
			minimum: 1, maximum: 60, step: 1,
			label: t('settings.tick.label'), description: t('settings.tick.desc'),
		},
		defaultMode: {
			section: SECTION, public: true, type: SettingItemType.String, value: 'trash',
			isEnum: true, options: modeOptions,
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
		syncGuardMinutes: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 30,
			minimum: 0, maximum: 1440, step: 5,
			label: t('settings.syncGuard.label'), description: t('settings.syncGuard.desc'),
		},
		bulkConfirmCount: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 5,
			minimum: 0, maximum: 1000, step: 1,
			label: t('settings.bulk.label'), description: t('settings.bulk.desc'),
		},
		editGuardMinutes: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 5,
			minimum: 0, maximum: 120, step: 1,
			label: t('settings.editGuard.label'), description: t('settings.editGuard.desc'),
		},
		autoNotebook: {
			section: SECTION, public: true, type: SettingItemType.String, value: AUTO_OFF,
			isEnum: true, options: { [AUTO_OFF]: t('auto.none'), ...folderOptions },
			label: t('settings.auto.label'), description: t('settings.auto.desc'),
		},
		autoHours: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 24,
			minimum: 1, maximum: 8760, step: 1,
			label: t('settings.autoHours.label'),
		},
		autoMode: {
			section: SECTION, public: true, type: SettingItemType.String, value: 'trash',
			isEnum: true, options: modeOptions,
			label: t('settings.autoMode.label'),
		},
		markTitles: {
			section: SECTION, public: true, type: SettingItemType.Bool, value: false,
			label: t('settings.mark.label'), description: t('settings.mark.desc'),
		},
		cleanRevisions: {
			section: SECTION, public: true, type: SettingItemType.Bool, value: true,
			label: t('settings.revisions.label'), description: t('settings.revisions.desc'),
		},
		logEnabled: {
			section: SECTION, public: true, type: SettingItemType.Bool, value: true,
			label: t('settings.log.label'),
		},
		logTitles: {
			section: SECTION, public: true, type: SettingItemType.String, value: 'trash',
			isEnum: true, options: { always: t('logTitles.always'), trash: t('logTitles.trash'), never: t('logTitles.never') },
			label: t('settings.logTitles.label'),
		},
		logMax: {
			section: SECTION, public: true, type: SettingItemType.Int, value: 200,
			minimum: 10, maximum: 5000, step: 10,
			label: t('settings.logMax.label'),
		},
		// Internal state, not shown on the settings page.
		permanentConfirmed: { section: SECTION, public: false, type: SettingItemType.Bool, value: false, label: 'permanentConfirmed' },
		autoConfirmed: { section: SECTION, public: false, type: SettingItemType.String, value: '', label: 'autoConfirmed' },
		deletionLog: { section: SECTION, public: false, type: SettingItemType.String, value: '[]', label: 'deletionLog' },
	});
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
	return allowed.includes(value as T) ? (value as T) : fallback;
}

export async function readSettings(): Promise<PluginSettings> {
	const v = await joplin.settings.values(KEYS as string[]);
	const num = (x: unknown, fallback: number, min: number, max: number) => {
		const n = Number(x);
		return isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
	};
	return {
		tickMinutes: num(v.tickMinutes, 2, 1, 60),
		defaultMode: oneOf(v.defaultMode, ['trash', 'permanent'] as const, 'trash'),
		completedTodo: oneOf(v.completedTodo, ['delete', 'skip'] as const, 'delete'),
		warnPermanent: !!v.warnPermanent,
		protectedNotebooks: String(v.protectedNotebooks || ''),
		logEnabled: !!v.logEnabled,
		logMax: num(v.logMax, 200, 10, 5000),
		logTitles: oneOf(v.logTitles, ['always', 'trash', 'never'] as const, 'trash'),
		cleanRevisions: !!v.cleanRevisions,
		syncGuardMinutes: num(v.syncGuardMinutes, 30, 0, 1440),
		bulkConfirmCount: num(v.bulkConfirmCount, 5, 0, 1000),
		editGuardMinutes: num(v.editGuardMinutes, 5, 0, 120),
		autoNotebook: String(v.autoNotebook || AUTO_OFF),
		autoHours: num(v.autoHours, 24, 1, 8760),
		autoMode: oneOf(v.autoMode, ['trash', 'permanent'] as const, 'trash'),
		markTitles: !!v.markTitles,
		permanentConfirmed: !!v.permanentConfirmed,
		autoConfirmed: String(v.autoConfirmed || ''),
		deletionLog: String(v.deletionLog || '[]'),
	};
}
