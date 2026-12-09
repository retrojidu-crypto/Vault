import React from 'react';
import { motion } from 'motion/react';
import { Copy, Eye, EyeOff, Pencil, Pin, Trash2 } from 'lucide-react';
import { cn } from '../lib/utils';

export interface VaultCardRow {
  key: string;
  value: string;
  copyValue?: string;
  copyLabel?: string;
  showCopy?: boolean;
  mono?: boolean;
  muted?: boolean;
}

interface VaultRecordCardProps {
  title: string;
  rows: VaultCardRow[];
  pinned?: boolean;
  revealed?: boolean;
  showRevealToggle?: boolean;
  onView: () => void;
  onCopyRow?: (value: string, label: string) => void;
  onTogglePin?: () => void;
  onToggleReveal?: () => void;
  onCopyAll: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export function VaultRecordCard({
  title,
  rows,
  pinned = false,
  revealed = false,
  showRevealToggle = true,
  onView,
  onCopyRow,
  onTogglePin,
  onToggleReveal,
  onCopyAll,
  onEdit,
  onDelete,
}: VaultRecordCardProps) {
  const stopAndRun = (e: React.MouseEvent, fn?: () => void) => {
    e.stopPropagation();
    fn?.();
  };

  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      role="button"
      tabIndex={0}
      onClick={onView}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onView();
        }
      }}
      className="group min-w-0 cursor-pointer rounded-3xl border border-zinc-200/90 bg-white p-4 transition-colors duration-150 hover:border-violet-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:p-5 dark:border-violet-500/20 dark:bg-gradient-to-b dark:from-[#16102A] dark:to-[#0E0A1B] dark:hover:border-violet-400/45"
    >
      <div className="mb-3 flex min-w-0 items-center justify-between gap-2 sm:mb-3.5">
        <h3 className="font-display min-w-0 truncate text-base font-semibold tracking-tight text-zinc-900 sm:text-lg dark:text-white">
          {title}
        </h3>
      </div>

      {rows.length > 0 && (
        <div className="space-y-1.5">
          {rows.map((row) => {
            const copyTarget = row.copyValue ?? '';
            const canCopy = row.showCopy !== false && Boolean(copyTarget) && Boolean(onCopyRow);
            return (
              <div
                key={row.key}
                className="flex min-h-[38px] min-w-0 items-center justify-between gap-2 rounded-lg bg-zinc-100/80 px-3 py-1.5 sm:px-3.5 dark:bg-[#19132E]/90"
              >
                <span
                  className={cn(
                    'min-w-0 truncate text-sm',
                    row.mono && 'font-mono tabular-nums',
                    row.muted
                      ? 'text-zinc-500 dark:text-zinc-400'
                      : 'text-zinc-900 dark:text-zinc-100'
                  )}
                >
                  {row.value || '—'}
                </span>

                {canCopy && onCopyRow && (
                  <button
                    type="button"
                    onClick={(e) =>
                      stopAndRun(e, () => onCopyRow(copyTarget, row.copyLabel || 'Field'))
                    }
                    aria-label={`Copy ${row.copyLabel || row.key}`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:text-zinc-400 dark:hover:bg-violet-500/20 dark:hover:text-zinc-100"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Centered Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
        {onTogglePin && (
          <button
            type="button"
            onClick={(e) => stopAndRun(e, onTogglePin)}
            aria-label={pinned ? 'Unpin record' : 'Pin record'}
            title={pinned ? 'Unpin' : 'Pin'}
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-2xl border transition-all duration-150 active:scale-95 sm:h-11 sm:w-11',
              pinned
                ? 'border-violet-500 bg-violet-600/15 text-violet-600 dark:border-violet-400/60 dark:bg-violet-500/25 dark:text-violet-200'
                : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-violet-300 hover:text-zinc-900 dark:border-violet-400/20 dark:bg-[#151026] dark:text-zinc-300 dark:hover:border-violet-400/45 dark:hover:text-white'
            )}
          >
            <Pin className={cn('h-4 w-4', pinned && 'fill-current')} />
          </button>
        )}

        {showRevealToggle && onToggleReveal && (
          <button
            type="button"
            onClick={(e) => stopAndRun(e, onToggleReveal)}
            aria-label={revealed ? 'Hide details' : 'Show details'}
            title={revealed ? 'Hide' : 'Show'}
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-2xl border transition-all duration-150 active:scale-95 sm:h-11 sm:w-11',
              revealed
                ? 'border-violet-500/60 bg-violet-600/10 text-violet-600 dark:border-violet-400/50 dark:bg-violet-500/20 dark:text-violet-200'
                : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-violet-300 hover:text-zinc-900 dark:border-violet-400/20 dark:bg-[#151026] dark:text-zinc-300 dark:hover:border-violet-400/45 dark:hover:text-white'
            )}
          >
            {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}

        <button
          type="button"
          onClick={(e) => stopAndRun(e, onCopyAll)}
          aria-label="Copy all details"
          title="Copy all details"
          className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-600 transition-all duration-150 hover:border-violet-300 hover:text-zinc-900 active:scale-95 sm:h-11 sm:w-11 dark:border-violet-400/20 dark:bg-[#151026] dark:text-zinc-300 dark:hover:border-violet-400/45 dark:hover:text-white"
        >
          <Copy className="h-4 w-4" />
        </button>

        {onEdit && (
          <button
            type="button"
            onClick={(e) => stopAndRun(e, onEdit)}
            aria-label={`Edit ${title}`}
            title="Edit"
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-600 transition-all duration-150 hover:border-violet-300 hover:text-zinc-900 active:scale-95 sm:h-11 sm:w-11 dark:border-violet-400/20 dark:bg-[#151026] dark:text-zinc-300 dark:hover:border-violet-400/45 dark:hover:text-white"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}

        {onDelete && (
          <button
            type="button"
            onClick={(e) => stopAndRun(e, onDelete)}
            aria-label={`Delete ${title}`}
            title="Delete"
            className="flex h-10 w-10 items-center justify-center rounded-2xl border border-red-300 bg-red-50/70 text-red-600 transition-all duration-150 hover:bg-red-100 active:scale-95 sm:h-11 sm:w-11 dark:border-red-500/55 dark:bg-[#1E1020] dark:text-red-400 dark:hover:bg-red-500/20"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </motion.div>
  );
}
