import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import type { Locale } from '@factory/core-i18n';
import { Badge, Button, Card, Input, Modal } from '@factory/core-ui';
import type { LicenseConfig } from './config';
import { createLicenseManager, type ActivationResult, type LicenseManager, type LicenseSnapshot, type LicenseStatus } from './manager';
import { createLicensingI18n, type LicensingMessageKey } from './messages';
import { DAY_MS } from './config';

export interface LicenseContextValue {
  isPro: boolean;
  status: LicenseStatus | 'loading';
  snapshot: LicenseSnapshot | null;
  checkoutUrl: string;
  activate: (key: string) => Promise<ActivationResult>;
  deactivate: () => Promise<void>;
  refresh: () => Promise<void>;
  openCheckout: () => void;
  openLicenseModal: () => void;
  t: (key: LicensingMessageKey, ...subs: string[]) => string;
}

const LicenseContext = createContext<LicenseContextValue | null>(null);

function openUrl(url: string) {
  if (typeof chrome !== 'undefined' && chrome.tabs?.create) void chrome.tabs.create({ url });
  else window.open(url, '_blank', 'noopener');
}

export function LicenseProvider({
  config,
  manager: providedManager,
  locale,
  children,
}: {
  config: LicenseConfig;
  /** Inject a manager (tests). Created from `config` otherwise. */
  manager?: LicenseManager;
  locale?: Locale;
  children: ReactNode;
}) {
  const manager = useMemo(() => providedManager ?? createLicenseManager(config), [providedManager, config]);
  const { t } = useMemo(() => createLicensingI18n(locale), [locale]);
  const [snapshot, setSnapshot] = useState<LicenseSnapshot | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    manager.getSnapshot().then((s) => alive && setSnapshot(s));
    manager.refresh().then((s) => alive && setSnapshot(s), () => undefined);
    const off = manager.subscribe((s) => alive && setSnapshot(s));
    return () => {
      alive = false;
      off();
    };
  }, [manager]);

  const activate = useCallback(async (key: string) => {
    const result = await manager.activate(key);
    if (result.ok) setSnapshot(manager.derive(result.cache));
    return result;
  }, [manager]);

  const deactivate = useCallback(async () => {
    await manager.deactivate();
    setSnapshot(await manager.getSnapshot());
  }, [manager]);

  const refresh = useCallback(async () => setSnapshot(await manager.refresh({ force: true })), [manager]);

  const value: LicenseContextValue = {
    isPro: snapshot?.isPro ?? false,
    status: snapshot?.status ?? 'loading',
    snapshot,
    checkoutUrl: config.checkoutUrl,
    activate,
    deactivate,
    refresh,
    openCheckout: () => openUrl(config.checkoutUrl),
    openLicenseModal: () => setModalOpen(true),
    t,
  };

  return (
    <LicenseContext.Provider value={value}>
      {children}
      <LicenseModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </LicenseContext.Provider>
  );
}

/** `{ isPro, status, activate, deactivate, checkoutUrl, ... }` */
export function useLicense(): LicenseContextValue {
  const ctx = useContext(LicenseContext);
  if (!ctx) throw new Error('useLicense must be used inside <LicenseProvider>');
  return ctx;
}

/** Soft paywall: renders children for Pro users, a benefit summary + checkout for Free users. */
export function ProGate({
  featureName,
  benefit,
  children,
  fallback,
}: {
  featureName: ReactNode;
  benefit?: ReactNode;
  children: ReactNode;
  /** Replace the default locked card entirely. */
  fallback?: ReactNode;
}) {
  const { isPro, status, openCheckout, openLicenseModal, t } = useLicense();
  if (isPro) return <>{children}</>;
  if (status === 'loading') return null;
  if (fallback) return <>{fallback}</>;
  return (
    <Card data-testid="pro-gate">
      <div className="flex items-start gap-2">
        <Lock className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-sm font-semibold">{featureName}</p>
            <Badge tone="pro">Pro</Badge>
          </div>
          {benefit && <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">{benefit}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={openCheckout}>
              {t('unlockPro')}
            </Button>
            <Button size="sm" variant="ghost" icon={<KeyRound className="size-3.5" />} onClick={openLicenseModal}>
              {t('haveKey')}
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

/** Paste/activate/deactivate a key on this device. Rendered automatically by `LicenseProvider`. */
export function LicenseModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { snapshot, status, activate, deactivate, t } = useLicense();
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const hasActiveKey = status === 'active' || status === 'offline_grace' || status === 'grace_expired';
  const maskedKey = snapshot?.cache.licenseKey ? `••••${snapshot.cache.licenseKey.slice(-6)}` : '';
  const graceDaysLeft = snapshot?.graceRemainingMs != null ? String(Math.ceil(snapshot.graceRemainingMs / DAY_MS)) : '0';

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await activate(key);
      if (result.ok) {
        setKey('');
        onClose();
      } else setError(t(`err_${result.reason}` as LicensingMessageKey));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={t('licenseTitle')}>
      {status === 'mock' ? (
        <p className="text-sm">{t('devMock')}</p>
      ) : hasActiveKey ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-sm">
            <Badge tone={status === 'active' ? 'success' : 'warning'}>{status === 'active' ? 'Pro' : 'Offline'}</Badge>
            <span className="font-mono text-xs">{maskedKey}</span>
          </div>
          {status === 'offline_grace' && <p className="text-xs text-amber-700">{t('offlineGrace', graceDaysLeft)}</p>}
          {status === 'grace_expired' && <p className="text-xs text-red-600">{t('graceExpired')}</p>}
          {status === 'active' && <p className="text-xs text-emerald-700">{t('active')}</p>}
          <Button variant="secondary" onClick={deactivate}>
            {t('deactivate')}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Input
            label={t('pasteKey')}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
            error={error}
            autoFocus
            spellCheck={false}
          />
          <Button type="submit" loading={busy} disabled={!key.trim()}>
            {t('activate')}
          </Button>
        </form>
      )}
    </Modal>
  );
}
