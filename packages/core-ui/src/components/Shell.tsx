import type { ReactNode } from 'react';
import { cn } from '../cn';

export type ShellVariant = 'popup' | 'sidepanel';

/** Root container. `popup` is fixed at 380px (360 min); `sidepanel` fills the panel (360–420px). */
export function Shell({ variant = 'popup', className, children }: { variant?: ShellVariant; className?: string; children: ReactNode }) {
  return (
    <div
      data-variant={variant}
      className={cn(
        'flex flex-col overflow-x-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100',
        variant === 'popup' ? 'w-[380px] min-w-[360px] max-h-[600px]' : 'min-h-screen w-full min-w-[320px] max-w-[420px]',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function ShellBody({ className, children }: { className?: string; children: ReactNode }) {
  return <main className={cn('flex flex-1 flex-col gap-3 overflow-y-auto p-3', className)}>{children}</main>;
}
