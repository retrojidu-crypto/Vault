import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  FileText,
  FolderPlus,
  Home,
  KeyRound,
  Landmark,
  LockKeyhole,
  Pin,
  Plus,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { renderCustomCategoryIcon } from './CustomCategoryIcon';
import { registerBackHandler } from '../lib/back-stack';
import type { CustomCategory, VaultRoute } from '../lib/types';
import { cn } from '../lib/utils';

type QuickAddRoute = Exclude<VaultRoute, 'dashboard' | 'settings' | 'search' | 'pinned'>;

interface BottomNavProps {
  activeRoute: VaultRoute;
  onNavigate: (route: VaultRoute) => void;
  quickAddOpen: boolean;
  onOpenQuickAdd: () => void;
  onCloseQuickAdd: () => void;
  onQuickCreate: (route: QuickAddRoute) => void;
  onOpenCreateCategory: () => void;
  customCategories: CustomCategory[];
  pinnedCount: number;
}

const QUICK_ADD_OPTIONS: Array<{
  route: QuickAddRoute;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    route: 'banks',
    label: 'Bank Detail',
    description: 'Account, routing & card details',
    icon: Landmark,
  },
  {
    route: 'passwords',
    label: 'Password',
    description: 'Website login & passphrase',
    icon: KeyRound,
  },
  {
    route: 'social-accounts',
    label: 'Social Account',
    description: 'Handle, recovery emails & phone',
    icon: Users,
  },
  {
    route: 'secret-codes',
    label: 'Secret Code',
    description: '2FA backup, PIN or license key',
    icon: LockKeyhole,
  },
  {
    route: 'notes',
    label: 'Private Note',
    description: 'Encrypted note or checklist',
    icon: FileText,
  },
];

