import { beforeEach, describe, expect, it } from 'vitest';
import { createMemoryStorageMock } from '@factory/core-storage';
import {
  activateLicense,
  checkProductLock,
  createLicenseManager,
  DAY_MS,
  defineLimits,
  deriveLicenseStatus,
  EMPTY_LICENSE,
  HOUR_MS,
  LEMONSQUEEZY_API,
  LicenseNetworkError,
  type LicenseCache,
} from '../src';
import { CONFIG, createLemonSqueezyMock, meta, OTHER_PRODUCT_KEY, responses, VALID_KEY } from './fixtures';

const T0 = Date.UTC(2026, 11, 1, 12, 0, 0);

function setup(config = CONFIG) {
  const api = createLemonSqueezyMock();
  const storage = createMemoryStorageMock();
  let now = T0;
  const manager = createLicenseManager(config, { fetch: api.fetch, adapter: storage, now: () => now });
  return {
    api,
    storage,
    manager,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('LemonSqueezy API client', () => {
  it('POSTs form-encoded data to /v1/licenses/activate', async () => {
    const api = createLemonSqueezyMock();
    await activateLicense(VALID_KEY, 'My device', { fetch: api.fetch });
    const [call] = api.calls;
    expect(call!.url).toBe(`${LEMONSQUEEZY_API}/activate`);
    expect(call!.url).toBe('https://api.lemonsqueezy.com/v1/licenses/activate');
    expect(call!.method).toBe('POST');
    expect(call!.headers.accept).toBe('application/json');
    expect(call!.form).toEqual({ license_key: VALID_KEY, instance_name: 'My device' });
  });

  it('turns fetch failures and 5xx into LicenseNetworkError', async () => {
    const api = createLemonSqueezyMock();
    api.goOffline();
    await expect(activateLicense(VALID_KEY, 'x', { fetch: api.fetch })).rejects.toBeInstanceOf(LicenseNetworkError);
    api.handlers.activate = () => ({ status: 503, json: { message: 'down' } });
    await expect(activateLicense(VALID_KEY, 'x', { fetch: api.fetch })).rejects.toBeInstanceOf(LicenseNetworkError);
  });
});

describe('product lock (store_id + product_id)', () => {
  it('accepts only the configured store and product', () => {
    expect(checkProductLock(meta(), CONFIG)).toBeNull();
    expect(checkProductLock(meta({ product_id: 222 }), CONFIG)).toMatch(/another product/);
    expect(checkProductLock(meta({ store_id: 9 }), CONFIG)).toMatch(/another store/);
    expect(checkProductLock(null, CONFIG)).toMatch(/no product metadata/);
  });

  it('optionally restricts variants', () => {
    const cfg = { ...CONFIG, variantIds: [5] };
    expect(checkProductLock(meta({ variant_id: 5 }), cfg)).toBeNull();
    expect(checkProductLock(meta({ variant_id: 6 }), cfg)).toMatch(/variant 6/);
  });

  it('rejects a key from another extension WITHOUT consuming an activation', async () => {
    const { manager, api, storage } = setup();
    const result = await manager.activate(OTHER_PRODUCT_KEY);
    expect(result).toMatchObject({ ok: false, reason: 'wrong_product' });
    expect(api.callsTo('activate')).toHaveLength(0);
    expect((await manager.getSnapshot()).isPro).toBe(false);
    expect(storage.dump()['factory:license']).toBeUndefined();
  });

  it('rolls back the activation if the activate response points to another product', async () => {
    const { manager, api } = setup();
    api.handlers.activate = () => responses.activateOk(meta({ product_id: 222 }));
    const result = await manager.activate(VALID_KEY);
    expect(result).toMatchObject({ ok: false, reason: 'wrong_product' });
    expect(api.callsTo('deactivate')).toHaveLength(1);
    expect(api.callsTo('deactivate')[0]!.form).toEqual({ license_key: VALID_KEY, instance_id: 'inst-123' });
  });

  it('revokes Pro on refresh if the server now reports another product', async () => {
    const { manager, api, advance } = setup();
    await manager.activate(VALID_KEY);
    api.handlers.validate = () => responses.validateOk(meta({ product_id: 222 }));
    advance(2 * DAY_MS);
    const s = await manager.refresh();
    expect(s).toMatchObject({ isPro: false, status: 'invalid' });
    expect(s.cache.invalidReason).toMatch(/another product/);
  });
});

describe('activation', () => {
  it('activates a valid key and caches it in storage', async () => {
    const { manager, api, storage } = setup();
    const result = await manager.activate(`  ${VALID_KEY}\n`);
    expect(result.ok).toBe(true);
    expect(api.callsTo('activate')[0]!.form).toEqual({ license_key: VALID_KEY, instance_name: 'Privacy Blur (Chrome)' });
    const stored = storage.dump()['factory:license'] as LicenseCache;
    expect(stored).toMatchObject({ licenseKey: VALID_KEY, instanceId: 'inst-123', state: 'active', lastValidatedAt: T0, customerEmail: 'ana@example.com' });
    expect(await manager.getSnapshot()).toMatchObject({ isPro: true, status: 'active' });
  });

  it.each([
    ['', 'empty_key'],
    ['nope', 'invalid_key'],
  ])('rejects %j with %s', async (key, reason) => {
    const { manager } = setup();
    expect(await manager.activate(key)).toMatchObject({ ok: false, reason });
  });

  it('reports the activation limit', async () => {
    const { manager, api } = setup();
    api.handlers.activate = () => responses.activateLimit();
    expect(await manager.activate(VALID_KEY)).toMatchObject({ ok: false, reason: 'activation_limit' });
  });

  it('refuses expired or disabled licenses', async () => {
    const { manager, api } = setup();
    api.handlers.validate = () => responses.validateOk(meta(), 'expired');
    expect(await manager.activate(VALID_KEY)).toMatchObject({ ok: false, reason: 'expired' });
    api.handlers.validate = () => responses.validateOk(meta(), 'disabled');
    expect(await manager.activate(VALID_KEY)).toMatchObject({ ok: false, reason: 'disabled' });
    expect(api.callsTo('activate')).toHaveLength(0);
  });

  it('returns a network reason when offline during activation', async () => {
    const { manager, api } = setup();
    api.goOffline();
    expect(await manager.activate(VALID_KEY)).toMatchObject({ ok: false, reason: 'network' });
  });
});

describe('offline grace period (7 days)', () => {
  async function activated() {
    const ctx = setup();
    await ctx.manager.activate(VALID_KEY);
    ctx.api.goOffline();
    return ctx;
  }

  it('does not hit the network when validated less than 24h ago', async () => {
    const { manager, api, advance } = await activated();
    const before = api.calls.length;
    advance(23 * HOUR_MS);
    expect(await manager.refresh()).toMatchObject({ isPro: true, status: 'active' });
    expect(api.calls.length).toBe(before);
  });

  it('keeps Pro offline for up to 7 days after the last successful validation', async () => {
    const { manager, advance } = await activated();
    advance(3 * DAY_MS);
    const s = await manager.refresh();
    expect(s).toMatchObject({ isPro: true, status: 'offline_grace' });
    expect(s.graceRemainingMs).toBe(4 * DAY_MS);

    advance(4 * DAY_MS); // exactly 7 days
    expect(await manager.refresh()).toMatchObject({ isPro: true, status: 'offline_grace', graceRemainingMs: 0 });
  });

  it('falls back to Free after 7 days offline, without deleting the key', async () => {
    const { manager, advance, storage } = await activated();
    advance(7 * DAY_MS + 1);
    const s = await manager.refresh();
    expect(s).toMatchObject({ isPro: false, status: 'grace_expired' });
    expect((storage.dump()['factory:license'] as LicenseCache).licenseKey).toBe(VALID_KEY);
  });

  it('failed attempts do not extend the grace period', async () => {
    const { manager, advance, storage } = await activated();
    for (let day = 0; day < 8; day++) {
      advance(DAY_MS);
      await manager.refresh({ force: true });
    }
    const cache = storage.dump()['factory:license'] as LicenseCache;
    expect(cache.lastValidatedAt).toBe(T0);
    expect(cache.lastCheckedAt).toBe(T0 + 8 * DAY_MS);
    expect((await manager.getSnapshot()).isPro).toBe(false);
  });

  it('recovers Pro as soon as the connection comes back', async () => {
    const { manager, api, advance } = await activated();
    advance(10 * DAY_MS);
    expect((await manager.refresh()).isPro).toBe(false);
    api.handlers.validate = () => responses.validateOk();
    const s = await manager.refresh();
    expect(s).toMatchObject({ isPro: true, status: 'active' });
    expect(s.cache.lastValidatedAt).toBe(T0 + 10 * DAY_MS);
    expect(api.callsTo('validate').at(-1)!.form).toEqual({ license_key: VALID_KEY, instance_id: 'inst-123' });
  });

  it('treats 5xx / rate limits as offline, not as an invalid key', async () => {
    const { manager, api, advance } = await activated();
    api.handlers.validate = () => ({ status: 500, json: {} });
    advance(2 * DAY_MS);
    expect(await manager.refresh()).toMatchObject({ isPro: true, status: 'offline_grace' });
    api.handlers.validate = () => ({ status: 429, json: {} });
    expect(await manager.refresh()).toMatchObject({ isPro: true, status: 'offline_grace' });
  });

  it('honours a custom grace window', () => {
    const cache: LicenseCache = { ...EMPTY_LICENSE, licenseKey: 'k', state: 'active', lastValidatedAt: T0 };
    expect(deriveLicenseStatus(cache, { ...CONFIG, offlineGraceDays: 3 }, T0 + 4 * DAY_MS).status).toBe('grace_expired');
    expect(deriveLicenseStatus(cache, CONFIG, T0 + 4 * DAY_MS).status).toBe('offline_grace');
  });
});

describe('revocation and deactivation', () => {
  it('drops Pro immediately when the server says the key/instance is no longer valid', async () => {
    const { manager, api, advance } = setup();
    await manager.activate(VALID_KEY);
    api.handlers.validate = () => responses.validateInstanceGone();
    advance(25 * HOUR_MS);
    expect(await manager.refresh()).toMatchObject({ isPro: false, status: 'invalid' });
  });

  it('deactivate() frees the slot on the server and clears the cache', async () => {
    const { manager, api, storage } = setup();
    await manager.activate(VALID_KEY);
    expect(await manager.deactivate()).toEqual({ remote: true });
    expect(api.callsTo('deactivate')[0]!.form).toEqual({ license_key: VALID_KEY, instance_id: 'inst-123' });
    expect(storage.dump()['factory:license']).toEqual(EMPTY_LICENSE);
    expect((await manager.getSnapshot()).status).toBe('free');
  });

  it('deactivate() still clears locally when offline', async () => {
    const { manager, api } = setup();
    await manager.activate(VALID_KEY);
    api.goOffline();
    expect(await manager.deactivate()).toEqual({ remote: false });
    expect((await manager.getSnapshot()).isPro).toBe(false);
  });

  it('survives corrupted cache data (falls back to Free)', async () => {
    const { manager, storage } = setup();
    storage.setRaw('factory:license', { licenseKey: 42, state: 'hacked' });
    const original = console.warn;
    console.warn = () => {};
    try {
      expect(await manager.getSnapshot()).toMatchObject({ isPro: false, status: 'free' });
    } finally {
      console.warn = original;
    }
  });
});

describe('mock Pro mode (VITE_MOCK_PRO)', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup({ ...CONFIG, mockPro: true });
  });

  it('unlocks Pro without any network call', async () => {
    expect(await ctx.manager.refresh()).toMatchObject({ isPro: true, status: 'mock' });
    expect(ctx.api.calls).toHaveLength(0);
  });
});

describe('defineLimits', () => {
  const limits = defineLimits({
    free: { prompts: 15, variables: 2, autoBlur: false },
    pro: { prompts: Infinity, variables: Infinity, autoBlur: true },
  });

  it('applies Free vs Pro quotas', () => {
    expect(limits.get(false, 'prompts')).toBe(15);
    expect(limits.canAdd(false, 'prompts', 14)).toBe(true);
    expect(limits.canAdd(false, 'prompts', 15)).toBe(false);
    expect(limits.canAdd(true, 'prompts', 10_000)).toBe(true);
    expect(limits.remaining(false, 'variables', 1)).toBe(1);
    expect(limits.allows(false, 'autoBlur')).toBe(false);
    expect(limits.allows(true, 'autoBlur')).toBe(true);
  });
});
