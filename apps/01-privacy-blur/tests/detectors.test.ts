import { describe, expect, it } from 'vitest';
import { findSensitiveMatches, isLuhnValid, isValidCnpj, isValidCpf, type DetectorKind } from '../src/domain/detectors';

const kindsIn = (text: string, kinds?: DetectorKind[]) => findSensitiveMatches(text, kinds).map((m) => [m.kind, m.text]);

describe('validators', () => {
  it('CPF check digits', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('529.982.247-24')).toBe(false);
    expect(isValidCpf('111.111.111-11')).toBe(false);
  });
  it('CNPJ check digits', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-80')).toBe(false);
    expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
  });
  it('Luhn', () => {
    expect(isLuhnValid('4111 1111 1111 1111')).toBe(true);
    expect(isLuhnValid('4111 1111 1111 1112')).toBe(false);
  });
});

describe('findSensitiveMatches', () => {
  it('finds emails', () => {
    expect(kindsIn('Contato: ana.silva+fin@empresa.com.br hoje')).toEqual([['email', 'ana.silva+fin@empresa.com.br']]);
  });

  it.each([
    ['Saldo R$ 12.345,67', 'R$ 12.345,67'],
    ['Saldo R$1.234', 'R$1.234'],
    ['MRR $4,200.50', '$4,200.50'],
    ['Total 1.299,90 €', '1.299,90 €'],
    ['Preço €39', '€39'],
    ['Faturou US$ 3 mil', 'US$ 3 mil'],
  ])('finds money in %j', (text, expected) => {
    expect(kindsIn(text, ['money'])).toEqual([['money', expected]]);
  });

  it('finds valid CPF/CNPJ only', () => {
    expect(kindsIn('CPF 529.982.247-25 e CNPJ 11.222.333/0001-81')).toEqual([
      ['cpf', '529.982.247-25'],
      ['cnpj', '11.222.333/0001-81'],
    ]);
    expect(kindsIn('Pedido 123.456.789-00', ['cpf'])).toEqual([]);
  });

  it('finds Luhn-valid cards, ignores random long numbers', () => {
    expect(kindsIn('Cartão 4111 1111 1111 1111 ok', ['card'])).toEqual([['card', '4111 1111 1111 1111']]);
    expect(kindsIn('Pedido 4111 1111 1111 1112', ['card'])).toEqual([]);
  });

  it.each([
    ['Ligue (11) 98765-4321', '(11) 98765-4321'],
    ['WhatsApp +55 11 98765-4321', '+55 11 98765-4321'],
    ['Fixo 11 3456-7890', '11 3456-7890'],
    ['US +1 415-555-0132', '+1 415-555-0132'],
  ])('finds phones in %j', (text, expected) => {
    expect(kindsIn(text, ['phone'])).toEqual([['phone', expected]]);
  });

  it.each([
    'sk-proj-abcdefghijklmnopqrstuvwx1234',
    'sk_live_51HxYzAbCdEfGhIjKlMnOp',
    'Bearer eyJhbGciOiJIUzI1NiJ9abcdefghijkl',
    'ghp_abcdefghijklmnopqrstuvwxyz0123456789',
    'AKIAIOSFODNN7EXAMPLE',
  ])('finds token %s', (token) => {
    const [m] = findSensitiveMatches(`key: ${token} end`, ['token']);
    expect(m?.kind).toBe('token');
    expect(token.startsWith(m!.text.split(' ')[0]!)).toBe(true);
  });

  it('never reports the same characters twice (priority order)', () => {
    const matches = findSensitiveMatches('CNPJ 11.222.333/0001-81');
    expect(matches).toHaveLength(1);
    expect(matches[0]!.kind).toBe('cnpj');
  });

  it('respects the enabled kinds and returns sorted offsets', () => {
    const text = 'a@b.co pays R$ 10,00';
    expect(kindsIn(text, ['money'])).toEqual([['money', 'R$ 10,00']]);
    const all = findSensitiveMatches(text);
    expect(all.map((m) => m.kind)).toEqual(['email', 'money']);
    expect(text.slice(all[1]!.start, all[1]!.end)).toBe('R$ 10,00');
  });

  it('ignores ordinary text', () => {
    expect(findSensitiveMatches('Hello world, version 2.4 released in 2026.')).toEqual([]);
  });
});
