import { z } from 'zod';
import { createStorageBucket, type StorageAdapter, type StorageBucket } from '@factory/core-storage';
import {
  activateLicense,
  deactivateLicense,
  LicenseNetworkError,
  validateLicense,
  type ApiOptions,
  type FetchLike,
  type LicenseMeta,
} from './api';
import { DAY_MS, HOUR_MS, readMockProFromEnv, type LicenseConfig } from './config';

export const LicenseCache = z.object({
  licenseKey: z.string().nullable(),
  instanceId: z.string().nullable(),
  /** `active`: last online answer was positive. `invalid`: server said no (or wrong product). */
  state: z.enum(['none', 'active', 'invalid']),
  /** Epoch ms of the last *successful* validation. Drives the offline grace period. */
  lastValidatedAt: z.number().nullable(),
  /** Epoch ms of the last attempt (successful or not). */
  lastCheckedAt: z.number().nullable(),
  invalidReason: z.string().nullable(),
  customerEmail: z.string().nullable(),
  productName: z.string().nullable(),
});
export type LicenseCache = z.infer<typeof LicenseCache>;

export const EMPTY_LICENSE: LicenseCache = {
  licenseKey: null,
  instanceId: null,
  state: 'none',
  lastValidatedAt: null,
  lastCheckedAt: null,
  invalidReason: null,
  customerEmail: null,
  productName: null,
};

/**
 * - `free`: no key
 * - `active`: validated recently
 * - `offline_grace`: validated within the grace window but not recently (offline / pending revalidation) → still Pro
 * - `grace_expired`: last successful validation is older than the grace window → back to Free until online
 * - `invalid`: key rejected, revoked, expired or belongs to another product
 * - `mock`: forced Pro via `VITE_MOCK_PRO`
 */
export type LicenseStatus = 'free' | 'active' | 'offline_grace' | 'grace_expired' | 'invalid' | 'mock';

export type LicenseFailureReason =
  | 'empty_key'
  | 'invalid_key'
  | 'wrong_product'
  | 'activation_limit'
  | 'expired'
  | 'disabled'
  | 'network';

export type ActivationResult = { ok: true; cache: LicenseCache } | { ok: false; reason: LicenseFailureReason; message: string };

export interface LicenseSnapshot {
  isPro: boolean;
  status: LicenseStatus;
  cache: LicenseCache;
  /** Ms left before a Pro user offline falls back to Free (null when not applicable). */
  graceRemainingMs: number | null;
}

export interface LicenseManagerOptions {
  fetch?: FetchLike;
  now?: () => number;
  /** Storage backend override (tests). Defaults to chrome.storage.local. */
  adapter?: StorageAdapter;
}

/** Pure status derivation: exported for tests and for UIs that want to show "offline since…". */
export function deriveLicenseStatus(cache: LicenseCache, config: LicenseConfig, now: number, mockPro = false): LicenseSnapshot {
  if (mockPro) return { isPro: true, status: 'mock', cache, graceRemainingMs: null };
  if (cache.state === 'none' || !cache.licenseKey) return { isPro: false, status: 'free', cache, graceRemainingMs: null };
  if (cache.state === 'invalid') return { isPro: false, status: 'invalid', cache, graceRemainingMs: null };

  const graceMs = (config.offlineGraceDays ?? 7) * DAY_MS;
  const revalidateMs = (config.revalidateEveryHours ?? 24) * HOUR_MS;
  const age = cache.lastValidatedAt === null ? Number.POSITIVE_INFINITY : Math.max(0, now - cache.lastValidatedAt);
  const graceRemainingMs = Math.max(0, graceMs - age);

  if (age > graceMs) return { isPro: false, status: 'grace_expired', cache, graceRemainingMs: 0 };
  if (age > revalidateMs) return { isPro: true, status: 'offline_grace', cache, graceRemainingMs };
  return { isPro: true, status: 'active', cache, graceRemainingMs };
}

/** Ensures the key belongs to *this* extension (store + product, optional variant allow-list). */
export function checkProductLock(meta: LicenseMeta | null | undefined, config: LicenseConfig): string | null {
  if (!meta) return 'License response has no product metadata';
  if (meta.store_id !== config.storeId) return `License belongs to another store (${meta.store_id})`;
  if (meta.product_id !== config.productId) return `License belongs to another product (${meta.product_name ?? meta.product_id})`;
  if (config.variantIds?.length && (meta.variant_id == null || !config.variantIds.includes(meta.variant_id))) {
    return `License variant ${meta.variant_id ?? '?'} does not unlock this extension`;
  }
  return null;
}

function reasonFromStatus(status: string | undefined): LicenseFailureReason | null {
  if (status === 'expired') return 'expired';
  if (status === 'disabled') return 'disabled';
  return null;
}

function reasonFromError(error: string | null | undefined): LicenseFailureReason {
  if (error && /activation limit/i.test(error)) return 'activation_limit';
  if (error && /expired/i.test(error)) return 'expired';
  if (error && /disabled/i.test(error)) return 'disabled';
  return 'invalid_key';
}

