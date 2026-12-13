import { EyeOff, Eraser, MousePointerClick, Undo2 } from 'lucide-react';
import { LicenseProvider, ProGate, useLicense } from '@factory/core-licensing/react';
import { useStorageBucket } from '@factory/core-storage/react';
import { Badge, Button, Card, EmptyState, Header, Shell, ShellBody, ThemeProvider, ToastProvider, Toggle, UpgradeBanner } from '@factory/core-ui';
import { license } from '../../src/config';
import { AutoBlurCard, DomainRulesCard, PresetsCard } from '../../src/components/ProCards';
import { IntensityPicker } from '../../src/components/IntensityPicker';
import { usePageEngine } from '../../src/components/usePageEngine';
import { DEFAULT_SETTINGS, type Settings } from '../../src/domain/rules';
import { t } from '../../src/i18n';
import { settingsBucket } from '../../src/storage';

function Main() {
  const { isPro, openCheckout, openLicenseModal } = useLicense();
  const { state, call } = usePageEngine();
  const [settings, setSettings] = useStorageBucket<Settings>(settingsBucket, DEFAULT_SETTINGS);

  const header = (
    <Header
      title={t('appTitle')}
      icon={<EyeOff className="size-5 text-brand-600" />}
      actions={isPro ? <Badge tone="pro">Pro</Badge> : <Button size="sm" variant="ghost" onClick={openLicenseModal}>Pro</Button>}
    />
  );

  if (state.phase === 'unsupported') {
    return (
      <Shell variant="popup">
        {header}
        <EmptyState icon={<EyeOff className="size-8" />} title={t('unsupported')} />
      </Shell>
    );
  }

  const ready = state.phase === 'ready';
  const status = ready ? state.status : null;

  const setIntensity = async (intensity: Settings['intensity']) => {
    await setSettings((s) => ({ ...s, intensity }));
    if (ready) await call('blur:setIntensity', { intensity });
  };

  const startPicker = async () => {
    await call('blur:startPicker', { intensity: settings.intensity, hint: t('pickerHint') });
    window.close(); // hand the page over to the user
  };

  return (
    <Shell variant="popup" className="w-[360px] min-w-[360px]">
      {header}
      <ShellBody>
        <Card title={t('manualTitle')}>
          <div className="flex flex-col gap-2.5">
            <Button className="h-10 w-full" icon={<MousePointerClick className="size-4" />} onClick={startPicker} disabled={!ready}>
              {t('clickToBlur')}
            </Button>
            <IntensityPicker value={settings.intensity} onChange={setIntensity} />
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="sm" variant="secondary" icon={<Undo2 className="size-3.5" />} onClick={() => call('blur:undo')} disabled={!status?.canUndo}>
                {t('undo')}
              </Button>
              <Button size="sm" variant="secondary" icon={<Eraser className="size-3.5" />} onClick={() => call('blur:clear')} disabled={!status?.count}>
                {t('clearAll')}
              </Button>
            </div>
            <Toggle
              checked={status?.paused ?? false}
              onChange={(paused) => call('blur:setPaused', { paused })}
              label={t('pause')}
              description={t('pauseHint', 'Alt+B')}
              disabled={!ready}
            />
            <p className="text-xs text-zinc-500" aria-live="polite">
              {t('blurredCount', String(status?.count ?? 0))}
            </p>
          </div>
        </Card>

        <ProGate featureName={t('autoTitle')} benefit={t('autoBenefit')}>
          <AutoBlurCard call={call} kinds={settings.kinds} intensity={settings.intensity} onKinds={(kinds) => setSettings((s) => ({ ...s, kinds }))} />
        </ProGate>

        {ready && state.hostname && (
          <ProGate featureName={t('rulesTitle', state.hostname)} benefit={t('rulesBenefit')}>
            <DomainRulesCard call={call} hostname={state.hostname} kinds={settings.kinds} intensity={settings.intensity} />
          </ProGate>
        )}

        <ProGate featureName={t('presetsTitle')} benefit={t('presetsBenefit')}>
          <PresetsCard
            call={call}
            kinds={settings.kinds}
            intensity={settings.intensity}
            onApply={(p) => setSettings((s) => ({ ...s, intensity: p.intensity, kinds: p.kinds }))}
          />
        </ProGate>

        {!isPro && <UpgradeBanner title={t('upgradeTitle')} description={t('upgradeDesc')} ctaLabel={t('upgradeCta')} onUpgrade={openCheckout} />}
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