export function BottomNav({
  activeRoute,
  onNavigate,
  quickAddOpen,
  onOpenQuickAdd,
  onCloseQuickAdd,
  onQuickCreate,
  onOpenCreateCategory,
  customCategories,
  pinnedCount,
}: BottomNavProps) {
  useEffect(() => {
    if (!quickAddOpen) return;
    return registerBackHandler(onCloseQuickAdd);
  }, [quickAddOpen, onCloseQuickAdd]);

  const isHomeActive = activeRoute === 'dashboard';
  const isSearchActive = activeRoute === 'search';
  const isPinnedActive = activeRoute === 'pinned';
  const isSettingsActive = activeRoute === 'settings';

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-zinc-200/80 bg-white/95 backdrop-blur-md pb-safe dark:border-violet-500/20 dark:bg-[#0D0A1B]/95"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-center px-2">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            aria-label="Home"
            aria-current={isHomeActive ? 'page' : undefined}
            className="relative flex h-full flex-col items-center justify-center gap-1 transition-transform active:scale-95"
          >
            <Home
              className={cn(
                'h-5 w-5 transition-colors',
                isHomeActive
                  ? 'text-violet-600 dark:text-violet-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              )}
            />
            {isHomeActive && (
              <motion.span
                layoutId="bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                className="absolute bottom-1.5 h-0.5 w-7 rounded-full bg-violet-600 dark:bg-violet-400"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('search')}
            aria-label="Search Vault"
            aria-current={isSearchActive ? 'page' : undefined}
            className="relative flex h-full flex-col items-center justify-center gap-1 transition-transform active:scale-95"
          >
            <Search
              className={cn(
                'h-5 w-5 transition-colors',
                isSearchActive
                  ? 'text-violet-600 dark:text-violet-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              )}
            />
            {isSearchActive && (
              <motion.span
                layoutId="bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                className="absolute bottom-1.5 h-0.5 w-7 rounded-full bg-violet-600 dark:bg-violet-400"
              />
            )}
          </button>

          <div className="flex items-center justify-center">
            <button
              type="button"
              onClick={onOpenQuickAdd}
              aria-label="Quick add record"
              aria-expanded={quickAddOpen}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-violet-300/60 bg-violet-600/15 text-violet-700 shadow-sm transition-transform duration-150 hover:bg-violet-600/25 active:scale-90 dark:border-violet-400/30 dark:bg-[#281C4B] dark:text-violet-100"
            >
              <Plus
                className={cn(
                  'h-5 w-5 transition-transform duration-200',
                  quickAddOpen && 'rotate-45'
                )}
              />
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('pinned')}
            aria-label="Pinned Items"
            aria-current={isPinnedActive ? 'page' : undefined}
            className="relative flex h-full flex-col items-center justify-center gap-1 transition-transform active:scale-95"
          >
            <div className="relative">
              <Pin
                className={cn(
                  'h-5 w-5 transition-colors',
                  isPinnedActive
                    ? 'text-violet-600 dark:text-violet-400'
                    : 'text-zinc-500 dark:text-zinc-400'
                )}
              />
              {pinnedCount > 0 && (
                <span className="absolute -top-1 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-violet-600 px-1 font-mono text-[10px] font-semibold text-white tabular-nums dark:bg-violet-500">
                  {pinnedCount > 99 ? '99+' : pinnedCount}
                </span>
              )}
            </div>
            {isPinnedActive && (
              <motion.span
                layoutId="bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                className="absolute bottom-1.5 h-0.5 w-7 rounded-full bg-violet-600 dark:bg-violet-400"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            aria-label="Settings"
            aria-current={isSettingsActive ? 'page' : undefined}
            className="relative flex h-full flex-col items-center justify-center gap-1 transition-transform active:scale-95"
          >
            <Settings
              className={cn(
                'h-5 w-5 transition-colors',
                isSettingsActive
                  ? 'text-violet-600 dark:text-violet-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              )}
            />
            {isSettingsActive && (
              <motion.span
                layoutId="bottom-nav-indicator"
                transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                className="absolute bottom-1.5 h-0.5 w-7 rounded-full bg-violet-600 dark:bg-violet-400"
              />
            )}
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {quickAddOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center"
            role="dialog"
            aria-modal="true"
            aria-label="Quick add vault entry"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={onCloseQuickAdd}
              className="fixed inset-0 bg-black/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl border-t border-zinc-200 bg-white px-5 pt-4 pb-6 pb-safe shadow-2xl dark:border-violet-500/25 dark:bg-[#130F23]"
            >
              <div className="mx-auto mb-3 h-1 w-10 shrink-0 rounded-full bg-zinc-300 dark:bg-violet-400/30" />
              <div className="mb-3 flex shrink-0 items-center justify-between">
                <div>
                  <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-white">
                    Add to Vault
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Add an entry or create a custom category
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onCloseQuickAdd}
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-100 dark:hover:bg-violet-500/15"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid flex-1 grid-cols-1 gap-2.5 overflow-y-auto pb-2">
                {QUICK_ADD_OPTIONS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => {
                        onCloseQuickAdd();
                        onQuickCreate(item.route);
                      }}
                      className="flex items-center gap-3.5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-left transition-transform active:scale-[0.99] dark:border-violet-500/20 dark:bg-[#1A1430] dark:hover:bg-[#221B3D]"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600/15 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300">
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.label}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {item.description}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {customCategories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      onCloseQuickAdd();
                      onQuickCreate(`custom:${cat.id}`);
                    }}
                    className="flex items-center gap-3.5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-left transition-transform active:scale-[0.99] dark:border-violet-500/20 dark:bg-[#1A1430] dark:hover:bg-[#221B3D]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600/15 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300">
                      {renderCustomCategoryIcon(cat.icon, 'h-5 w-5')}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {cat.name}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        Custom category entry
                      </div>
                    </div>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => {
                    onCloseQuickAdd();
                    onOpenCreateCategory();
                  }}
                  className="flex items-center gap-3.5 rounded-2xl border border-dashed border-violet-400/50 bg-violet-50/40 p-3.5 text-left transition-transform active:scale-[0.99] dark:border-violet-400/35 dark:bg-violet-500/10"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white dark:bg-violet-500">
                    <FolderPlus className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-violet-700 dark:text-violet-200">
                      Create New Category
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">
                      Add your own vault section
                    </div>
                  </div>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
