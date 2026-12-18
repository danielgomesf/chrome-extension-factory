/**
 * Injected on demand with chrome.scripting.executeScript (never declared in the manifest),
 * so the extension only touches a page after the user asks (activeTab) or after a Pro user
 * granted that specific domain.
 */
import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { BlurEngine } from '../src/domain/blur-engine';
import { ElementPicker } from '../src/domain/picker';
import { bus, type BlurStatus } from '../src/messages';

declare global {
  interface Window {
    __privacyBlur?: true;
  }
}

export default defineUnlistedScript(() => {
  if (window.__privacyBlur) return; // already injected in this page
  window.__privacyBlur = true;

  const engine = new BlurEngine(document);
  let hintText = 'Click to blur · Esc to finish';
  const picker = new ElementPicker(document, {
    onPick: (el) => engine.toggleElement(el),
    get hintText() {
      return hintText;
    },
  });

  const status = (): BlurStatus => ({
    count: engine.count,
    paused: engine.paused,
    picking: picker.isActive,
    canUndo: engine.canUndo,
    intensity: engine.currentIntensity,
  });

  bus.onMessage('blur:status', status);
  bus.onMessage('blur:startPicker', ({ intensity, hint }) => {
    engine.setIntensity(intensity);
    engine.setPaused(false);
    hintText = hint;
    picker.start();
    return status();
  });
  bus.onMessage('blur:stopPicker', () => {
    picker.stop();
    return status();
  });
  bus.onMessage('blur:undo', () => {
    engine.undo();
    return status();
  });
  bus.onMessage('blur:clear', () => {
    picker.stop();
    engine.clear();
    return status();
  });
  bus.onMessage('blur:setPaused', ({ paused }) => {
    engine.setPaused(paused);
    return status();
  });
  bus.onMessage('blur:togglePaused', () => {
    engine.setPaused(!engine.paused);
    return status();
  });
  bus.onMessage('blur:setIntensity', ({ intensity }) => {
    engine.setIntensity(intensity);
    return status();
  });
  bus.onMessage('blur:autoRegex', ({ kinds, intensity }) => {
    engine.setIntensity(intensity);
    const added = engine.autoBlurText(kinds);
    return { ...status(), added };
  });
  bus.onMessage('blur:getSelectors', () => engine.getSelectors());
  bus.onMessage('blur:applyRule', ({ selectors, kinds, intensity, watch }) => {
    engine.setIntensity(intensity);
    const added = engine.applyRule({ selectors, kinds });
    if (watch) engine.watch({ selectors, kinds });
    return { ...status(), added };
  });
});
