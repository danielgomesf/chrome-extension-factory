import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installChromeMock, uninstallChromeMock } from '@factory/test-utils';
import { BLUR_ATTR, TEXT_ATTR } from '../src/domain/blur-engine';
import { bus } from '../src/messages';

// End-to-end through the real message bus: popup → chrome.runtime → injected engine.
beforeEach(async () => {
  installChromeMock();
  delete window.__privacyBlur;
  document.body.innerHTML = `<p id="a">Saldo R$ 1.000,00</p><p id="b">ana@x.com</p>`;
  const script = (await import('../entrypoints/blur-engine')).default as { main: () => void };
  script.main();
  script.main(); // second injection must be a no-op
});
afterEach(() => uninstallChromeMock());

describe('injected blur engine', () => {
  it('answers status and applies the full flow', async () => {
    expect(await bus.send('blur:status')).toMatchObject({ count: 0, paused: false, picking: false, intensity: 8 });

    const picking = await bus.send('blur:startPicker', { intensity: 14, hint: 'Clique' });
    expect(picking).toMatchObject({ picking: true, intensity: 14 });
    document.getElementById('a')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(document.getElementById('a')!.hasAttribute(BLUR_ATTR)).toBe(true);
    expect(await bus.send('blur:stopPicker')).toMatchObject({ picking: false, count: 1 });

    const auto = await bus.send('blur:autoRegex', { kinds: ['email'], intensity: 8 });
    expect(auto).toMatchObject({ added: 1, count: 2 });
    expect(document.querySelector(`#b [${TEXT_ATTR}]`)?.textContent).toBe('ana@x.com');

    expect(await bus.send('blur:togglePaused')).toMatchObject({ paused: true });
    expect(await bus.send('blur:undo')).toMatchObject({ count: 1 });
    expect(await bus.send('blur:getSelectors')).toEqual(['#a']);
    expect(await bus.send('blur:clear')).toMatchObject({ count: 0, paused: false, canUndo: false });

    const applied = await bus.send('blur:applyRule', { selectors: ['#a'], kinds: ['money'], intensity: 4, watch: false });
    expect(applied).toMatchObject({ added: 1, count: 1, intensity: 4 });
  });
});
