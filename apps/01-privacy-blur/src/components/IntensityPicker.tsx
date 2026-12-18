import { cn } from '@factory/core-ui';
import { INTENSITIES, type Intensity } from '../domain/blur-engine';
import { t } from '../i18n';

const LABEL: Record<Intensity, 'light' | 'medium' | 'strong'> = { 4: 'light', 8: 'medium', 14: 'strong' };

export function IntensityPicker({ value, onChange }: { value: Intensity; onChange: (v: Intensity) => void }) {
  return (
    <div role="radiogroup" aria-label={t('intensity')} className="grid grid-cols-3 gap-1 rounded-md bg-zinc-100 p-1 dark:bg-zinc-800">
      {INTENSITIES.map((px) => (
        <button
          key={px}
          type="button"
          role="radio"
          aria-checked={value === px}
          onClick={() => onChange(px)}
          className={cn(
            'flex flex-col items-center rounded px-2 py-1 text-xs font-medium transition-colors',
            value === px ? 'bg-white text-brand-700 shadow-sm dark:bg-zinc-950 dark:text-brand-100' : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400',
          )}
        >
          <span>{t(LABEL[px])}</span>
          <span className="text-[10px] opacity-60">{px}px</span>
        </button>
      ))}
    </div>
  );
}
