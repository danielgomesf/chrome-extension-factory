/**
 * Sensitive-data detectors used by the Pro "Auto-blur by Regex" feature.
 * Pure functions: no DOM, no chrome.* (fully unit-tested).
 */

export const DETECTOR_KINDS = ['email', 'money', 'cpf', 'cnpj', 'card', 'phone', 'token'] as const;
export type DetectorKind = (typeof DETECTOR_KINDS)[number];

export interface SensitiveMatch {
  kind: DetectorKind;
  start: number;
  end: number;
  text: string;
}

const digitsOf = (s: string) => s.replace(/\D/g, '');

/** Validates CPF check digits (rejects 000.000.000-00 style sequences). */
export function isValidCpf(value: string): boolean {
  const d = digitsOf(value);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

/** Validates CNPJ check digits. */
export function isValidCnpj(value: string): boolean {
  const d = digitsOf(value);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + w * Number(d[i]), 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** Luhn checksum for payment cards (13–19 digits). */
export function isLuhnValid(value: string): boolean {
  const d = digitsOf(value);
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < d.length; i++) {
    let n = Number(d[d.length - 1 - i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

interface Detector {
  kind: DetectorKind;
  pattern: RegExp;
  validate?: (text: string) => boolean;
}

// Order matters: earlier detectors win when matches overlap (CNPJ before CPF/phone, card before phone).
const DETECTORS: Detector[] = [
  { kind: 'token', pattern: /\b(?:sk|pk|rk)[-_](?:live[-_]|test[-_]|proj[-_])?[A-Za-z0-9_-]{16,}\b|\bBearer\s+[A-Za-z0-9\-._~+/]{16,}=*|\bgh[pousr]_[A-Za-z0-9]{30,}\b|\bAKIA[0-9A-Z]{16}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b|\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { kind: 'email', pattern: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g },
  { kind: 'cnpj', pattern: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g, validate: isValidCnpj },
  { kind: 'cpf', pattern: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, validate: isValidCpf },
  { kind: 'card', pattern: /\b(?:\d[ -]?){12,18}\d\b/g, validate: isLuhnValid },
  {
    kind: 'money',
    pattern: /(?:R\$|US\$|\$|€|£)\s?-?\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?(?:\s?(?:mil|k|M|bi)\b)?|(?<![\d.,])-?\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?\s?(?:€|\b(?:USD|BRL|EUR|reais)\b)/g,
  },
  {
    kind: 'phone',
    // +55 (11) 98765-4321 | (11) 3456-7890 | 11 98765 4321 | +1 415-555-0132
    pattern: /(?:\+\d{1,3}[\s.-]?)?(?:(?:\(\d{2,3}\)|\b\d{2,3})[\s.-]?\d{4,5}[\s.-]?\d{4}|(?:\(\d{3}\)|\b\d{3})[\s.-]\d{3}[\s.-]\d{4})\b/g,
  },
];

/**
 * Finds sensitive substrings in `text`. Overlapping matches are resolved in detector
 * priority order, so the same characters are never reported twice.
 */
export function findSensitiveMatches(text: string, kinds: readonly DetectorKind[] = DETECTOR_KINDS): SensitiveMatch[] {
  const enabled = new Set(kinds);
  const taken: SensitiveMatch[] = [];
  const overlaps = (s: number, e: number) => taken.some((m) => s < m.end && e > m.start);

  for (const det of DETECTORS) {
    if (!enabled.has(det.kind)) continue;
    for (const m of text.matchAll(det.pattern)) {
      const start = m.index;
      const value = m[0].trimEnd();
      if (!value || overlaps(start, start + value.length)) continue;
      if (det.validate && !det.validate(value)) continue;
      taken.push({ kind: det.kind, start, end: start + value.length, text: value });
    }
  }
  return taken.sort((a, b) => a.start - b.start);
}

export const containsSensitive = (text: string, kinds?: readonly DetectorKind[]) => findSensitiveMatches(text, kinds).length > 0;
