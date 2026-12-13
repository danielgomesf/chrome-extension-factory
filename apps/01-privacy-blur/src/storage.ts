import { createStorageBucket } from '@factory/core-storage';
import { DEFAULT_SETTINGS, DomainRulesSchema, PresetsSchema, SettingsSchema } from './domain/rules';

export const settingsBucket = createStorageBucket('pb:settings', SettingsSchema, DEFAULT_SETTINGS, 'local');
export const rulesBucket = createStorageBucket('pb:rules', DomainRulesSchema, {}, 'local');
export const presetsBucket = createStorageBucket('pb:presets', PresetsSchema, [], 'local');
