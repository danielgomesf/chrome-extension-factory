import { findSensitiveMatches, type DetectorKind } from './detectors';
import { buildSelector, resolveSelectors } from './selector';

export const BLUR_ATTR = 'data-pb-blur';
export const TEXT_ATTR = 'data-pb-text';
export const PAUSED_ATTR = 'data-pb-paused';
export const UI_ATTR = 'data-pb-ui';
export const STYLE_ID = 'privacy-blur-style';

export const INTENSITIES = [4, 8, 14] as const;
export type Intensity = (typeof INTENSITIES)[number];

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'TEMPLATE', 'SVG', 'CANVAS', 'IFRAME']);

type HistoryEntry = { type: 'element'; elements: Element[] } | { type: 'text'; spans: HTMLElement[] };

export interface BlurRule {
  selectors: readonly string[];
  kinds: readonly DetectorKind[];
}

/**
 * Applies and reverts blurs on a document. Uses `filter: blur()` through a single injected
 * stylesheet + data attributes, so the page layout never changes and everything is reversible.
 */
export class BlurEngine {
  private history: HistoryEntry[] = [];
  private observer: MutationObserver | null = null;
  private intensity: Intensity;

  constructor(
    private readonly doc: Document,
    intensity: Intensity = 8,
  ) {
    this.intensity = intensity;
    this.installStyles();
    this.setIntensity(intensity);
  }

