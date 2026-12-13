/**
 * Builds a short, relative CSS selector for an element so a blur can be re-applied
 * on the next visit (Pro "rules per domain"). Prefers stable hooks (id, data-testid,
 * aria-label, name) and falls back to an nth-of-type path. Generated ids/classes that
 * look random (hashes, digits) are ignored so selectors survive re-renders.
 */

const MAX_DEPTH = 6;
const STABLE_ATTRS = ['data-testid', 'data-test', 'data-qa', 'aria-label', 'name', 'role'];

const looksGenerated = (value: string) => /\d{3,}|[a-f0-9]{6,}|^[a-z]{1,3}-[A-Za-z0-9]{5,}$|__|--/i.test(value) || value.length > 40;

export const cssEscape = (value: string) =>
  typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(value) : value.replace(/([^\w-])/g, '\\$1');

function isUnique(doc: Document | ShadowRoot, selector: string, el: Element): boolean {
  try {
    const found = doc.querySelectorAll(selector);
    return found.length === 1 && found[0] === el;
  } catch {
    return false;
  }
}

function stepFor(el: Element): string {
  const tag = el.tagName.toLowerCase();
  if (el.id && !looksGenerated(el.id)) return `#${cssEscape(el.id)}`;
  for (const attr of STABLE_ATTRS) {
    const v = el.getAttribute(attr);
    if (v && !looksGenerated(v) && v.length <= 60) return `${tag}[${attr}="${v.replace(/"/g, '\\"')}"]`;
  }
  const parent = el.parentElement;
  if (!parent) return tag;
  const sameTag = [...parent.children].filter((c) => c.tagName === el.tagName);
  return sameTag.length === 1 ? tag : `${tag}:nth-of-type(${sameTag.indexOf(el) + 1})`;
}

export function buildSelector(el: Element): string {
  const doc = el.ownerDocument;
  const parts: string[] = [];
  let current: Element | null = el;
  for (let depth = 0; current && depth < MAX_DEPTH; depth++) {
    if (current === doc.body || current === doc.documentElement) break;
    parts.unshift(stepFor(current));
    const selector = parts.join(' > ');
    if (isUnique(doc, selector, el)) return selector;
    current = current.parentElement;
  }
  // Fall back to a full path from <body>.
  const full: string[] = [];
  current = el;
  while (current && current !== doc.body && current !== doc.documentElement) {
    full.unshift(stepFor(current));
    current = current.parentElement;
  }
  return ['body', ...full].join(' > ');
}

/** Resolves saved selectors, skipping invalid ones and ones that no longer match. */
export function resolveSelectors(doc: Document, selectors: readonly string[]): Element[] {
  const out: Element[] = [];
  for (const s of selectors) {
    try {
      doc.querySelectorAll(s).forEach((el) => out.push(el));
    } catch {
      // invalid selector saved by an older version: ignore
    }
  }
  return [...new Set(out)];
}
