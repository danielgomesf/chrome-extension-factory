// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorageMock } from '@factory/core-storage';
import { createLicenseManager } from '../src';
import { LicenseProvider, ProGate, useLicense } from '../src/react';
import { CONFIG, createLemonSqueezyMock, OTHER_PRODUCT_KEY, VALID_KEY } from './fixtures';

afterEach(() => cleanup());

function renderGate() {
  const api = createLemonSqueezyMock();
  const manager = createLicenseManager(CONFIG, { fetch: api.fetch, adapter: createMemoryStorageMock() });
  const Status = () => <span data-testid="status">{useLicense().status}</span>;
  render(
    <LicenseProvider config={CONFIG} manager={manager} locale="pt_BR">
      <Status />
      <ProGate featureName="Auto-blur por Regex" benefit="Borra e-mails, CPFs e tokens em 1 clique">
        <p>conteúdo pro</p>
      </ProGate>
    </LicenseProvider>,
  );
  return { api, manager };
}

describe('<ProGate /> + <LicenseModal />', () => {
  it('shows the paywall to Free users with checkout and "Já tenho uma chave"', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderGate();
    await screen.findByTestId('pro-gate');
    expect(screen.queryByText('conteúdo pro')).toBeNull();
    expect(screen.getByText('Borra e-mails, CPFs e tokens em 1 clique')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear Pro' }));
    expect(open).toHaveBeenCalledWith(CONFIG.checkoutUrl, '_blank', 'noopener');
    expect(screen.getByRole('button', { name: /Já tenho uma chave/ })).toBeInTheDocument();
  });

  it('unlocks the feature after pasting a valid key', async () => {
    renderGate();
    fireEvent.click(await screen.findByRole('button', { name: /Já tenho uma chave/ }));
    fireEvent.change(screen.getByLabelText('Cole sua chave de licença'), { target: { value: VALID_KEY } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ativar' })));
    await waitFor(() => expect(screen.getByText('conteúdo pro')).toBeInTheDocument());
    expect(screen.getByTestId('status')).toHaveTextContent('active');
  });

  it('explains when the key belongs to another extension', async () => {
    renderGate();
    fireEvent.click(await screen.findByRole('button', { name: /Já tenho uma chave/ }));
    fireEvent.change(screen.getByLabelText('Cole sua chave de licença'), { target: { value: OTHER_PRODUCT_KEY } });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ativar' })));
    expect(await screen.findByText('Esta chave pertence a outra extensão')).toBeInTheDocument();
    expect(screen.queryByText('conteúdo pro')).toBeNull();
  });
});
