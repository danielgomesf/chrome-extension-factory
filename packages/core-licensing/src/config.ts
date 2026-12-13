export interface LicenseConfig {
  /** LemonSqueezy store id (`meta.store_id`). */
  storeId: number;
  /** LemonSqueezy product id (`meta.product_id`). A key from another product is rejected. */
  productId: number;
  /** Optional allow-list of variant ids (e.g. only the "Lifetime" variant unlocks Pro). */
  variantIds?: number[];
  /** Checkout URL opened by "Upgrade" buttons. */
  checkoutUrl: string;
  /** Shown in the LemonSqueezy dashboard for each activation. Default: "<appName> (Chrome)". */
  instanceName?: string;
  appName: string;
  /** Days a Pro user keeps access without reaching the API. Default: 7. */
  offlineGraceDays?: number;
  /** How often to re-validate online. Default: 24h. */
  revalidateEveryHours?: number;
  /** Forces Pro on (dev/visual tests). Defaults to `VITE_MOCK_PRO=true`. */
  mockPro?: boolean;
  /** chrome.storage key holding the cached license. Default: "factory:license". */
  storageKey?: string;
}

export const DAY_MS = 24 * 60 * 60 * 1000;
export const HOUR_MS = 60 * 60 * 1000;

export const defineLicenseConfig = (config: LicenseConfig): LicenseConfig => config;

/** Reads `VITE_MOCK_PRO` from Vite's env (inlined at build time by WXT/Vite). */
export function readMockProFromEnv(): boolean {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
    const value = env?.VITE_MOCK_PRO;
    return value === true || value === 'true' || value === '1';
  } catch {
    return false;
  }
}
