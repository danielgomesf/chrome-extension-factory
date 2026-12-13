export interface RecordedRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
  /** Body parsed as `application/x-www-form-urlencoded` (empty when not applicable). */
  form: Record<string, string>;
}

export type MockRoute =
  | { status?: number; json: unknown }
  | { networkError: true }
  | ((req: RecordedRequest) => { status?: number; json: unknown } | { networkError: true });

/**
 * Tiny `fetch` replacement. Routes match by URL prefix; unmatched URLs answer 404.
 * Every call is recorded in `calls` for assertions.
 */
export function createFetchMock(routes: Record<string, MockRoute> = {}) {
  const calls: RecordedRequest[] = [];
  const table = new Map(Object.entries(routes));

  const fetchMock = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const headers: Record<string, string> = {};
    new Headers(init.headers).forEach((v, k) => (headers[k] = v));
    const body = typeof init.body === 'string' ? init.body : init.body instanceof URLSearchParams ? init.body.toString() : '';
    const form = headers['content-type']?.includes('x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(body)) : {};
    const req: RecordedRequest = { url, method: (init.method ?? 'GET').toUpperCase(), headers, body, form };
    calls.push(req);

    const key = [...table.keys()].find((prefix) => url.startsWith(prefix));
    const route = key === undefined ? { status: 404, json: { error: 'Not found' } } : table.get(key)!;
    const result = typeof route === 'function' ? route(req) : route;
    if ('networkError' in result) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(result.json), {
      status: result.status ?? 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  return Object.assign(fetchMock, {
    calls,
    /** Replace or add a route at any point in a test. */
    route(prefix: string, r: MockRoute) {
      table.set(prefix, r);
    },
  });
}

export type FetchMock = ReturnType<typeof createFetchMock>;
