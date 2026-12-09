import React from 'react';
import { FolderOpen, Plus } from 'lucide-react';
import { cn } from '../lib/utils';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  className?: string;
  render: (item: T) => React.ReactNode;
}

interface DataTableProps<T extends { id: string }> {
  items: T[];
  columns: DataTableColumn<T>[];
  renderMobileCard: (item: T) => React.ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
}

export function DataTable<T extends { id: string }>({
  items,
  columns,
  renderMobileCard,
  emptyTitle,
  emptyDescription,
  emptyActionLabel,
  onEmptyAction,
  hasActiveFilters,
  onResetFilters,
}: DataTableProps<T>) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-violet-500/20 dark:bg-[#130F23]">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-violet-500/25 dark:bg-[#1C1633] dark:text-violet-300">
          <FolderOpen className="h-5 w-5" />
        </div>
        <h3 className="font-display mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
          {hasActiveFilters ? 'No matching records found' : emptyTitle}
        </h3>
        <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
          {hasActiveFilters
            ? 'Try adjusting your search term or clearing the active category filter.'
            : emptyDescription}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          {hasActiveFilters && onResetFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#1A1430] dark:text-zinc-200"
            >
              Clear Search &amp; Filters
            </button>
          ) : (
            emptyActionLabel &&
            onEmptyAction && (
              <button
                type="button"
                onClick={onEmptyAction}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
              >
                <Plus className="h-4 w-4" />
                <span>{emptyActionLabel}</span>
              </button>
            )
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-2xl border border-zinc-200 bg-white md:block dark:border-violet-500/20 dark:bg-[#130F23]">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50/70 dark:border-violet-500/15 dark:bg-[#0D0A1A]/80">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={cn(
                      'px-4 py-3 text-xs font-semibold text-zinc-500 whitespace-nowrap dark:text-zinc-400',
                      col.align === 'right' && 'text-right',
                      col.className
                    )}
                  >
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-violet-500/15">
              {items.map((item) => (
                <tr
                  key={item.id}
                  className="transition-colors duration-100 hover:bg-zinc-50/80 dark:hover:bg-violet-500/10"
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={cn(
                        'px-4 py-3.5 align-middle text-zinc-800 dark:text-zinc-200',
                        col.align === 'right' && 'text-right',
                        col.className
                      )}
                    >
                      {col.render(item)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="space-y-3 md:hidden">
        {items.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-violet-500/20 dark:bg-[#130F23]"
          >
            {renderMobileCard(item)}
          </div>
        ))}
      </div>
    </>
  );
}
