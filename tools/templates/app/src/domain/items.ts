import { limits } from '../config';

/** Pure domain logic (no chrome.*, no React): this is where unit tests live. */
export function addItem(items: readonly string[], item: string, isPro: boolean): { ok: true; items: string[] } | { ok: false; reason: 'limit' | 'empty' } {
  const value = item.trim();
  if (!value) return { ok: false, reason: 'empty' };
  if (!limits.canAdd(isPro, 'items', items.length)) return { ok: false, reason: 'limit' };
  return { ok: true, items: [...items, value] };
}
