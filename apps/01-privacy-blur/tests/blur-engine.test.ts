import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BLUR_ATTR, BlurEngine, PAUSED_ATTR, STYLE_ID, TEXT_ATTR } from '../src/domain/blur-engine';
import { ElementPicker } from '../src/domain/picker';
import { buildSelector, resolveSelectors } from '../src/domain/selector';

beforeEach(() => {
  document.head.innerHTML = '';
  document.documentElement.removeAttribute(PAUSED_ATTR);
  document.body.innerHTML = `
    <header><nav><a href="#">Home</a></nav></header>
    <main>
      <section id="balance"><h2>Saldo</h2><p class="v">R$ 12.345,67</p></section>
      <ul class="customers">
        <li><span>Ana</span> <span>ana@empresa.com</span></li>
        <li><span>Bruno</span> <span>bruno@empresa.com</span></li>
      </ul>
      <div data-testid="api-key">Key: sk-proj-abcdefghijklmnopqrstuvwx1234</div>
      <textarea>secret@mail.com</textarea>
      <script>var x = "hidden@mail.com";</script>
    </main>`;
});

const $ = (s: string) => document.querySelector(s)!;

describe('BlurEngine', () => {
  it('injects one stylesheet and sets the intensity variable', () => {
    new BlurEngine(document, 14);
    new BlurEngine(document, 14);
    expect(document.querySelectorAll(`#${STYLE_ID}`)).toHaveLength(1);
    expect(document.documentElement.style.getPropertyValue('--pb-blur')).toBe('14px');
  });

  it('blurs elements without changing the DOM structure (layout-safe)', () => {
    const engine = new BlurEngine(document);
    const before = document.body.innerHTML;
    expect(engine.blurElement($('#balance'))).toBe(true);
    expect($('#balance').hasAttribute(BLUR_ATTR)).toBe(true);
    expect(document.body.innerHTML.replace(` ${BLUR_ATTR}=""`, '')).toBe(before);
    expect(engine.count).toBe(1);
  });

  it('does not double-blur children or blur <body>', () => {
    const engine = new BlurEngine(document);
    engine.blurElement($('#balance'));
    expect(engine.blurElement($('#balance h2'))).toBe(false);
    expect(engine.blurElement(document.body)).toBe(false);
  });

  it('toggleElement unblurs on second click (even when clicking a child)', () => {
    const engine = new BlurEngine(document);
    expect(engine.toggleElement($('#balance'))).toBe('blurred');
    expect(engine.toggleElement($('#balance .v'))).toBe('unblurred');
    expect(engine.count).toBe(0);
    expect(engine.canUndo).toBe(false);
  });

  it('undo reverts actions one at a time, clear reverts everything', () => {
    const engine = new BlurEngine(document);
    engine.blurElement($('#balance'));
    engine.blurElement($('.customers'));
    expect(engine.undo()).toBe(true);
    expect($('.customers').hasAttribute(BLUR_ATTR)).toBe(false);
    expect($('#balance').hasAttribute(BLUR_ATTR)).toBe(true);
    engine.autoBlurText(['email']);
    engine.clear();
    expect(engine.count).toBe(0);
    expect(document.querySelectorAll(`[${TEXT_ATTR}]`)).toHaveLength(0);
    expect(engine.undo()).toBe(false);
  });

  it('pause hides blur via a root attribute, intensity can change live', () => {
    const engine = new BlurEngine(document);
    engine.setPaused(true);
    expect(document.documentElement.hasAttribute(PAUSED_ATTR)).toBe(true);
    expect(engine.paused).toBe(true);
    engine.setPaused(false);
    engine.setIntensity(4);
    expect(engine.currentIntensity).toBe(4);
    expect(document.documentElement.style.getPropertyValue('--pb-blur')).toBe('4px');
  });

  it('auto-blurs only the sensitive substrings, skipping inputs and scripts', () => {
    const engine = new BlurEngine(document);
    const added = engine.autoBlurText(['email', 'money', 'token']);
    const spans = [...document.querySelectorAll(`[${TEXT_ATTR}]`)].map((s) => [s.getAttribute(TEXT_ATTR), s.textContent]);
    expect(spans).toEqual([
      ['money', 'R$ 12.345,67'],
      ['email', 'ana@empresa.com'],
      ['email', 'bruno@empresa.com'],
      ['token', 'sk-proj-abcdefghijklmnopqrstuvwx1234'],
    ]);
    expect(added).toBe(4);
    expect($('[data-testid="api-key"]').textContent).toBe('Key: sk-proj-abcdefghijklmnopqrstuvwx1234');
    expect($('textarea').querySelector(`[${TEXT_ATTR}]`)).toBeNull();
    // running again finds nothing new (idempotent)
    expect(engine.autoBlurText(['email', 'money', 'token'])).toBe(0);
  });

  it('undo of an auto-blur restores the original text nodes', () => {
    const engine = new BlurEngine(document);
    const html = document.body.innerHTML;
    engine.autoBlurText(['email']);
    engine.undo();
    expect(document.body.innerHTML).toBe(html);
  });

  it('saves selectors and re-applies them on a fresh page load', () => {
    const engine = new BlurEngine(document);
    engine.blurElement($('#balance'));
    engine.blurElement($('.customers li:nth-of-type(2) span:nth-of-type(2)'));
    const selectors = engine.getSelectors();
    engine.clear();

    const next = new BlurEngine(document);
    expect(next.applyRule({ selectors, kinds: ['token'] })).toBe(3);
    expect($('#balance').hasAttribute(BLUR_ATTR)).toBe(true);
    expect($('.customers li:nth-of-type(2) span:nth-of-type(2)').hasAttribute(BLUR_ATTR)).toBe(true);
    expect(next.applyRule({ selectors, kinds: ['token'] })).toBe(0);
  });

  it('watch() re-applies rules to content added later (SPA)', async () => {
    vi.useFakeTimers();
    const engine = new BlurEngine(document);
    engine.watch({ selectors: [], kinds: ['email'] }, 50);
    const li = document.createElement('li');
    li.textContent = 'carla@empresa.com';
    $('.customers').appendChild(li);
    await vi.waitFor(() => {
      vi.advanceTimersByTime(60);
      expect(li.querySelector(`[${TEXT_ATTR}]`)?.textContent).toBe('carla@empresa.com');
    });
    engine.stopWatching();
    vi.useRealTimers();
  });
});

