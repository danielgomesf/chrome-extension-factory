import type { z } from 'zod';
import { chromeStorageAdapter, type StorageAdapter, type StorageAreaName } from './adapter';

export interface BucketOptions<T> {
  /** Override the backend (tests, Storybook). Defaults to `chrome.storage.<area>`. */
  adapter?: StorageAdapter;
  /**
   * Converts legacy/raw data into the current shape. Called only when the stored value
   * fails schema validation. If the migrated value is valid it is persisted.
   */
  migrate?: (raw: unknown) => unknown;
  /** Called when stored data is invalid and could not be migrated (defaults to `console.warn`). */
  onInvalid?: (raw: unknown, error: z.ZodError) => void;
  /** Supplies a fresh default each time (avoids shared mutable defaults). Defaults to `structuredClone(defaultValue)`. */
  cloneDefault?: (value: T) => T;
}

export interface StorageBucket<T> {
  readonly key: string;
  readonly area: StorageAreaName;
  /** Reads, validates and (when needed) migrates the stored value. Never throws on bad data. */
  get(): Promise<T>;
  /** Validates and writes. Throws a `ZodError` if `value` does not match the schema. */
  set(value: T): Promise<T>;
  /** Read-modify-write helper. Updates are serialized per bucket instance. */
  update(fn: (current: T) => T | Promise<T>): Promise<T>;
  /** Removes the key, so the next `get()` returns the default value. */
  reset(): Promise<void>;
  /** Subscribes to changes coming from any context. Returns an unsubscribe function. */
  subscribe(cb: (value: T) => void): () => void;
}

export function createStorageBucket<S extends z.ZodType>(
  key: string,
  schema: S,
  defaultValue: z.output<S>,
  area: StorageAreaName = 'local',
  options: BucketOptions<z.output<S>> = {},
): StorageBucket<z.output<S>> {
  type T = z.output<S>;
  const adapter = options.adapter ?? chromeStorageAdapter(area);
  const freshDefault = (): T => (options.cloneDefault ?? structuredClone)(defaultValue);
  const onInvalid =
    options.onInvalid ??
    ((_raw: unknown, error: z.ZodError) =>
      console.warn(`[core-storage] invalid data for "${key}", falling back to default`, error.issues));

  // The default must itself be valid, otherwise every fallback would be broken.
  schema.parse(defaultValue);

  /** Parses raw data. Returns `{ value, persist }` where `persist` means a migration produced new data. */
  function resolve(raw: unknown): { value: T; persist: boolean } {
    if (raw === undefined) return { value: freshDefault(), persist: false };
    const parsed = schema.safeParse(raw);
    if (parsed.success) return { value: parsed.data as T, persist: false };

    if (options.migrate) {
      try {
        const migrated = schema.safeParse(options.migrate(raw));
        if (migrated.success) return { value: migrated.data as T, persist: true };
      } catch {
        // fall through to default
      }
    }
    onInvalid(raw, parsed.error);
    return { value: freshDefault(), persist: false };
  }

  let queue: Promise<unknown> = Promise.resolve();
  const serialize = <R>(task: () => Promise<R>): Promise<R> => {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  };

  const bucket: StorageBucket<T> = {
    key,
    area,
    async get() {
      const { value, persist } = resolve(await adapter.get(key));
      if (persist) await adapter.set(key, value);
      return value;
    },
    async set(value) {
      const valid = schema.parse(value) as T;
      await adapter.set(key, valid);
      return valid;
    },
    update(fn) {
      return serialize(async () => bucket.set(await fn(await bucket.get())));
    },
    async reset() {
      await adapter.remove(key);
    },
    subscribe(cb) {
      return adapter.watch(key, (raw) => cb(resolve(raw).value));
    },
  };
  return bucket;
}
