import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { Button } from './Button';

export function UpgradeBanner({
  title,
  description,
  ctaLabel,
  onUpgrade,
  secondary,
}: {
  title: ReactNode;
  description?: ReactNode;
  ctaLabel: ReactNode;
  onUpgrade: () => void;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg bg-gradient-to-br from-amber-50 to-orange-50 p-3 ring-1 ring-amber-200 dark:from-amber-950/40 dark:to-orange-950/40 dark:ring-amber-900">
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-semibold">{title}</p>
          {description && <p className="text-xs text-zinc-600 dark:text-zinc-400">{description}</p>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={onUpgrade}>
          {ctaLabel}
        </Button>
        {secondary}
      </div>
    </div>
  );
}
