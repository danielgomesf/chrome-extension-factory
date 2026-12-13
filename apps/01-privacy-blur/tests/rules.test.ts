import { describe, expect, it } from 'vitest';
import { findMissingKeys } from '@factory/core-i18n';
import { createMemoryStorageMock, createStorageBucket } from '@factory/core-storage';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { limits } from '../src/config';
import { BUILT_IN_PRESETS, DomainRulesSchema, findRuleForUrl, hostnameKey, makePreset, originPatterns, removeRule, upsertRule } from '../src/domain/rules';
import { messages } from '../src/i18n';

describe('domain rules', () => {
  it('normalizes hostnames', () => {
    expect(hostnameKey('https://www.Stripe.com/dashboard?x=1')).toBe('stripe.com');
    expect(hostnameKey('chrome://extensions')).toBeNull();
    expect(hostnameKey('not a url')).toBeNull();
  });

  it('requests access only to the chosen domain', () => {
    expect(originPatterns('stripe.com')).toEqual(['https://stripe.com/*', 'https://www.stripe.com/*']);
  });

  it('upserts, merges selectors and removes rules', () => {
    let rules = upsertRule({}, { hostname: 'bank.com', selectors: ['#a'], kinds: ['money'], intensity: 8, autoApply: false }, 1);
    rules = upsertRule(rules, { hostname: 'bank.com', selectors: ['#a', '#b'], kinds: ['money', 'cpf'], intensity: 14, autoApply: true }, 2);
    expect(rules['bank.com']).toEqual({ hostname: 'bank.com', selectors: ['#a', '#b'], kinds: ['money', 'cpf'], intensity: 14, autoApply: true, updatedAt: 2 });
    expect(removeRule(rules, 'bank.com')).toEqual({});
  });

  it('matches subdomains to the saved domain', () => {
    const rules = upsertRule({}, { hostname: 'stripe.com', selectors: [], kinds: [], intensity: 8, autoApply: true });
    expect(findRuleForUrl(rules, 'https://dashboard.stripe.com/payments')?.hostname).toBe('stripe.com');
    expect(findRuleForUrl(rules, 'https://notstripe.com/')).toBeNull();
  });

  it('persists rules through a validated storage bucket', async () => {
    const bucket = createStorageBucket('pb:rules', DomainRulesSchema, {}, 'local', { adapter: createMemoryStorageMock() });
    await bucket.update((r) => upsertRule(r, { hostname: 'x.com', selectors: ['#s'], kinds: ['email'], intensity: 4, autoApply: false }));
    expect(Object.keys(await bucket.get())).toEqual(['x.com']);
  });

  it('builds presets', () => {
    const p = makePreset('  Gravação  ', 14, ['email']);
    expect(p).toMatchObject({ name: 'Gravação', intensity: 14, kinds: ['email'], builtIn: false });
    expect(BUILT_IN_PRESETS.find((x) => x.id === 'live')?.intensity).toBe(14);
  });
});

describe('Free vs Pro', () => {
  it('manual blur is free; regex, domain rules and presets are Pro', () => {
    expect(limits.allows(false, 'manualBlur')).toBe(true);
    for (const feature of ['autoRegex', 'domainRules', 'presets'] as const) {
      expect(limits.allows(false, feature)).toBe(false);
      expect(limits.allows(true, feature)).toBe(true);
    }
  });
});

describe('store hygiene', () => {
  it('requests only activeTab, scripting and storage; host access is optional', () => {
    const config = readFileSync(join(import.meta.dirname, '..', 'wxt.config.ts'), 'utf8');
    const list = (key: string) => [...(config.match(new RegExp(`\\b${key}: \\[([^\\]]*)\\]`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(list('permissions')).toEqual(['activeTab', 'scripting', 'storage']);
    expect(list('host_permissions')).toEqual([]);
    expect(list('optional_host_permissions')).toEqual(['https://*/*', 'http://*/*']);
    expect(config).not.toMatch(/content_scripts|<all_urls>|'tabs'/);
  });

  it('has every UI string translated', () => {
    expect(findMissingKeys(messages)).toEqual({});
  });
});
