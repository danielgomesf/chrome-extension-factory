/**
 * Typed i18n compatible with Chrome's `_locales/<locale>/messages.json` format.
 *
 * - Define messages once in TS (`en` is the source of truth for keys).
 * - `pt_BR` must provide every key (enforced by the type system).
 * - At runtime `t()` prefers `chrome.i18n.getMessage` (so the store listing / manifest
 *   strings and the UI share one source) and falls back to the in-memory dictionary.
 * - `toChromeMessages()` produces the exact JSON to write into `public/_locales`.
 */

export const SUPPORTED_LOCALES = ['en', 'pt_BR'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export interface ChromeMessage {
  message: string;
  description?: string;
  placeholders?: Record<string, { content: string; example?: string }>;
}

export type MessageDict = Record<string, ChromeMessage>;
export type Translations<T extends MessageDict> = { en: T } & { [L in Exclude<Locale, 'en'>]?: { [K in keyof T]: ChromeMessage } };

/** Identity helper that keeps literal keys for autocomplete. */
export const defineMessages = <const T extends MessageDict>(messages: T): T => messages;

/** Normalizes `pt-BR`, `pt_br`, `pt` → `pt_BR`; anything unknown → `en`. */
export function normalizeLocale(input: string | undefined | null): Locale {
  if (!input) return 'en';
  const lower = input.replace('-', '_').toLowerCase();
  if (lower.startsWith('pt')) return 'pt_BR';
  return 'en';
}

export function detectLocale(): Locale {
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) return normalizeLocale(chrome.i18n.getUILanguage());
  } catch {
    // not in an extension context
  }
  if (typeof navigator !== 'undefined') return normalizeLocale(navigator.language);
  return 'en';
}

/** Applies Chrome-style substitutions: named `$NAME$` placeholders and positional `$1`..`$9`. */
export function formatMessage(entry: ChromeMessage, substitutions: readonly string[] = []): string {
  const positional = (text: string) =>
    text.replace(/\$\$|\$(\d)/g, (match, n?: string) => (n === undefined ? match : (substitutions[Number(n) - 1] ?? '')));
  let text = entry.message.replace(/\$([A-Za-z0-9_@]+)\$/g, (match, name: string) => {
    const placeholder = Object.entries(entry.placeholders ?? {}).find(([k]) => k.toLowerCase() === name.toLowerCase());
    return placeholder ? positional(placeholder[1].content) : match;
  });
  text = positional(text);
  return text.replace(/\$\$/g, '$');
}

export interface I18nOptions {
  /** Force a locale (tests, manual language switch). Defaults to `detectLocale()`. */
  locale?: Locale;
  /** Use `chrome.i18n.getMessage` when available. Default: true. Set to false when `locale` is forced. */
  useChromeI18n?: boolean;
}

export function createI18n<T extends MessageDict>(translations: Translations<T>, options: I18nOptions = {}) {
  const locale = options.locale ?? detectLocale();
  const useChrome = options.useChromeI18n ?? options.locale === undefined;
  const dict: Record<string, ChromeMessage> = { ...translations.en, ...(translations[locale as Exclude<Locale, 'en'>] ?? {}) };

  function t(key: keyof T & string, ...substitutions: string[]): string {
    if (useChrome && typeof chrome !== 'undefined' && chrome.i18n?.getMessage) {
      try {
        const native = chrome.i18n.getMessage(key, substitutions);
        if (native) return native;
      } catch {
        // key not in _locales: fall back below
      }
    }
    const entry = dict[key];
    return entry ? formatMessage(entry, substitutions) : key;
  }

  return { t, locale };
}

export type I18n<T extends MessageDict> = ReturnType<typeof createI18n<T>>;

/** Returns `{ en: {...}, pt_BR: {...} }` ready to be written as `_locales/<locale>/messages.json`. */
export function toChromeMessages<T extends MessageDict>(translations: Translations<T>): Partial<Record<Locale, MessageDict>> {
  const out: Partial<Record<Locale, MessageDict>> = {};
  for (const locale of SUPPORTED_LOCALES) {
    const dict = translations[locale as keyof Translations<T>] as MessageDict | undefined;
    if (dict) out[locale] = dict;
  }
  return out;
}

/** Lists keys present in `en` but missing from other locales (useful in tests / CI). */
export function findMissingKeys(translations: Record<string, MessageDict | undefined>): Record<string, string[]> {
  const base = Object.keys(translations.en ?? {});
  const result: Record<string, string[]> = {};
  for (const [locale, dict] of Object.entries(translations)) {
    if (locale === 'en' || !dict) continue;
    const missing = base.filter((k) => !(k in dict));
    if (missing.length) result[locale] = missing;
  }
  return result;
}
