import { useState } from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { LicenseProvider, ProGate, useLicense } from '@factory/core-licensing/react';
import { Badge, Button, Card, EmptyState, Header, Shell, ShellBody, ThemeProvider, ToastProvider, UpgradeBanner, useToast } from '@factory/core-ui';
import { license, limits } from '../../src/config';
import { t } from '../../src/i18n';
import { addItem } from '../../src/domain/items';

function Main() {
  const { isPro, openCheckout, openLicenseModal } = useLicense();
  const toast = useToast();
  const [items, setItems] = useState<string[]>([]);

  const onAdd = () => {
    const result = addItem(items, `Item ${items.length + 1}`, isPro);
    if (!result.ok) return toast(t('limitReached'), 'error');
    setItems(result.items);
  };

  return (
    <Shell variant="__SHELL_VARIANT__">
      <Header
        title={t('extName')}
        icon={<Sparkles className="size-5 text-brand-600" />}
        actions={isPro ? <Badge tone="pro">Pro</Badge> : <Button size="sm" variant="ghost" onClick={openLicenseModal}>Pro</Button>}
      />
      <ShellBody>
        <Card title={t('items')} actions={<Button size="sm" icon={<Plus className="size-3.5" />} onClick={onAdd} feedback={t('saved')}>{t('add')}</Button>}>
          {items.length === 0 ? (
            <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
          ) : (
            <ul className="flex flex-col gap-1 text-sm">{items.map((i) => <li key={i}>{i}</li>)}</ul>
          )}
          <p className="mt-2 text-xs text-zinc-500">{t('remaining', String(limits.remaining(isPro, 'items', items.length)))}</p>
        </Card>
        <ProGate featureName={t('proFeature')} benefit={t('proBenefit')}>
          <Card title={t('proFeature')}>{t('proUnlocked')}</Card>
        </ProGate>
        {!isPro && <UpgradeBanner title={t('upgradeTitle')} ctaLabel={t('upgradeCta')} onUpgrade={openCheckout} />}
      </ShellBody>
    </Shell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <LicenseProvider config={license}>
          <Main />
        </LicenseProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
