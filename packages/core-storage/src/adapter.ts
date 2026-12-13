export type StorageAreaName = 'local' | 'sync' | 'session';

/**
 * Minimal key/value backend used by buckets. The default implementation talks to
 * `chrome.storage.<area>`; tests use `createMemoryStorageMock()`.
 */
export interface StorageAdapter {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
  /** Calls `listener` whenever `key` changes (from any extension context). Returns an unsubscribe function. */
  watch(key: string, listener: (newValue: unknown) => void): () => void;
}

export function chromeStorageAdapter(area: StorageAreaName = 'local'): StorageAdapter {
  const storageArea = () => {
    if (typeof chrome === 'undefined' || !chrome.storage?.[area]) {
      throw new Error(`[core-storage] chrome.storage.${area} is not available in this context`);
    }
    return chrome.storage[area];
  };

  return {
    async get(key) {
      const result = await storageArea().get(key);
      return result[key];
    },
    async set(key, value) {
      await storageArea().set({ [key]: value });
    },
    async remove(key) {
      await storageArea().remove(key);
    },
    watch(key, listener) {
      const handler = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
        if (areaName === area && key in changes) listener(changes[key]!.newValue);
      };
      chrome.storage.onChanged.addListener(handler);
      return () => chrome.storage.onChanged.removeListener(handler);
    },
  };
}

/** In-memory adapter for unit tests and non-extension environments (Storybook, Node scripts). */
export function createMemoryStorageMock(initial: Record<string, unknown> = {}) {
  const data = new Map<string, unknown>(Object.entries(structuredClone(initial)));
  const watchers = new Map<string, Set<(v: unknown) => void>>();

  const adapter: StorageAdapter & { dump(): Record<string, unknown>; setRaw(key: string, value: unknown): void } = {
    async get(key) {
      return data.has(key) ? structuredClone(data.get(key)) : undefined;
    },
    async set(key, value) {
      data.set(key, structuredClone(value));
      watchers.get(key)?.forEach((cb) => cb(structuredClone(value)));
    },
    async remove(key) {
      data.delete(key);
      watchers.get(key)?.forEach((cb) => cb(undefined));
    },
    watch(key, listener) {
      if (!watchers.has(key)) watchers.set(key, new Set());
      watchers.get(key)!.add(listener);
      return () => watchers.get(key)?.delete(listener);
    },
    /** Snapshot of everything stored (handy in assertions). */
    dump: () => Object.fromEntries(data),
    /** Writes raw data bypassing validation, to simulate corrupted or legacy values. */
    setRaw: (key, value) => void data.set(key, value),
  };
  return adapter;
}

export type MemoryStorageMock = ReturnType<typeof createMemoryStorageMock>;
