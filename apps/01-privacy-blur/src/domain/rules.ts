import { z } from 'zod';
import { DETECTOR_KINDS, type DetectorKind } from './detectors';
import { INTENSITIES, type Intensity } from './blur-engine';

export const IntensitySchema = z.union([z.literal(4), z.literal(8), z.literal(14)]);
export const KindSchema = z.enum(DETECTOR_KINDS);

export const SettingsSchema = z.object({
  intensity: IntensitySchema,
  kinds: z.array(KindSchema),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = { intensity: 8, kinds: [...DETECTOR_KINDS] };

export const DomainRuleSchema = z.object({
  hostname: z.string().min(1),
  selectors: z.array(z.string()).max(200),
  kinds: z.array(KindSchema),
  intensity: IntensitySchema,
  autoApply: z.boolean(),
  updatedAt: z.number(),
});
export type DomainRule = z.infer<typeof DomainRuleSchema>;
export const DomainRulesSchema = z.record(z.string(), DomainRuleSchema);
export type DomainRules = z.infer<typeof DomainRulesSchema>;

export const PresetSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(40),
  intensity: IntensitySchema,
  kinds: z.array(KindSchema),
  builtIn: z.boolean().default(false),
});
export type Preset = z.infer<typeof PresetSchema>;
export const PresetsSchema = z.array(PresetSchema);

export const BUILT_IN_PRESETS: Preset[] = [
  { id: 'live', name: 'Live / Meeting', intensity: 14, kinds: [...DETECTOR_KINDS], builtIn: true },
  { id: 'finance', name: 'Finance', intensity: 8, kinds: ['money', 'card', 'cpf', 'cnpj'], builtIn: true },
  { id: 'dev', name: 'Dev / API keys', intensity: 8, kinds: ['token', 'email'], builtIn: true },
];

/** Normalizes a URL/hostname to the key used for domain rules (`www.` stripped, lowercase). */
export function hostnameKey(input: string): string | null {
  try {
    const url = new URL(input.includes('://') ? input : `https://${input}`);
    if (!/^https?:$/.test(url.protocol) || !url.hostname) return null;
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Origin patterns requested via optional_host_permissions for "auto-apply on this domain". */
export function originPatterns(hostname: string): string[] {
  const host = hostname.replace(/^www\./, '');
  return [`https://${host}/*`, `https://www.${host}/*`];
}

export function upsertRule(rules: DomainRules, rule: Omit<DomainRule, 'updatedAt'>, now = Date.now()): DomainRules {
  const prev = rules[rule.hostname];
  const selectors = [...new Set([...(prev?.selectors ?? []), ...rule.selectors])].slice(-200);
  return { ...rules, [rule.hostname]: { ...rule, selectors, updatedAt: now } };
}

export function removeRule(rules: DomainRules, hostname: string): DomainRules {
  const next = { ...rules };
  delete next[hostname];
  return next;
}

/** Finds the rule for a page URL (matches `sub.example.com` → `example.com` too). */
export function findRuleForUrl(rules: DomainRules, url: string): DomainRule | null {
  const host = hostnameKey(url);
  if (!host) return null;
  if (rules[host]) return rules[host];
  const parent = Object.keys(rules).find((h) => host.endsWith(`.${h}`));
  return parent ? rules[parent]! : null;
}

export function makePreset(name: string, intensity: Intensity, kinds: readonly DetectorKind[]): Preset {
  return { id: `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: name.trim().slice(0, 40), intensity, kinds: [...kinds], builtIn: false };
}

export const isIntensity = (n: number): n is Intensity => (INTENSITIES as readonly number[]).includes(n);