  private installStyles() {
    if (this.doc.getElementById(STYLE_ID)) return;
    const style = this.doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
[${BLUR_ATTR}],[${TEXT_ATTR}]{filter:blur(var(--pb-blur,8px))!important;transition:filter .12s ease}
[${TEXT_ATTR}]{display:inline!important}
html[${PAUSED_ATTR}] [${BLUR_ATTR}],html[${PAUSED_ATTR}] [${TEXT_ATTR}]{filter:none!important}
@media print{[${BLUR_ATTR}],[${TEXT_ATTR}]{filter:blur(var(--pb-blur,8px))!important}}`;
    (this.doc.head ?? this.doc.documentElement).appendChild(style);
  }

  get count(): number {
    return this.doc.querySelectorAll(`[${BLUR_ATTR}],[${TEXT_ATTR}]`).length;
  }

  get paused(): boolean {
    return this.doc.documentElement.hasAttribute(PAUSED_ATTR);
  }

  get currentIntensity(): Intensity {
    return this.intensity;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  setIntensity(px: Intensity) {
    this.intensity = px;
    this.doc.documentElement.style.setProperty('--pb-blur', `${px}px`);
  }

  setPaused(paused: boolean) {
    this.doc.documentElement.toggleAttribute(PAUSED_ATTR, paused);
  }

  isBlurred(el: Element): boolean {
    return el.hasAttribute(BLUR_ATTR) || el.closest(`[${BLUR_ATTR}]`) !== null;
  }

  /** Blurs an element (click-to-blur). Returns false if it (or an ancestor) is already blurred. */
  blurElement(el: Element): boolean {
    if (this.isBlurred(el) || el.hasAttribute(UI_ATTR) || el === this.doc.body || el === this.doc.documentElement) return false;
    el.setAttribute(BLUR_ATTR, '');
    this.history.push({ type: 'element', elements: [el] });
    return true;
  }

  /** Removes the blur from an element (or its blurred ancestor). */
  unblurElement(el: Element): boolean {
    const target = el.hasAttribute(BLUR_ATTR) ? el : el.closest(`[${BLUR_ATTR}]`);
    if (!target) return false;
    target.removeAttribute(BLUR_ATTR);
    for (const entry of this.history) if (entry.type === 'element') entry.elements = entry.elements.filter((e) => e !== target);
    this.history = this.history.filter((e) => e.type !== 'element' || e.elements.length > 0);
    return true;
  }

  /** Click handler semantics: blur if clear, unblur if already blurred. */
  toggleElement(el: Element): 'blurred' | 'unblurred' | 'ignored' {
    if (this.isBlurred(el)) return this.unblurElement(el) ? 'unblurred' : 'ignored';
    return this.blurElement(el) ? 'blurred' : 'ignored';
  }

  /** Wraps every sensitive substring under `root` in a blurred span. Returns how many were added. */
  autoBlurText(kinds: readonly DetectorKind[], root: Node = this.doc.body): number {
    if (!root || kinds.length === 0) return 0;
    const walker = this.doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => {
        const parent = node.parentElement;
        if (!parent || !node.nodeValue?.trim()) return NodeFilter.FILTER_REJECT;
        if (parent.closest(`[${TEXT_ATTR}],[${BLUR_ATTR}],[${UI_ATTR}],[contenteditable="true"]`)) return NodeFilter.FILTER_REJECT;
        for (let el: Element | null = parent; el; el = el.parentElement) if (SKIP_TAGS.has(el.tagName.toUpperCase())) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes: Text[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode as Text);

    const spans: HTMLElement[] = [];
    for (const node of nodes) {
      const text = node.nodeValue ?? '';
      const matches = findSensitiveMatches(text, kinds);
      if (!matches.length) continue;
      const frag = this.doc.createDocumentFragment();
      let cursor = 0;
      for (const m of matches) {
        if (m.start > cursor) frag.appendChild(this.doc.createTextNode(text.slice(cursor, m.start)));
        const span = this.doc.createElement('span');
        span.setAttribute(TEXT_ATTR, m.kind);
        span.textContent = text.slice(m.start, m.end);
        frag.appendChild(span);
        spans.push(span);
        cursor = m.end;
      }
      if (cursor < text.length) frag.appendChild(this.doc.createTextNode(text.slice(cursor)));
      node.parentNode?.replaceChild(frag, node);
    }
    if (spans.length) this.history.push({ type: 'text', spans });
    return spans.length;
  }

  private revert(entry: HistoryEntry) {
    if (entry.type === 'element') {
      entry.elements.forEach((el) => el.removeAttribute(BLUR_ATTR));
      return;
    }
    const parents = new Set<Node>();
    for (const span of entry.spans) {
      const parent = span.parentNode;
      if (!parent) continue;
      parent.replaceChild(this.doc.createTextNode(span.textContent ?? ''), span);
      parents.add(parent);
    }
    parents.forEach((p) => p.normalize());
  }

  /** Reverts the last action (one click, or one auto-blur batch). */
  undo(): boolean {
    const entry = this.history.pop();
    if (!entry) return false;
    this.revert(entry);
    return true;
  }

  /** Removes every blur (including ones from a previous engine instance on the same page). */
  clear() {
    this.stopWatching();
    while (this.history.length) this.revert(this.history.pop()!);
    this.doc.querySelectorAll(`[${BLUR_ATTR}]`).forEach((el) => el.removeAttribute(BLUR_ATTR));
    const leftovers = [...this.doc.querySelectorAll<HTMLElement>(`[${TEXT_ATTR}]`)];
    if (leftovers.length) this.revert({ type: 'text', spans: leftovers });
    this.setPaused(false);
  }

  /** Selectors of manually blurred elements (saved as a per-domain rule). */
  getSelectors(): string[] {
    return [...new Set([...this.doc.querySelectorAll(`[${BLUR_ATTR}]`)].map((el) => buildSelector(el)))];
  }

  /** Applies a saved rule. Returns the number of new blurs. */
  applyRule(rule: BlurRule): number {
    let added = 0;
    const elements = resolveSelectors(this.doc, rule.selectors).filter((el) => !this.isBlurred(el) && !el.hasAttribute(UI_ATTR));
    if (elements.length) {
      elements.forEach((el) => el.setAttribute(BLUR_ATTR, ''));
      this.history.push({ type: 'element', elements });
      added += elements.length;
    }
    added += this.autoBlurText(rule.kinds);
    return added;
  }

  /** Re-applies a rule while the page changes (SPAs, infinite lists). Debounced. */
  watch(rule: BlurRule, debounceMs = 300) {
    this.stopWatching();
    const View = this.doc.defaultView;
    if (!View?.MutationObserver) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    this.observer = new View.MutationObserver((records) => {
      if (records.every((r) => [...r.addedNodes].every((n) => n instanceof View.HTMLElement && n.hasAttribute(TEXT_ATTR)))) return;
      clearTimeout(timer);
      timer = setTimeout(() => this.applyRule(rule), debounceMs);
    });
    this.observer.observe(this.doc.body, { childList: true, subtree: true, characterData: true });
  }

  stopWatching() {
    this.observer?.disconnect();
    this.observer = null;
  }
}
