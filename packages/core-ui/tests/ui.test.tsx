import { act, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AffiliateBanner, Button, CurrencyInput, formatCents, parseCurrencyInput, Tabs, Toggle } from '../src';

describe('currency helpers', () => {
  it('parses cash-register style input into cents', () => {
    expect(parseCurrencyInput('R$ 1.234,56')).toBe(123456);
    expect(parseCurrencyInput('R$ 0,001')).toBe(1);
    expect(parseCurrencyInput('abc')).toBe(0);
  });
  it('formats cents', () => {
    expect(formatCents(123456, 'pt-BR', 'BRL').replace(/\s/g, ' ')).toBe('R$ 1.234,56');
    expect(formatCents(999, 'en-US', 'USD')).toBe('$9.99');
  });
});

describe('components', () => {
  it('Button shows immediate feedback after click', async () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    render(<Button feedback="Copiado!" onClick={onClick}>Copiar</Button>);
    await act(async () => fireEvent.click(screen.getByRole('button')));
    expect(onClick).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Copiado!');
    await act(async () => vi.advanceTimersByTime(1600));
    expect(screen.getByRole('button')).toHaveTextContent('Copiar');
    vi.useRealTimers();
  });

  it('CurrencyInput keeps value in cents', () => {
    function Demo() {
      const [v, setV] = useState(0);
      return (
        <>
          <CurrencyInput aria-label="preço" value={v} onChange={setV} />
          <output>{v}</output>
        </>
      );
    }
    render(<Demo />);
    fireEvent.change(screen.getByLabelText('preço'), { target: { value: '1990' } });
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('1990');
  });

  it('Toggle exposes switch semantics', () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Pausar blur" />);
    fireEvent.click(screen.getByRole('switch', { name: 'Pausar blur' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('Tabs supports arrow-key navigation', () => {
    const onChange = vi.fn();
    render(<Tabs items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} value="a" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'A' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('b');
  });

  it('AffiliateBanner is hidden unless enabled', () => {
    const { rerender } = render(<AffiliateBanner href="https://x.test" title="Consultar placa" />);
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<AffiliateBanner enabled href="https://x.test" title="Consultar placa" />);
    expect(screen.getByRole('link')).toHaveAttribute('rel', 'noopener noreferrer sponsored');
  });
});

describe('Shell', () => {
  it('uses a custom popup width without conflicting width classes', async () => {
    const { Shell } = await import('../src');
    const { container } = render(<Shell width={360}>x</Shell>);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.width).toBe('360px');
    expect(root.className).not.toMatch(/w-\[380px\]/);
  });
});
