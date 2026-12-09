import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '../lib/utils';

interface StatCardProps {
  label: string;
  value: number;
  helperText?: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick?: () => void;
  emphasized?: boolean;
}

export function StatCard({
  label,
  value,
  helperText,
  icon: Icon,
  onClick,
  emphasized = false,
}: StatCardProps) {
  const baseClass = cn(
    'group flex w-full flex-col justify-between rounded-xl border p-5 text-left transition-colors duration-150',
    emphasized
      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
      : 'border-zinc-200 bg-white text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100',
    onClick &&
      (emphasized
        ? 'hover:bg-zinc-800 dark:hover:bg-zinc-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100'
        : 'hover:border-zinc-300 hover:bg-zinc-50/70 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 dark:focus-visible:ring-zinc-100')
  );

  const content = (
    <>
      <div className="flex items-center justify-between gap-3">
        <span
          className={cn(
            'text-sm font-medium',
            emphasized
              ? 'text-zinc-300 dark:text-zinc-600'
              : 'text-zinc-600 dark:text-zinc-400'
          )}
        >
          {label}
        </span>
        <span
          className={cn(
            'flex h-8 w-8 items-center justify-center rounded-lg border',
            emphasized
              ? 'border-zinc-700 bg-zinc-800 text-zinc-100 dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-900'
              : 'border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-300'
          )}
        >
          <Icon className="h-4 w-4" />
        </span>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <span className="font-display text-3xl font-semibold tracking-tight tabular-nums">
          {value}
        </span>
        {helperText && (
          <span
            className={cn(
              'flex items-center gap-1 text-xs',
              emphasized
                ? 'text-zinc-300 dark:text-zinc-600'
                : 'text-zinc-500 dark:text-zinc-400'
            )}
          >
            <span>{helperText}</span>
            {onClick && (
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            )}
          </span>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
