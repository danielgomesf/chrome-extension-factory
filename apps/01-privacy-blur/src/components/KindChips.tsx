import { cn } from '@factory/core-ui';
import { DETECTOR_KINDS, type DetectorKind } from '../domain/detectors';
import { t } from '../i18n';

export function KindChips({ value, onChange }: { value: readonly DetectorKind[]; onChange: (v: DetectorKind[]) => void }) {
  const toggle = (k: DetectorKind) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="flex flex-wrap gap-1">
      {DETECTOR_KINDS.map((k) => {
        const on = value.includes(k);
        return (
          <button
            key={k}
            type="button"
            aria-pressed={on}
            onClick={() => toggle(k)}
            className={cn(
              'rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
              on ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-700/30 dark:text-brand-100' : 'border-zinc-300 text-zinc-500 dark:border-zinc-700',
            )}
          >
            {t(`kind_${k}`)}
          </button>
        );
      })}
    </div>
  );
}
