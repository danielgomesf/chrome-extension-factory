import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installChromeMock, uninstallChromeMock, type ChromeMock } from '@factory/test-utils';
import { createMessenger, MessagingError } from '../src';

type Protocol = {
  'math:add': { req: { a: number; b: number }; res: number };
  'blur:clear': { req: void; res: { cleared: number } };
  'fail': { req: void; res: void };
};

let chromeMock: ChromeMock;
beforeEach(() => {
  chromeMock = installChromeMock();
});
afterEach(() => uninstallChromeMock());

describe('core-messaging', () => {
  it('round-trips typed requests through chrome.runtime', async () => {
    const bus = createMessenger<Protocol>('app');
    bus.onMessage('math:add', ({ a, b }) => a + b);
    bus.onMessage('blur:clear', async () => ({ cleared: 3 }));
    expect(await bus.send('math:add', { a: 2, b: 3 })).toBe(5);
    expect(await bus.send('blur:clear')).toEqual({ cleared: 3 });
  });

  it('propagates handler errors as MessagingError', async () => {
    const bus = createMessenger<Protocol>('app');
    bus.onMessage('fail', () => {
      throw new Error('nope');
    });
    await expect(bus.send('fail')).rejects.toMatchObject({ name: 'MessagingError', message: 'nope', type: 'fail' });
  });

  it('rejects when nobody handles the message', async () => {
    const bus = createMessenger<Protocol>('app');
    await expect(bus.send('blur:clear')).rejects.toBeInstanceOf(MessagingError);
  });

  it('ignores messages from another namespace', async () => {
    const appA = createMessenger<Protocol>('app-a');
    const appB = createMessenger<Protocol>('app-b');
    appA.onMessage('math:add', () => 1);
    await expect(appB.send('math:add', { a: 1, b: 1 })).rejects.toThrow(/No handler/);
  });

  it('sendToTab reaches content-script handlers in that tab', async () => {
    const bus = createMessenger<Protocol>('app');
    const [tab] = await chromeMock.tabs.query({ active: true });
    // Simulate the content script context by wiring its listener into the tab.
    const contentBus = createMessenger<Protocol>('app', {
      runtime: {
        sendMessage: chromeMock.runtime.sendMessage,
        onMessage: { addListener: (l: never) => chromeMock.__helpers.registerTabListener(tab!.id, l), removeListener: () => {} },
      } as never,
    });
    contentBus.onMessage('blur:clear', () => ({ cleared: 7 }));
    expect(await bus.sendToTab(tab!.id, 'blur:clear')).toEqual({ cleared: 7 });
  });

  it('prevents duplicate handlers and supports unsubscribe', async () => {
    const bus = createMessenger<Protocol>('app');
    const off = bus.onMessage('math:add', ({ a, b }) => a * b);
    expect(() => bus.onMessage('math:add', () => 0)).toThrow(/already registered/);
    off();
    expect(chromeMock.runtime.onMessage.hasListeners()).toBe(false);
    bus.onMessage('math:add', ({ a, b }) => a - b);
    expect(await bus.send('math:add', { a: 5, b: 2 })).toBe(3);
  });
});
