import { defineLicenseConfig, defineLimits } from '@factory/core-licensing';

export const APP = {
  slug: '01-privacy-blur',
  name: 'Privacy Blur',
  /** Shown in the privacy policy (tools/generate-privacy.mjs). */
  // TODO: real support address before publishing.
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

/** Free: unlimited manual blur + intensity + clear. Pro: regex auto-blur, domain rules, presets. */
export const limits = defineLimits({
  free: { manualBlur: true, autoRegex: false, domainRules: false, presets: false },
  pro: { manualBlur: true, autoRegex: true, domainRules: true, presets: true },
});
