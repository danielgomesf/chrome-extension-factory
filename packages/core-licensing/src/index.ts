export { defineLicenseConfig, readMockProFromEnv, DAY_MS, HOUR_MS, type LicenseConfig } from './config';
export {
  activateLicense,
  deactivateLicense,
  validateLicense,
  LicenseNetworkError,
  LEMONSQUEEZY_API,
  type ActivateResponse,
  type ValidateResponse,
  type DeactivateResponse,
  type LicenseMeta,
  type FetchLike,
} from './api';
export {
  createLicenseManager,
  deriveLicenseStatus,
  checkProductLock,
  EMPTY_LICENSE,
  LicenseCache,
  type LicenseManager,
  type LicenseSnapshot,
  type LicenseStatus,
  type ActivationResult,
  type LicenseFailureReason,
} from './manager';
export { defineLimits, type LimitValue } from './limits';
export { licensingMessages, createLicensingI18n, type LicensingMessageKey } from './messages';
