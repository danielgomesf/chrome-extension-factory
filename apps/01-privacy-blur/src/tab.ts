import { bus, type Protocol } from './messages';

export class UnsupportedPageError extends Error {
  constructor() {
    super('This page cannot be blurred (browser or store page)');
    this.name = 'UnsupportedPageError';
  }
}

/** URLs where Chrome forbids script injection. */
export function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return false; // unknown (no tabs permission): try and let executeScript decide
  return /^(chrome|chrome-extension|edge|about|devtools|view-source):/i.test(url) || /^https:\/\/chromewebstore\.google\.com|^https:\/\/chrome\.google\.com\/webstore/i.test(url);
}

export async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/** Injects the blur engine into the tab (idempotent: the script guards against double init). */
export async function ensureEngine(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ['/blur-engine.js'] });
  } catch {
    throw new UnsupportedPageError();
  }
}

/** Injects (if needed) and sends a typed message to the engine running in `tabId`. */
export async function callEngine<K extends keyof Protocol & string>(
  tabId: number,
  type: K,
  ...payload: Protocol[K]['req'] extends void ? [] : [Protocol[K]['req']]
): Promise<Protocol[K]['res']> {
  await ensureEngine(tabId);
  const send = bus.sendToTab as (id: number, t: K, p?: unknown) => Promise<Protocol[K]['res']>;
  return send(tabId, type, payload[0]);
}
