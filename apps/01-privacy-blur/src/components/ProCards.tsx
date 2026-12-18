import { useState } from 'react';
import { Globe, ScanSearch, Trash2, Zap } from 'lucide-react';
import { useStorageBucket } from '@factory/core-storage/react';
import { Button, Card, Input, Toggle, useToast } from '@factory/core-ui';
import type { DetectorKind } from '../domain/detectors';
import type { Intensity } from '../domain/blur-engine';
import { BUILT_IN_PRESETS, makePreset, originPatterns, removeRule, upsertRule, type DomainRules, type Preset } from '../domain/rules';
import { t, type MessageKey } from '../i18n';
import { presetsBucket, rulesBucket } from '../storage';
import type { usePageEngine } from './usePageEngine';
import { KindChips } from './KindChips';

type Call = ReturnType<typeof usePageEngine>['call'];

export function AutoBlurCard({ call, kinds, intensity, onKinds }: { call: Call; kinds: DetectorKind[]; intensity: Intensity; onKinds: (k: DetectorKind[]) => void }) {
  const toast = useToast();
  const run = async () => {
    const { added } = await call('blur:autoRegex', { kinds, intensity });
    toast(added ? t('autoDone', String(added)) : t('autoNone'), added ? 'success' : 'info');
  };
  return (
    <Card title={t('autoTitle')}>
      <div className="flex flex-col gap-2">
        <KindChips value={kinds} onChange={onKinds} />
        <Button icon={<ScanSearch className="size-4" />} onClick={run} disabled={!kinds.length}>
          {t('autoRun')}
        </Button>
      </div>
    </Card>
  );
}

export function DomainRulesCard({ call, hostname, kinds, intensity }: { call: Call; hostname: string; kinds: DetectorKind[]; intensity: Intensity }) {
  const toast = useToast();
  const [rules, setRules] = useStorageBucket<DomainRules>(rulesBucket, {});
  const rule = rules[hostname];

  const save = async () => {
    const selectors = await call('blur:getSelectors');
    await setRules((r) => upsertRule(r, { hostname, selectors, kinds, intensity, autoApply: r[hostname]?.autoApply ?? false }));
  };

  const setAutoApply = async (on: boolean) => {
    if (on) {
      // Must run inside the click handler (user gesture) for Chrome to show the prompt.
      const granted = await chrome.permissions.request({ origins: originPatterns(hostname) });
      if (!granted) return toast(t('permissionDenied'), 'error');
    }
    await setRules((r) => upsertRule(r, { hostname, selectors: [], kinds: r[hostname]?.kinds ?? kinds, intensity: r[hostname]?.intensity ?? intensity, autoApply: on }));
  };

  const apply = async () => {
    if (!rule) return;
    const { added } = await call('blur:applyRule', { selectors: rule.selectors, kinds: rule.kinds, intensity: rule.intensity, watch: true });
    toast(t('autoDone', String(added)), 'success');
  };

  const remove = async () => {
    await setRules((r) => removeRule(r, hostname));
    await chrome.permissions.remove({ origins: originPatterns(hostname) }).catch(() => false);
  };

  return (
    <Card title={t('rulesTitle', hostname)} actions={<Globe className="size-3.5 text-zinc-400" aria-hidden />}>
      <div className="flex flex-col gap-2">
        <p className="text-xs text-zinc-500">{rule ? t('rulesSummary', String(rule.selectors.length)) : t('rulesEmpty')}</p>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" onClick={save} feedback={t('rulesSaved')}>
            {t('rulesSave')}
          </Button>
          {rule && (
            <>
              <Button size="sm" variant="secondary" onClick={apply}>
                {t('rulesApply')}
              </Button>
              <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" />} onClick={remove}>
                {t('rulesRemove')}
              </Button>
            </>
          )}
        </div>
        <Toggle checked={rule?.autoApply ?? false} onChange={setAutoApply} label={t('autoApply')} description={t('autoApplyHint')} />
      </div>
    </Card>
  );
}

export function PresetsCard({ call, kinds, intensity, onApply }: { call: Call; kinds: DetectorKind[]; intensity: Intensity; onApply: (p: Preset) => void }) {
  const toast = useToast();
  const [custom, setCustom] = useStorageBucket<Preset[]>(presetsBucket, []);
  const [name, setName] = useState('');

  const apply = async (p: Preset) => {
    onApply(p);
    await call('blur:autoRegex', { kinds: p.kinds, intensity: p.intensity });
    toast(t('presetApplied'), 'success');
  };
  const label = (p: Preset) => (p.builtIn ? t(`preset_${p.id}` as MessageKey) : p.name);

  return (
    <Card title={t('presetsTitle')}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[...BUILT_IN_PRESETS, ...custom].map((p) => (
            <span key={p.id} className="inline-flex items-center">
              <Button size="sm" variant="secondary" icon={<Zap className="size-3.5" />} onClick={() => apply(p)}>
                {label(p)}
              </Button>
              {!p.builtIn && (
                <Button size="sm" variant="ghost" aria-label={`${t('delete')} ${p.name}`} onClick={() => setCustom((list) => list.filter((x) => x.id !== p.id))}>
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </span>
          ))}
        </div>
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            void setCustom((list) => [...list, makePreset(name, intensity, kinds)].slice(-12));
            setName('');
          }}
        >
          <Input aria-label={t('presetName')} placeholder={t('presetName')} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
          <Button type="submit" size="md" variant="secondary" className="shrink-0 whitespace-nowrap" disabled={!name.trim()}>
            {t('presetSave')}
          </Button>
        </form>
      </div>
    </Card>
  );
}
