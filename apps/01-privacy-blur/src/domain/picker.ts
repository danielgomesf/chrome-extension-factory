import { UI_ATTR } from './blur-engine';

/**
 * "Click to blur" inspection mode: highlights the hovered element and captures clicks
 * before the page sees them. Esc (or `stop()`) exits.
 */
export class ElementPicker {
  private overlay: HTMLDivElement | null = null;
  private hint: HTMLDivElement | null = null;
  private active = false;

  constructor(
    private readonly doc: Document,
    private readonly handlers: { onPick: (el: Element) => void; onStop?: () => void; hintText?: string },
  ) {}

  get isActive() {
    return this.active;
  }

  start() {
    if (this.active) return;
    this.active = true;
    const overlay = this.doc.createElement('div');
    overlay.setAttribute(UI_ATTR, 'overlay');
    Object.assign(overlay.style, {
      position: 'fixed',
      pointerEvents: 'none',
      zIndex: '2147483647',
      border: '2px solid #7c3aed',
      background: 'rgba(124,58,237,.12)',
      borderRadius: '4px',
      transition: 'all .05s ease-out',
      display: 'none',
    });
    const hint = this.doc.createElement('div');
    hint.setAttribute(UI_ATTR, 'hint');
    hint.textContent = this.handlers.hintText ?? 'Click to blur · Esc to finish';
    Object.assign(hint.style, {
      position: 'fixed',
      top: '12px',
      left: '50%',
      transform: 'translateX(-50%)',
      zIndex: '2147483647',
      pointerEvents: 'none',
      padding: '6px 12px',
      borderRadius: '999px',
      background: '#18181b',
      color: '#fff',
      font: '600 12px/1.4 system-ui, sans-serif',
      boxShadow: '0 4px 16px rgba(0,0,0,.25)',
    });
    this.doc.documentElement.append(overlay, hint);
    this.overlay = overlay;
    this.hint = hint;
    this.doc.documentElement.style.cursor = 'crosshair';
    this.doc.addEventListener('mousemove', this.onMove, true);
    this.doc.addEventListener('click', this.onClick, true);
    this.doc.addEventListener('mousedown', this.swallow, true);
    this.doc.addEventListener('mouseup', this.swallow, true);
    this.doc.addEventListener('keydown', this.onKey, true);
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.overlay?.remove();
    this.hint?.remove();
    this.overlay = this.hint = null;
    this.doc.documentElement.style.cursor = '';
    this.doc.removeEventListener('mousemove', this.onMove, true);
    this.doc.removeEventListener('click', this.onClick, true);
    this.doc.removeEventListener('mousedown', this.swallow, true);
    this.doc.removeEventListener('mouseup', this.swallow, true);
    this.doc.removeEventListener('keydown', this.onKey, true);
    this.handlers.onStop?.();
  }

  private target(e: Event): Element | null {
    const el = e.target instanceof Element ? e.target : null;
    return el && !el.hasAttribute(UI_ATTR) ? el : null;
  }

  private onMove = (e: MouseEvent) => {
    const el = this.target(e);
    if (!el || !this.overlay) return;
    const r = el.getBoundingClientRect();
    Object.assign(this.overlay.style, { display: 'block', top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
  };

  private swallow = (e: Event) => {
    e.preventDefault();
    e.stopPropagation();
  };

  private onClick = (e: MouseEvent) => {
    this.swallow(e);
    e.stopImmediatePropagation();
    const el = this.target(e);
    if (el) this.handlers.onPick(el);
  };

  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      this.swallow(e);
      this.stop();
    }
  };
}
