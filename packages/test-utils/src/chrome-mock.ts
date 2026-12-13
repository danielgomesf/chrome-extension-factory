/* eslint-disable @typescript-eslint/no-explicit-any */
import { createMockEvent, type MockEvent } from './events';

type AreaName = 'local' | 'sync' | 'session' | 'managed';
type StorageChange = { oldValue?: unknown; newValue?: unknown };
type StorageChangedListener = (changes: Record<string, StorageChange>, areaName: AreaName) => void;
type AreaChangedListener = (changes: Record<string, StorageChange>) => void;

export interface MockStorageArea {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string | string[]): Promise<void>;
  clear(): Promise<void>;
  getBytesInUse(keys?: string | string[] | null): Promise<number>;
  onChanged: MockEvent<AreaChangedListener>;
  /** Test helper: raw snapshot of the stored data. */
  dump(): Record<string, unknown>;
}

type MessageSender = { id?: string; tab?: { id?: number; url?: string }; url?: string; frameId?: number };
type MessageListener = (
  message: any,
  sender: MessageSender,
  sendResponse: (response?: any) => void,
) => boolean | void | Promise<unknown>;

export interface MockTab {
  id: number;
  url?: string;
  title?: string;
  active: boolean;
  windowId: number;
  index: number;
}

export interface ChromeMockOptions {
  extensionId?: string;
  uiLanguage?: string;
  /** Permissions granted at install time (manifest `permissions`). */
  permissions?: string[];
  /** Host permissions granted at install time. */
  origins?: string[];
  /** Answer given by the fake user when `chrome.permissions.request` is called. Default: true. */
  grantOnRequest?: boolean;
  /** Messages for `chrome.i18n.getMessage`, in Chrome `_locales` format. */
  messages?: Record<string, { message: string }>;
  tabs?: Partial<MockTab>[];
}

const clone = <T>(v: T): T => (v === undefined ? v : structuredClone(v));

function createStorageArea(areaName: AreaName, globalOnChanged: MockEvent<StorageChangedListener>): MockStorageArea {
  const data = new Map<string, unknown>();
  const onChanged = createMockEvent<AreaChangedListener>();

  const emit = (changes: Record<string, StorageChange>) => {
    if (Object.keys(changes).length === 0) return;
    onChanged.dispatch(changes);
    globalOnChanged.dispatch(changes, areaName);
  };

  const toKeys = (keys: string | string[]) => (Array.isArray(keys) ? keys : [keys]);

  return {
    async get(keys) {
      if (keys === undefined || keys === null) return Object.fromEntries([...data].map(([k, v]) => [k, clone(v)]));
      if (typeof keys === 'string' || Array.isArray(keys)) {
        const out: Record<string, unknown> = {};
        for (const k of toKeys(keys)) if (data.has(k)) out[k] = clone(data.get(k));
        return out;
      }
      const out: Record<string, unknown> = {};
      for (const [k, fallback] of Object.entries(keys)) out[k] = data.has(k) ? clone(data.get(k)) : fallback;
      return out;
    },
    async set(items) {
      const changes: Record<string, StorageChange> = {};
      for (const [k, v] of Object.entries(items)) {
        const oldValue = data.get(k);
        data.set(k, clone(v));
        changes[k] = { oldValue: clone(oldValue), newValue: clone(v) };
      }
      emit(changes);
    },
    async remove(keys) {
      const changes: Record<string, StorageChange> = {};
      for (const k of toKeys(keys)) {
        if (!data.has(k)) continue;
        changes[k] = { oldValue: clone(data.get(k)) };
        data.delete(k);
      }
      emit(changes);
    },
    async clear() {
      const changes: Record<string, StorageChange> = {};
      for (const [k, v] of data) changes[k] = { oldValue: v };
      data.clear();
      emit(changes);
    },
    async getBytesInUse(keys) {
      const entries = keys == null ? [...data] : toKeys(keys).filter((k) => data.has(k)).map((k) => [k, data.get(k)] as const);
      return entries.reduce((sum, [k, v]) => sum + k.length + JSON.stringify(v).length, 0);
    },
    onChanged,
    dump: () => Object.fromEntries(data),
  };
}

