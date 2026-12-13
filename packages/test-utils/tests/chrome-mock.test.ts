import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFetchMock, installChromeMock, uninstallChromeMock } from '../src';

afterEach(() => uninstallChromeMock());

describe('chrome mock', () => {
  it('storage get/set/remove behaves like chrome.storage', async () => {
    const chromeMock = installChromeMock();
    const spy = vi.fn();
    chromeMock.storage.onChanged.addListener(spy);

    await chromeMock.storage.local.set({ a: 1, b: { nested: true } });
    expect(await chromeMock.storage.local.get('a')).toEqual({ a: 1 });
    expect(await chromeMock.storage.local.get({ missing: 'fallback' })).toEqual({ missing: 'fallback' });
    expect(await chromeMock.storage.sync.get(null)).toEqual({});
    expect(spy).toHaveBeenCalledWith(
      { a: { newValue: 1, oldValue: undefined }, b: { newValue: { nested: true }, oldValue: undefined } },
      'local',
    );

    await chromeMock.storage.local.remove('a');
    expect(await chromeMock.storage.local.get(['a', 'b'])).toEqual({ b: { nested: true } });
  });

  it('stored values are copies, not references', async () => {
    const chromeMock = installChromeMock();
    const value = { list: [1] };
    await chromeMock.storage.local.set({ value });
    value.list.push(2);
    expect(await chromeMock.storage.local.get('value')).toEqual({ value: { list: [1] } });
  });

  it('runtime.sendMessage reaches onMessage listeners, including async responses', async () => {
    const chromeMock = installChromeMock();
    chromeMock.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      setTimeout(() => sendResponse({ echo: msg }), 0);
      return true;
    });
    await expect(chromeMock.runtime.sendMessage('hi')).resolves.toEqual({ echo: 'hi' });
  });

  it('tabs.sendMessage fails without a content script, like Chrome', async () => {
    const chromeMock = installChromeMock();
    const [tab] = await chromeMock.tabs.query({ active: true });
    await expect(chromeMock.tabs.sendMessage(tab!.id, 'x')).rejects.toThrow(/Receiving end does not exist/);
    chromeMock.__helpers.registerTabListener(tab!.id, (_m, _s, respond) => respond('pong'));
    await expect(chromeMock.tabs.sendMessage(tab!.id, 'ping')).resolves.toBe('pong');
  });

  it('permissions.request follows the fake user answer', async () => {
    const chromeMock = installChromeMock({ permissions: ['activeTab'] });
    chromeMock.__helpers.setGrantOnRequest(false);
    expect(await chromeMock.permissions.request({ origins: ['https://a.com/*'] })).toBe(false);
    chromeMock.__helpers.setGrantOnRequest(true);
    expect(await chromeMock.permissions.request({ origins: ['https://a.com/*'] })).toBe(true);
    expect(await chromeMock.permissions.contains({ permissions: ['activeTab'], origins: ['https://a.com/*'] })).toBe(true);
  });
});

describe('fetch mock', () => {
  it('records form bodies and simulates network errors', async () => {
    const fetchMock = createFetchMock({ 'https://api.test/ok': { json: { ok: true } }, 'https://api.test/down': { networkError: true } });
    const res = await fetchMock('https://api.test/ok', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ license_key: 'abc' }),
    });
    expect(await res.json()).toEqual({ ok: true });
    expect(fetchMock.calls[0]!.form).toEqual({ license_key: 'abc' });
    await expect(fetchMock('https://api.test/down')).rejects.toThrow('Failed to fetch');
  });
});
