import { defineLicenseConfig, defineLimits } from '@factory/core-licensing';

export const APP = {
  slug: '__SLUG__',
  name: '__APP_NAME__',
  /** Shown in the privacy policy (tools/generate-privacy.mjs). */
  supportEmail: 'support@example.com',
  /** Public APIs the extension may call (listed in the privacy policy). */
  externalServices: [] as string[],
  affiliate: { enabled: false, url: '' },
};

/** LemonSqueezy product (TODO: fill storeId / productId / checkoutUrl before publishing). */
export const license = defineLicenseConfig({
  appName: APP.name,
  storeId: 0,
  productId: 0,
  checkoutUrl: 'https://YOUR-STORE.lemonsqueezy.com/buy/REPLACE-ME',
  offlineGraceDays: 7,
  mockPro: import.meta.env.VITE_MOCK_PRO === 'true',
});

export const limits = defineLimits({
  free: { items: 3 },
  pro: { items: Number.POSITIVE_INFINITY },
});