export function createChromeMock(options: ChromeMockOptions = {}) {
  const extensionId = options.extensionId ?? 'factorytestextensionid';
  const storageOnChanged = createMockEvent<StorageChangedListener>();
  const onMessage = createMockEvent<MessageListener>();
  const onInstalled = createMockEvent<(details: { reason: string; previousVersion?: string }) => void>();
  const onStartup = createMockEvent<() => void>();
  const onAdded = createMockEvent<(p: { permissions?: string[]; origins?: string[] }) => void>();
  const onRemoved = createMockEvent<(p: { permissions?: string[]; origins?: string[] }) => void>();
  const tabsOnUpdated = createMockEvent<(tabId: number, changeInfo: Record<string, unknown>, tab: MockTab) => void>();
  const tabsOnActivated = createMockEvent<(info: { tabId: number; windowId: number }) => void>();
  /** Listeners registered by content scripts, keyed by tab id (see `registerTabListener`). */
  const tabListeners = new Map<number, Set<MessageListener>>();

  const granted = {
    permissions: new Set(options.permissions ?? ['storage']),
    origins: new Set(options.origins ?? []),
  };
  let grantOnRequest = options.grantOnRequest ?? true;

  let nextTabId = 1;
  const tabs: MockTab[] = (options.tabs ?? [{ url: 'https://example.com/', title: 'Example', active: true }]).map(
    (t, index) => ({ id: t.id ?? nextTabId++, url: t.url, title: t.title, active: t.active ?? false, windowId: t.windowId ?? 1, index }),
  );
  nextTabId = Math.max(nextTabId, ...tabs.map((t) => t.id + 1));

  /** Delivers a message to a set of listeners the way Chrome does: first `sendResponse` wins. */
  function deliver(listeners: Iterable<MessageListener>, message: unknown, sender: MessageSender): Promise<unknown> {
    return new Promise((resolve) => {
      let settled = false;
      let pendingAsync = false;
      const sendResponse = (response?: unknown) => {
        if (settled) return;
        settled = true;
        resolve(clone(response));
      };
      for (const listener of listeners) {
        const result = listener(clone(message), sender, sendResponse);
        if (result === true) pendingAsync = true;
        else if (result instanceof Promise) {
          pendingAsync = true;
          result.then(sendResponse, () => sendResponse(undefined));
        }
      }
      if (!pendingAsync && !settled) {
        settled = true;
        resolve(undefined);
      }
    });
  }

  const matches = (filter: Record<string, unknown>, tab: MockTab) =>
    Object.entries(filter).every(([k, v]) => {
      if (k === 'currentWindow' || k === 'lastFocusedWindow') return true;
      if (k === 'url') return typeof v === 'string' ? tab.url === v : Array.isArray(v) && v.includes(tab.url);
      return (tab as unknown as Record<string, unknown>)[k] === v;
    });

  const permissions = {
    async contains(p: { permissions?: string[]; origins?: string[] }) {
      return (p.permissions ?? []).every((x) => granted.permissions.has(x)) && (p.origins ?? []).every((x) => granted.origins.has(x));
    },
    async request(p: { permissions?: string[]; origins?: string[] }) {
      if (!grantOnRequest) return false;
      p.permissions?.forEach((x) => granted.permissions.add(x));
      p.origins?.forEach((x) => granted.origins.add(x));
      onAdded.dispatch(p);
      return true;
    },
    async remove(p: { permissions?: string[]; origins?: string[] }) {
      p.permissions?.forEach((x) => granted.permissions.delete(x));
      p.origins?.forEach((x) => granted.origins.delete(x));
      onRemoved.dispatch(p);
      return true;
    },
    async getAll() {
      return { permissions: [...granted.permissions], origins: [...granted.origins] };
    },
    onAdded,
    onRemoved,
  };

  const mock = {
    runtime: {
      id: extensionId,
      lastError: undefined as { message: string } | undefined,
      getURL: (path: string) => `chrome-extension://${extensionId}/${path.replace(/^\//, '')}`,
      getManifest: () => ({ manifest_version: 3, name: 'Test Extension', version: '0.0.0' }),
      sendMessage: (message: unknown) => deliver(onMessage.listeners, message, { id: extensionId }),
      openOptionsPage: async () => undefined,
      onMessage,
      onInstalled,
      onStartup,
    },
    storage: {
      local: createStorageArea('local', storageOnChanged),
      sync: createStorageArea('sync', storageOnChanged),
      session: createStorageArea('session', storageOnChanged),
      onChanged: storageOnChanged,
    },
    tabs: {
      async query(filter: Record<string, unknown> = {}) {
        return tabs.filter((t) => matches(filter, t)).map((t) => ({ ...t }));
      },
      async get(tabId: number) {
        const tab = tabs.find((t) => t.id === tabId);
        if (!tab) throw new Error(`No tab with id: ${tabId}.`);
        return { ...tab };
      },
      async create(props: { url?: string; active?: boolean }) {
        const tab: MockTab = { id: nextTabId++, url: props.url, active: props.active ?? true, windowId: 1, index: tabs.length };
        if (tab.active) tabs.forEach((t) => (t.active = false));
        tabs.push(tab);
        return { ...tab };
      },
      async update(tabId: number, props: Partial<MockTab>) {
        const tab = tabs.find((t) => t.id === tabId);
        if (!tab) throw new Error(`No tab with id: ${tabId}.`);
        Object.assign(tab, props);
        tabsOnUpdated.dispatch(tabId, props, { ...tab });
        return { ...tab };
      },
      async remove(tabId: number | number[]) {
        for (const id of Array.isArray(tabId) ? tabId : [tabId]) {
          const i = tabs.findIndex((t) => t.id === id);
          if (i >= 0) tabs.splice(i, 1);
        }
      },
      async sendMessage(tabId: number, message: unknown) {
        const listeners = tabListeners.get(tabId);
        if (!listeners?.size) throw new Error('Could not establish connection. Receiving end does not exist.');
        const tab = tabs.find((t) => t.id === tabId);
        return deliver(listeners, message, { id: extensionId, tab: tab ? { id: tab.id, url: tab.url } : undefined });
      },
      onUpdated: tabsOnUpdated,
      onActivated: tabsOnActivated,
    },
    permissions,
    i18n: {
      getUILanguage: () => options.uiLanguage ?? 'en-US',
      getMessage: (key: string, substitutions?: string | string[]) => {
        const entry = options.messages?.[key];
        if (!entry) return '';
        const subs = substitutions === undefined ? [] : Array.isArray(substitutions) ? substitutions : [substitutions];
        return entry.message.replace(/\$(\d)/g, (_, n: string) => subs[Number(n) - 1] ?? '');
      },
    },
    scripting: {
      executeScript: async (_injection: unknown) => [] as unknown[],
      insertCSS: async (_injection: unknown) => undefined,
      removeCSS: async (_injection: unknown) => undefined,
    },
    action: {
      setBadgeText: async (_details: unknown) => undefined,
      setBadgeBackgroundColor: async (_details: unknown) => undefined,
      onClicked: createMockEvent<(tab: MockTab) => void>(),
    },
    sidePanel: {
      open: async (_options: unknown) => undefined,
      setOptions: async (_options: unknown) => undefined,
      setPanelBehavior: async (_behavior: unknown) => undefined,
    },
    commands: { onCommand: createMockEvent<(command: string, tab?: MockTab) => void>() },
  };

  const helpers = {
    /** Simulates a content script calling `chrome.runtime.onMessage.addListener` inside a given tab. */
    registerTabListener(tabId: number, listener: MessageListener) {
      if (!tabListeners.has(tabId)) tabListeners.set(tabId, new Set());
      tabListeners.get(tabId)!.add(listener);
      return () => tabListeners.get(tabId)?.delete(listener);
    },
    /** Controls what the fake user answers to `chrome.permissions.request`. */
    setGrantOnRequest(value: boolean) {
      grantOnRequest = value;
    },
    tabs,
  };

  return Object.assign(mock, { __helpers: helpers });
}

export type ChromeMock = ReturnType<typeof createChromeMock>;

/**
 * Installs a fresh chrome mock on `globalThis.chrome` and returns it.
 * Call it in `beforeEach` so every test starts from a clean state.
 */
export function installChromeMock(options?: ChromeMockOptions): ChromeMock {
  const mock = createChromeMock(options);
  (globalThis as { chrome?: unknown }).chrome = mock;
  return mock;
}

export function uninstallChromeMock(): void {
  delete (globalThis as { chrome?: unknown }).chrome;
}
