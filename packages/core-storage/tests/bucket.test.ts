import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { installChromeMock, uninstallChromeMock } from '@factory/test-utils';
import { createMemoryStorageMock, createStorageBucket } from '../src';

const Settings = z.object({
  intensity: z.union([z.literal(4), z.literal(8), z.literal(14)]),
  paused: z.boolean(),
  domains: z.array(z.string()),
});
type Settings = z.infer<typeof Settings>;
const DEFAULTS: Settings = { intensity: 8, paused: false, domains: [] };

describe('createStorageBucket (memory adapter)', () => {
  let adapter: ReturnType<typeof createMemoryStorageMock>;
  const silent = { onInvalid: () => {} };
  beforeEach(() => {
    adapter = createMemoryStorageMock();
  });

  it('returns the default when nothing is stored', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    expect(await bucket.get()).toEqual(DEFAULTS);
  });

  it('returns a fresh copy of the default every time (no shared mutation)', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    const a = await bucket.get();
    a.domains.push('mutated.com');
    expect((await bucket.get()).domains).toEqual([]);
    expect(DEFAULTS.domains).toEqual([]);
  });

  it('persists values with set() and reads them back', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    await bucket.set({ intensity: 14, paused: true, domains: ['stripe.com'] });
    expect(await bucket.get()).toEqual({ intensity: 14, paused: true, domains: ['stripe.com'] });
    expect(adapter.dump()).toHaveProperty('settings');
  });

  it('rejects invalid writes with a ZodError and keeps the previous value', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    await bucket.set({ ...DEFAULTS, intensity: 4 });
    await expect(bucket.set({ ...DEFAULTS, intensity: 99 as 4 })).rejects.toBeInstanceOf(z.ZodError);
    expect((await bucket.get()).intensity).toBe(4);
  });

  it('falls back to the default on corrupted data without throwing', async () => {
    const onInvalid = vi.fn();
    adapter.setRaw('settings', 'garbage{');
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter, onInvalid });
    expect(await bucket.get()).toEqual(DEFAULTS);
    expect(onInvalid).toHaveBeenCalledOnce();
    expect(onInvalid.mock.calls[0]![0]).toBe('garbage{');
  });

  it('migrates legacy data and persists the migrated value', async () => {
    adapter.setRaw('settings', { blurPx: 14, paused: 'yes' }); // v0 shape
    const migrate = vi.fn((raw: unknown) => {
      const old = raw as { blurPx: number; paused: string };
      return { intensity: old.blurPx, paused: old.paused === 'yes', domains: [] };
    });
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter, migrate });
    expect(await bucket.get()).toEqual({ intensity: 14, paused: true, domains: [] });
    expect(adapter.dump().settings).toEqual({ intensity: 14, paused: true, domains: [] });
    await bucket.get();
    expect(migrate).toHaveBeenCalledOnce(); // already migrated on the second read
  });

  it('falls back to the default when migration throws or produces invalid data', async () => {
    adapter.setRaw('settings', { legacy: true });
    const throwing = createStorageBucket('settings', Settings, DEFAULTS, 'local', {
      adapter,
      ...silent,
      migrate: () => {
        throw new Error('boom');
      },
    });
    expect(await throwing.get()).toEqual(DEFAULTS);
    const invalid = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter, ...silent, migrate: () => ({ nope: 1 }) });
    expect(await invalid.get()).toEqual(DEFAULTS);
  });

  it('strips unknown keys according to the schema', async () => {
    adapter.setRaw('settings', { ...DEFAULTS, extra: 'field' });
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    expect(await bucket.get()).toEqual(DEFAULTS);
  });

  it('update() applies a function to the current value', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    const next = await bucket.update((s) => ({ ...s, domains: [...s.domains, 'bank.com'] }));
    expect(next.domains).toEqual(['bank.com']);
    expect((await bucket.get()).domains).toEqual(['bank.com']);
  });

  it('serializes concurrent update() calls so no write is lost', async () => {
    const Counter = z.object({ n: z.number().int() });
    const bucket = createStorageBucket('counter', Counter, { n: 0 }, 'local', { adapter });
    await Promise.all(Array.from({ length: 20 }, () => bucket.update(async (c) => ({ n: c.n + 1 }))));
    expect(await bucket.get()).toEqual({ n: 20 });
  });

  it('a failing update() does not block later updates', async () => {
    const Counter = z.object({ n: z.number() });
    const bucket = createStorageBucket('counter', Counter, { n: 0 }, 'local', { adapter });
    await expect(
      bucket.update(() => {
        throw new Error('fail');
      }),
    ).rejects.toThrow('fail');
    await expect(bucket.update((c) => ({ n: c.n + 1 }))).resolves.toEqual({ n: 1 });
  });

  it('reset() brings back the default', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter });
    await bucket.set({ ...DEFAULTS, paused: true });
    await bucket.reset();
    expect(await bucket.get()).toEqual(DEFAULTS);
  });

  it('subscribe() emits validated values and stops after unsubscribe', async () => {
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local', { adapter, ...silent });
    const cb = vi.fn();
    const off = bucket.subscribe(cb);
    await bucket.set({ ...DEFAULTS, paused: true });
    await adapter.set('settings', 'corrupted'); // another context writes junk
    await bucket.reset();
    off();
    await bucket.set(DEFAULTS);
    expect(cb.mock.calls.map((c) => c[0])).toEqual([{ ...DEFAULTS, paused: true }, DEFAULTS, DEFAULTS]);
  });

  it('throws at creation time if the default value is invalid', () => {
    expect(() => createStorageBucket('x', Settings, { intensity: 1 } as unknown as Settings, 'local', { adapter })).toThrow();
  });
});

describe('createStorageBucket (chrome.storage)', () => {
  afterEach(() => uninstallChromeMock());

  it('uses the requested area and isolates local from sync', async () => {
    const chromeMock = installChromeMock();
    const local = createStorageBucket('settings', Settings, DEFAULTS, 'local');
    const sync = createStorageBucket('settings', Settings, DEFAULTS, 'sync');
    await sync.set({ ...DEFAULTS, intensity: 4 });
    expect(await local.get()).toEqual(DEFAULTS);
    expect(await sync.get()).toEqual({ ...DEFAULTS, intensity: 4 });
    expect(chromeMock.storage.sync.dump()).toEqual({ settings: { ...DEFAULTS, intensity: 4 } });
  });

  it('subscribe() only fires for its own key and area', async () => {
    const chromeMock = installChromeMock();
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local');
    const cb = vi.fn();
    bucket.subscribe(cb);
    await chromeMock.storage.sync.set({ settings: { ...DEFAULTS, paused: true } });
    await chromeMock.storage.local.set({ other: 1 });
    expect(cb).not.toHaveBeenCalled();
    await chromeMock.storage.local.set({ settings: { ...DEFAULTS, paused: true } });
    expect(cb).toHaveBeenCalledWith({ ...DEFAULTS, paused: true });
  });

  it('gives a clear error when chrome.storage is missing', async () => {
    uninstallChromeMock();
    const bucket = createStorageBucket('settings', Settings, DEFAULTS, 'local');
    await expect(bucket.get()).rejects.toThrow(/chrome.storage.local is not available/);
  });
});
