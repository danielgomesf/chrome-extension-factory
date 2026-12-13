import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../cn';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'icon';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 disabled:bg-brand-600/50',
  secondary:
    'border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800',
  ghost: 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800',
  danger: 'bg-red-600 text-white hover:bg-red-700',
};
const sizes: Record<ButtonSize, string> = { sm: 'h-7 px-2 text-xs', md: 'h-9 px-3 text-sm', icon: 'size-8' };

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
  /**
   * Immediate feedback label shown for `feedbackMs` after a successful click
   * (e.g. "Copiado!", "Salvo!"). Works with sync and async `onClick`.
   */
  feedback?: ReactNode;
  feedbackMs?: number;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  feedback,
  feedbackMs = 1500,
  className,
  children,
  onClick,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const [showFeedback, setShowFeedback] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const handleClick: ButtonHTMLAttributes<HTMLButtonElement>['onClick'] = async (e) => {
    if (!onClick) return;
    const result = onClick(e) as unknown;
    if (result instanceof Promise) {
      setBusy(true);
      try {
        await result;
      } catch {
        return;
      } finally {
        setBusy(false);
      }
    }
    if (feedback) {
      setShowFeedback(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShowFeedback(false), feedbackMs);
    }
  };

  const isLoading = loading || busy;
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      onClick={handleClick}
      aria-busy={isLoading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {isLoading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {showFeedback ? <span role="status">{feedback}</span> : children}
    </button>
  );
}