describe('selectors', () => {
  it('prefers stable hooks and resolves back to the same element', () => {
    expect(buildSelector($('#balance'))).toBe('#balance');
    expect(buildSelector($('[data-testid="api-key"]'))).toBe('div[data-testid="api-key"]');
    const deep = $('.customers li:nth-of-type(2) span');
    const sel = buildSelector(deep);
    expect(resolveSelectors(document, [sel])).toEqual([deep]);
  });

  it('ignores generated ids', () => {
    const el = document.createElement('div');
    el.id = 'css-1a2b3c4d';
    $('main').appendChild(el);
    expect(buildSelector(el)).not.toContain('css-1a2b3c4d');
    expect(resolveSelectors(document, [buildSelector(el)])).toEqual([el]);
  });

  it('skips invalid saved selectors', () => {
    expect(resolveSelectors(document, ['###', '#balance'])).toEqual([$('#balance')]);
  });
});

describe('ElementPicker', () => {
  it('captures clicks before the page and stops on Esc', () => {
    const engine = new BlurEngine(document);
    const pageClick = vi.fn();
    $('nav a').addEventListener('click', pageClick);
    const onStop = vi.fn();
    const picker = new ElementPicker(document, { onPick: (el) => engine.toggleElement(el), onStop });
    picker.start();
    expect(document.querySelectorAll('[data-pb-ui]')).toHaveLength(2);

    $('nav a').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(pageClick).not.toHaveBeenCalled();
    expect($('nav a').hasAttribute(BLUR_ATTR)).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(picker.isActive).toBe(false);
    expect(onStop).toHaveBeenCalledOnce();
    expect(document.querySelectorAll('[data-pb-ui]')).toHaveLength(0);
    $('nav a').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(pageClick).toHaveBeenCalledOnce();
  });
});
