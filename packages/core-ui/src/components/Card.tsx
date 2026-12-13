import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../cn';

export function Card({ title, actions, className, children, ...rest }: HTMLAttributes<HTMLElement> & { title?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={cn('rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900', className)} {...rest}>
      {(title || actions) && (
        <div className="mb-2 flex items-center justify-between gap-2">
          {title && <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}
