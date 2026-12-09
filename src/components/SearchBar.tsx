import React from 'react';
import { ArrowUpDown, Search, X } from 'lucide-react';
import { CustomSelect } from './CustomSelect';

export interface FilterOption {
  label: string;
  value: string;
}

export interface SortOption {
  label: string;
  value: string;
}

interface SearchBarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filterLabel?: string;
  filterValue?: string;
  filterOptions?: FilterOption[];
  onFilterChange?: (value: string) => void;
  sortValue?: string;
  sortOptions?: SortOption[];
  onSortChange?: (value: string) => void;
  rightSlot?: React.ReactNode;
}

export function SearchBar({
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  filterLabel = 'Category',
  filterValue = 'all',
  filterOptions,
  onFilterChange,
  sortValue = 'newest',
  sortOptions,
  onSortChange,
  rightSlot,
}: SearchBarProps) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white/90 p-3.5 backdrop-blur-sm sm:flex-row sm:flex-wrap sm:items-center sm:justify-between dark:border-violet-500/20 dark:bg-[#130F23]/90">
      <div className="relative min-w-0 flex-1 sm:min-w-[220px]">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-violet-300/60" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={searchPlaceholder}
          aria-label={searchPlaceholder}
          className="h-11 w-full rounded-xl border border-zinc-200 bg-zinc-50/70 pr-9 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:bg-white focus:outline-none dark:border-violet-500/20 dark:bg-[#0D0A19] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-violet-400"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 dark:hover:bg-violet-500/20 dark:hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        {filterOptions && onFilterChange && (
          <div className="min-w-[125px] flex-1 sm:flex-none">
            <CustomSelect
              value={filterValue}
              options={filterOptions}
              onChange={onFilterChange}
              ariaLabel={`Filter by ${filterLabel}`}
            />
          </div>
        )}

        {sortOptions && onSortChange && (
          <div className="flex min-w-[135px] flex-1 items-center gap-2 sm:flex-none">
            <ArrowUpDown className="hidden h-3.5 w-3.5 shrink-0 text-zinc-400 sm:block dark:text-violet-300/60" />
            <CustomSelect
              value={sortValue}
              options={sortOptions}
              onChange={onSortChange}
              ariaLabel="Sort records"
              className="w-full"
            />
          </div>
        )}

        {rightSlot}
      </div>
    </div>
  );
}
