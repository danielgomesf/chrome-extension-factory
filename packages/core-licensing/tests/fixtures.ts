import { createFetchMock, type RecordedRequest } from '@factory/test-utils';
import { LEMONSQUEEZY_API, type LicenseConfig } from '../src';

export const CONFIG: LicenseConfig = {
  appName: 'Privacy Blur',
  storeId: 1000,
  productId: 111,
  checkoutUrl: 'https://factory.lemonsqueezy.com/buy/privacy-blur',
  mockPro: false,
};

export const VALID_KEY = '38b1460a-5104-4067-a91d-77b872934d51';
export const OTHER_PRODUCT_KEY = 'other-product-key';

export const meta = (overrides: Partial<{ store_id: number; product_id: number; variant_id: number }> = {}) => ({
  store_id: 1000,
  order_id: 2,
  order_item_id: 3,
  product_id: 111,
  product_name: 'Privacy Blur Pro',
  variant_id: 5,
  variant_name: 'Lifetime',
  customer_id: 6,
  customer_name: 'Ana',
  customer_email: 'ana@example.com',
  ...overrides,
});

const licenseKey = (status = 'active') => ({
  id: 1,
  status,
  key: VALID_KEY,
  activation_limit: 3,
  activation_usage: 1,
  created_at: '2026-01-01T00:00:00.000000Z',
  expires_at: null,
});

export const responses = {
  validateOk: (m = meta(), status = 'active') => ({ json: { valid: true, error: null, license_key: licenseKey(status), instance: null, meta: m } }),
  validateNotFound: () => ({ status: 404, json: { valid: false, error: 'license_key not found.', license_key: null, instance: null, meta: null } }),
  validateInstanceGone: () => ({
    status: 404,
    json: { valid: false, error: 'license_key instance not found.', license_key: licenseKey(), instance: null, meta: meta() },
  }),
  activateOk: (m = meta()) => ({
    json: {
      activated: true,
      error: null,
      license_key: licenseKey(),
      instance: { id: 'inst-123', name: 'Privacy Blur (Chrome)', created_at: '2026-01-01T00:00:00.000000Z' },
      meta: m,
    },
  }),
  activateLimit: () => ({
    status: 400,
    json: { activated: false, error: 'This license key has reached the activation limit.', license_key: licenseKey(), meta: meta() },
  }),
  deactivateOk: () => ({ json: { deactivated: true, error: null, license_key: licenseKey('inactive'), meta: meta() } }),
};

/** Fake LemonSqueezy API: one handler per endpoint, swappable within a test. */
export function createLemonSqueezyMock() {
  type Handler = (req: RecordedRequest) => { status?: number; json: unknown } | { networkError: true };
  const handlers: Record<'validate' | 'activate' | 'deactivate', Handler> = {
    validate: (req) =>
      req.form.license_key === VALID_KEY
        ? responses.validateOk()
        : req.form.license_key === OTHER_PRODUCT_KEY
          ? responses.validateOk(meta({ product_id: 222 }))
          : responses.validateNotFound(),
    activate: () => responses.activateOk(),
    deactivate: () => responses.deactivateOk(),
  };

  const fetchMock = createFetchMock({
    [`${LEMONSQUEEZY_API}/validate`]: (req) => handlers.validate(req),
    [`${LEMONSQUEEZY_API}/activate`]: (req) => handlers.activate(req),
    [`${LEMONSQUEEZY_API}/deactivate`]: (req) => handlers.deactivate(req),
  });
  const offline = () => ({ networkError: true as const });
  return {
    fetch: fetchMock,
    handlers,
    calls: fetchMock.calls,
    callsTo: (endpoint: 'validate' | 'activate' | 'deactivate') => fetchMock.calls.filter((c) => c.url.endsWith(`/${endpoint}`)),
    goOffline() {
      handlers.validate = offline;
      handlers.activate = offline;
      handlers.deactivate = offline;
    },
  };
}
