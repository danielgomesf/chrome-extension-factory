import { afterEach, describe, expect, it } from 'vitest';
import { installChromeMock, uninstallChromeMock } from '@factory/test-utils';
import { createI18n, defineMessages, findMissingKeys, formatMessage, normalizeLocale, toChromeMessages } from '../src';

const en = defineMessages({
  hello: { message: 'Hello $NAME$!', placeholders: { name: { content: '$1' } } },
  blurred: { message: '$1 elements blurred' },
  price: { message: 'Costs $$9' },
});
const pt_BR = {
  hello: { message: 'Olá $NAME$!', placeholders: { name: { content: '$1' } } },
  blurred: { message: '$1 elementos borrados' },
  price: { message: 'Custa $$9' },
};

afterEach(() => uninstallChromeMock());

describe('core-i18n', () => {
  it('normalizes locales', () => {
    expect(normalizeLocale('pt-BR')).toBe('pt_BR');
    expect(normalizeLocale('pt')).toBe('pt_BR');
    expect(normalizeLocale('en-US')).toBe('en');
    expect(normalizeLocale('fr')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');
  });

  it('formats named and positional placeholders like Chrome', () => {
    expect(formatMessage(en.hello, ['Ana'])).toBe('Hello Ana!');
    expect(formatMessage(en.blurred, ['3'])).toBe('3 elements blurred');
    expect(formatMessage(en.price)).toBe('Costs $9');
  });

  it('translates with a forced locale', () => {
    const { t, locale } = createI18n({ en, pt_BR }, { locale: 'pt_BR' });
    expect(locale).toBe('pt_BR');
    expect(t('hello', 'Ana')).toBe('Olá Ana!');
  });

  it('detects the locale from chrome.i18n and prefers native messages', () => {
    installChromeMock({ uiLanguage: 'pt-BR', messages: { blurred: { message: 'nativo $1' } } });
    const { t, locale } = createI18n({ en, pt_BR });
    expect(locale).toBe('pt_BR');
    expect(t('blurred', '2')).toBe('nativo 2');
    expect(t('hello', 'Ana')).toBe('Olá Ana!'); // not in _locales → in-memory fallback
  });

  it('falls back to english, then to the key', () => {
    const { t } = createI18n({ en }, { locale: 'pt_BR' });
    expect(t('blurred', '1')).toBe('1 elements blurred');
    expect(t('missing' as 'hello')).toBe('missing');
  });

  it('exports chrome _locales payloads and finds missing keys', () => {
    expect(toChromeMessages({ en, pt_BR })).toEqual({ en, pt_BR });
    expect(findMissingKeys({ en, pt_BR: { hello: pt_BR.hello } })).toEqual({ pt_BR: ['blurred', 'price'] });
  });
});
