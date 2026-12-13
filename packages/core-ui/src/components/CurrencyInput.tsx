import type { ReactNode } from 'react';
import { Input } from './Input';

/** Formats integer cents, e.g. `formatCents(123456, 'pt-BR', 'BRL')` → "R$ 1.234,56". */
export function formatCents(cents: number, locale = 'pt-BR', currency = 'BRL'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100);
}

/**
 * Parses what the user typed into integer cents using "cash register" semantics:
 * every digit shifts left, so typing `1`,`2`,`3` → 123 cents. Non-digits are ignored.
 */
export function parseCurrencyInput(text: string): number {
  const digits = text.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return digits ? Number.parseInt(digits.slice(0, 13), 10) : 0;
}

export interface CurrencyInputProps {
  /** Value in integer cents (avoids floating-point errors). */
  value: number;
  onChange: (cents: number) => void;
  locale?: string;
  currency?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  id?: string;
  disabled?: boolean;
  'aria-label'?: string;
}

export function CurrencyInput({ value, onChange, locale = 'pt-BR', currency = 'BRL', ...rest }: CurrencyInputProps) {
  return (
    <Input
      {...rest}
      inputMode="numeric"
      autoComplete="off"
      value={formatCents(value, locale, currency)}
      onChange={(e) => onChange(parseCurrencyInput(e.target.value))}
      className="text-right tabular-nums"
    />
  );
}
