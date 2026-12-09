import { ChevronLeft, Plus } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { VaultRoute } from '../lib/types';

interface HeaderProps {
  activeRoute: VaultRoute;
  customTitle?: string;
  onBack?: () => void;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
}

const ROUTE_TITLES: Record<string, string> = {
  dashboard: 'NEXVAULT',
  search: 'Search',
  pinned: 'Pinned',
  banks: 'Bank Details',
  passwords: 'Passwords',
  'social-accounts': 'Social Accounts',
  'secret-codes': 'Secret Codes',
  notes: 'Private Notes',
  settings: 'Settings',
};

export function Header({
  activeRoute,
  customTitle,
  onBack,
  primaryActionLabel,
  onPrimaryAction,
}: HeaderProps) {
  const title = customTitle ?? ROUTE_TITLES[activeRoute] ?? 'NEXVAULT';
  const isSubPage = activeRoute !== 'dashboard';

  return (
    <header className="pt-safe sticky top-0 z-30 border-b border-zinc-200/80 bg-white/90 backdrop-blur-md dark:border-violet-500/15 dark:bg-[#0D0A1B]/85">
      <div className="mx-auto flex h-15 w-full max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5">
          {isSubPage && onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-violet-500/20 dark:bg-[#17122B] dark:text-zinc-200"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
          )}

          <h1 className="font-display truncate text-base font-semibold tracking-tight text-zinc-900 sm:text-lg dark:text-white">
            {title}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <PWAInstallButton compact className="hidden sm:inline-flex" />

          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-violet-500 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">{primaryActionLabel}</span>
              <span className="sm:hidden">Add</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
