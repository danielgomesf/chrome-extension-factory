/* eslint-disable @typescript-eslint/no-explicit-any */

/** Minimal re-implementation of `chrome.events.Event` for tests. */
export interface MockEvent<T extends (...args: any[]) => any> {
  addListener(cb: T): void;
  removeListener(cb: T): void;
  hasListener(cb: T): boolean;
  hasListeners(): boolean;
  /** Test helper: synchronously invoke every listener and return their results. */
  dispatch(...args: Parameters<T>): ReturnType<T>[];
  /** Test helper: drop every listener. */
  clear(): void;
  readonly listeners: ReadonlySet<T>;
}

export function createMockEvent<T extends (...args: any[]) => any>(): MockEvent<T> {
  const listeners = new Set<T>();
  return {
    addListener: (cb) => void listeners.add(cb),
    removeListener: (cb) => void listeners.delete(cb),
    hasListener: (cb) => listeners.has(cb),
    hasListeners: () => listeners.size > 0,
    dispatch: (...args) => [...listeners].map((cb) => cb(...args)),
    clear: () => listeners.clear(),
    listeners,
  };
}
