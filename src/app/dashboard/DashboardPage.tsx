import React from 'react';
import { motion } from 'motion/react';
import { FileText, KeyRound, Landmark, LockKeyhole, Users } from 'lucide-react';
import { renderCustomCategoryIcon } from '../../components/CustomCategoryIcon';
import type { VaultRoute, VaultStateSnapshot } from '../../lib/types';
import { cn } from '../../lib/utils';

type CategoryRoute = Exclude<VaultRoute, 'dashboard' | 'settings' | 'search' | 'pinned'>;

interface DashboardPageProps {
  vault: VaultStateSnapshot;
  onNavigate: (route: VaultRoute) => void;
}

export function DashboardPage({ vault, onNavigate }: DashboardPageProps) {
  const gridCategories: Array<{
    route: CategoryRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { route: 'banks', label: 'Bank Details', icon: Landmark },
    { route: 'passwords', label: 'Passwords', icon: KeyRound },
    { route: 'social-accounts', label: 'Social Accounts', icon: Users },
    { route: 'secret-codes', label: 'Secret Codes', icon: LockKeyhole },
  ];

  const customCategories = vault.customCategories ?? [];
  const spanNotesFullWidth = customCategories.length % 2 === 0;

  return (
    <section
      aria-label="Vault categories"
      className="mx-auto flex min-h-[calc(100dvh-7.5rem)] w-full max-w-md flex-col justify-center"
    >
      <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
        {gridCategories.map((cat, idx) => {
          const Icon = cat.icon;
          return (
            <motion.button
              key={cat.route}
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: idx * 0.035, ease: [0.16, 1, 0.3, 1] }}
              whileTap={{ scale: 0.97 }}
              onClick={() => onNavigate(cat.route)}
              className="vault-home-card-shadow group flex min-h-[144px] flex-col items-center justify-center gap-3 rounded-3xl border border-transparent bg-white/95 p-4 text-center transition-transform duration-150 sm:min-h-[156px] sm:p-5 dark:border-violet-500/20 dark:bg-gradient-to-b dark:from-[#1A1432] dark:to-[#120D22] dark:hover:border-violet-400/45"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/12 text-violet-600 transition-transform duration-150 group-hover:scale-105 dark:bg-[#271E47] dark:text-violet-400">
                <Icon className="h-6 w-6" />
              </span>
              <span className="font-display text-sm font-medium tracking-tight text-zinc-900 sm:text-base dark:text-zinc-100">
                {cat.label}
              </span>
            </motion.button>
          );
        })}

        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onNavigate('notes')}
          className={cn(
            'vault-home-card-shadow group flex min-h-[136px] flex-col items-center justify-center gap-2.5 rounded-3xl border border-transparent bg-white/95 p-4 text-center transition-transform duration-150 sm:min-h-[148px] sm:p-5 dark:border-violet-500/20 dark:bg-gradient-to-r dark:from-[#1B1336] dark:via-[#221743] dark:to-[#191130] dark:hover:border-violet-400/45',
            spanNotesFullWidth ? 'col-span-2' : 'col-span-1'
          )}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/12 text-violet-600 transition-transform duration-150 group-hover:scale-105 dark:bg-[#2B2050] dark:text-violet-400">
            <FileText className="h-6 w-6" />
          </span>
          <span className="font-display text-sm font-medium tracking-tight text-zinc-900 sm:text-base dark:text-zinc-100">
            Private Notes
          </span>
        </motion.button>

        {customCategories.map((cat, idx) => (
          <motion.button
            key={cat.id}
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              duration: 0.2,
              delay: Math.min(0.32, 0.17 + idx * 0.03),
              ease: [0.16, 1, 0.3, 1],
            }}
            whileTap={{ scale: 0.97 }}
            onClick={() => onNavigate(`custom:${cat.id}`)}
            className="vault-home-card-shadow group flex min-h-[144px] flex-col items-center justify-center gap-3 rounded-3xl border border-transparent bg-white/95 p-4 text-center transition-transform duration-150 sm:min-h-[156px] sm:p-5 dark:border-violet-500/20 dark:bg-gradient-to-b dark:from-[#1A1432] dark:to-[#120D22] dark:hover:border-violet-400/45"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/12 text-violet-600 transition-transform duration-150 group-hover:scale-105 dark:bg-[#271E47] dark:text-violet-400">
              {renderCustomCategoryIcon(cat.icon, 'h-6 w-6')}
            </span>
            <span className="font-display max-w-full truncate text-sm font-medium tracking-tight text-zinc-900 sm:text-base dark:text-zinc-100">
              {cat.name}
            </span>
          </motion.button>
        ))}
      </div>
    </section>
  );
}
