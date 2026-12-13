import type { ReactNode } from 'react';
import { cn } from '../cn';

export function Header({
  title,
  icon,
  actions,
  subtitle,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn('flex items-center gap-2 border-b border-zinc-200 px-3 py-2 dark:border-zinc-800', className)}>
      {icon && <span className="flex size-7 shrink-0 items-center justify-center">{icon}</span>}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-sm font-semibold leading-tight">{title}</h1>
        {subtitle && <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </header>
  );
}