export function createLicenseManager(config: LicenseConfig, options: LicenseManagerOptions = {}) {
  const now = options.now ?? Date.now;
  const api: ApiOptions = { fetch: options.fetch };
  const mockPro = config.mockPro ?? readMockProFromEnv();
  const bucket: StorageBucket<LicenseCache> = createStorageBucket(
    config.storageKey ?? 'factory:license',
    LicenseCache,
    EMPTY_LICENSE,
    'local',
    { adapter: options.adapter },
  );
  const instanceName = config.instanceName ?? `${config.appName} (Chrome)`;

  const snapshot = (cache: LicenseCache) => deriveLicenseStatus(cache, config, now(), mockPro);

  async function markInvalid(cache: LicenseCache, reason: string): Promise<LicenseCache> {
    return bucket.set({ ...cache, state: 'invalid', invalidReason: reason, lastCheckedAt: now() });
  }

  return {
    config,
    bucket,
    mockPro,

    async getSnapshot(): Promise<LicenseSnapshot> {
      return snapshot(await bucket.get());
    },

    derive: snapshot,

    /** Subscribes to license changes (e.g. activated from the popup while the side panel is open). */
    subscribe(cb: (s: LicenseSnapshot) => void): () => void {
      return bucket.subscribe((cache) => cb(snapshot(cache)));
    },

    /**
     * Validates the key against LemonSqueezy, then activates one instance on this device.
     * The product lock is checked *before* activating so a wrong key never burns an activation slot.
     */
    async activate(rawKey: string): Promise<ActivationResult> {
      const key = rawKey.trim();
      if (!key) return { ok: false, reason: 'empty_key', message: 'Enter a license key' };

      try {
        const pre = await validateLicense(key, null, api);
        if (!pre.valid && !pre.license_key) return { ok: false, reason: reasonFromError(pre.error), message: pre.error ?? 'Invalid license key' };
        const lockError = checkProductLock(pre.meta, config);
        if (lockError) return { ok: false, reason: 'wrong_product', message: lockError };
        const statusReason = reasonFromStatus(pre.license_key?.status);
        if (statusReason) return { ok: false, reason: statusReason, message: `License is ${pre.license_key?.status}` };

        const res = await activateLicense(key, instanceName, api);
        if (!res.activated || !res.instance) {
          return { ok: false, reason: reasonFromError(res.error), message: res.error ?? 'Activation failed' };
        }
        const postLock = checkProductLock(res.meta, config);
        if (postLock) {
          await deactivateLicense(key, res.instance.id, api).catch(() => undefined);
          return { ok: false, reason: 'wrong_product', message: postLock };
        }
        const cache = await bucket.set({
          licenseKey: key,
          instanceId: res.instance.id,
          state: 'active',
          lastValidatedAt: now(),
          lastCheckedAt: now(),
          invalidReason: null,
          customerEmail: res.meta?.customer_email ?? null,
          productName: res.meta?.product_name ?? null,
        });
        return { ok: true, cache };
      } catch (err) {
        if (err instanceof LicenseNetworkError) return { ok: false, reason: 'network', message: err.message };
        throw err;
      }
    },

    /**
     * Re-validates online when needed. Offline (or API down), the cached state is kept, so a
     * Pro user stays Pro for `offlineGraceDays` after the last successful validation.
     */
    async refresh({ force = false }: { force?: boolean } = {}): Promise<LicenseSnapshot> {
      const cache = await bucket.get();
      if (mockPro || !cache.licenseKey || cache.state === 'none') return snapshot(cache);

      const current = snapshot(cache);
      if (!force && current.status === 'active') return current;

      try {
        const res = await validateLicense(cache.licenseKey, cache.instanceId, api);
        const lockError = checkProductLock(res.meta, config);
        if (lockError) return snapshot(await markInvalid(cache, lockError));
        const statusReason = reasonFromStatus(res.license_key?.status);
        if (!res.valid || statusReason) return snapshot(await markInvalid(cache, res.error ?? statusReason ?? 'invalid'));
        return snapshot(
          await bucket.set({ ...cache, state: 'active', invalidReason: null, lastValidatedAt: now(), lastCheckedAt: now() }),
        );
      } catch (err) {
        if (!(err instanceof LicenseNetworkError)) throw err;
        const updated = await bucket.set({ ...cache, lastCheckedAt: now() });
        return snapshot(updated);
      }
    },

    /** Frees the activation slot on the server (best effort) and clears local data. */
    async deactivate(): Promise<{ remote: boolean }> {
      const cache = await bucket.get();
      let remote = false;
      if (cache.licenseKey && cache.instanceId && cache.state === 'active') {
        try {
          remote = (await deactivateLicense(cache.licenseKey, cache.instanceId, api)).deactivated;
        } catch {
          remote = false;
        }
      }
      await bucket.set(EMPTY_LICENSE);
      return { remote };
    },
  };
}

export type LicenseManager = ReturnType<typeof createLicenseManager>;
