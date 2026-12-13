import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';

export interface AffiliateBannerProps {
  /** Disabled by default: only apps that monetize with affiliates turn it on (App 05). */
  enabled?: boolean;
  href: string;
  title: ReactNode;
  description?: ReactNode;
  /** Small disclosure text (required by most affiliate programs). */
  disclosure?: ReactNode;
  onClick?: () => void;
}

export function AffiliateBanner({ enabled = false, href, title, description, disclosure = 'Link de parceiro', onClick }: AffiliateBannerProps) {
  if (!enabled) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer sponsored"
      onClick={onClick}
      className="flex items-start gap-2 rounded-md border border-dashed border-zinc-300 p-2 text-xs hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-900"
    >
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        {description && <p className="text-zinc-500 dark:text-zinc-400">{description}</p>}
        <p className="mt-0.5 text-[10px] text-zinc-400">{disclosure}</p>
      </div>
      <ExternalLink className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
    </a>
  );
}
