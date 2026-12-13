import type { ReactNode } from 'react';

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      {icon && <div className="text-zinc-400">{icon}</div>}
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-[280px] text-xs text-zinc-500 dark:text-zinc-400">{description}</p>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}
