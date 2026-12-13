import { z } from 'zod';

export const LEMONSQUEEZY_API = 'https://api.lemonsqueezy.com/v1/licenses';

const Meta = z
  .object({
    store_id: z.number(),
    product_id: z.number(),
    variant_id: z.number().nullish(),
    product_name: z.string().nullish(),
    variant_name: z.string().nullish(),
    customer_name: z.string().nullish(),
    customer_email: z.string().nullish(),
  })
  .loose();

const LicenseKey = z
  .object({
    id: z.number().nullish(),
    status: z.string(),
    key: z.string().nullish(),
    activation_limit: z.number().nullish(),
    activation_usage: z.number().nullish(),
    expires_at: z.string().nullish(),
  })
  .loose();

const Instance = z.object({ id: z.string(), name: z.string().nullish() }).loose();

export const ActivateResponse = z
  .object({
    activated: z.boolean(),
    error: z.string().nullish(),
    license_key: LicenseKey.nullish(),
    instance: Instance.nullish(),
    meta: Meta.nullish(),
  })
  .loose();
export const ValidateResponse = z
  .object({
    valid: z.boolean(),
    error: z.string().nullish(),
    license_key: LicenseKey.nullish(),
    instance: Instance.nullish(),
    meta: Meta.nullish(),
  })
  .loose();
export const DeactivateResponse = z
  .object({ deactivated: z.boolean(), error: z.string().nullish(), meta: Meta.nullish() })
  .loose();

export type ActivateResponse = z.infer<typeof ActivateResponse>;
export type ValidateResponse = z.infer<typeof ValidateResponse>;
export type DeactivateResponse = z.infer<typeof DeactivateResponse>;
export type LicenseMeta = z.infer<typeof Meta>;

/** Thrown when the API could not be reached (offline, DNS, timeout, 5xx, 429). Triggers the offline grace period. */
export class LicenseNetworkError extends Error {
  constructor(message: string, override readonly cause?: unknown) {
    super(message);
    this.name = 'LicenseNetworkError';
  }
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface ApiOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}

async function post<S extends z.ZodType>(path: string, form: Record<string, string>, schema: S, opts: ApiOptions): Promise<z.output<S>> {
  const doFetch = opts.fetch ?? ((input, init) => globalThis.fetch(input, init));
  let res: Response;
  try {
    res = await doFetch(`${LEMONSQUEEZY_API}/${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form).toString(),
      signal: typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(opts.timeoutMs ?? 10_000) : undefined,
    });
  } catch (err) {
    throw new LicenseNetworkError('Could not reach the license server', err);
  }
  if (res.status >= 500 || res.status === 429) throw new LicenseNetworkError(`License server unavailable (${res.status})`);

  let body: unknown;
  try {
    body = await res.json();
  } catch (err) {
    throw new LicenseNetworkError('Invalid response from the license server', err);
  }
  // 4xx responses still carry a well-formed body ({ activated|valid: false, error }).
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new LicenseNetworkError(`Unexpected response from the license server (${res.status})`, parsed.error);
  return parsed.data;
}

/** POST /v1/licenses/activate */
export const activateLicense = (key: string, instanceName: string, opts: ApiOptions = {}) =>
  post('activate', { license_key: key, instance_name: instanceName }, ActivateResponse, opts);

/** POST /v1/licenses/validate (instanceId optional: validating without it does not consume an activation). */
export const validateLicense = (key: string, instanceId?: string | null, opts: ApiOptions = {}) =>
  post('validate', instanceId ? { license_key: key, instance_id: instanceId } : { license_key: key }, ValidateResponse, opts);

/** POST /v1/licenses/deactivate */
export const deactivateLicense = (key: string, instanceId: string, opts: ApiOptions = {}) =>
  post('deactivate', { license_key: key, instance_id: instanceId }, DeactivateResponse, opts);
