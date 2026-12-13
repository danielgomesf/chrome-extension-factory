import { describe, expect, it } from 'vitest';
import { addItem } from '../src/domain/items';
import { messages } from '../src/i18n';
import { findMissingKeys } from '@factory/core-i18n';

describe('__SLUG__ domain', () => {
  it('enforces the Free limit and lifts it for Pro', () => {
    const three = ['a', 'b', 'c'];
    expect(addItem(three, 'd', false)).toEqual({ ok: false, reason: 'limit' });
    expect(addItem(three, 'd', true)).toEqual({ ok: true, items: ['a', 'b', 'c', 'd'] });
  });

  it('rejects empty items', () => {
    expect(addItem([], '   ', false)).toEqual({ ok: false, reason: 'empty' });
  });

  it('has every UI string translated', () => {
    expect(findMissingKeys(messages)).toEqual({});
  });
});
