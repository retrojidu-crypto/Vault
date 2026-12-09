import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../lib/utils';

interface FieldWrapperProps {
  label: string;
  htmlFor: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}

export function FieldWrapper({
  label,
  htmlFor,
  error,
  hint,
  children,
}: FieldWrapperProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-xs text-red-600 dark:text-red-400">{error}</p>
      ) : hint ? (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{hint}</p>
      ) : null}
    </div>
  );
}

export const inputBaseClass =
  'h-11 w-full rounded-xl border border-zinc-200 bg-white px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/25 dark:bg-[#0E0A1C] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-violet-400';

export const textareaBaseClass =
  'w-full rounded-xl border border-zinc-200 bg-white p-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/25 dark:bg-[#0E0A1C] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-violet-400';

interface SecretInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  mono?: boolean;
}

export function SecretInput({ id, mono = true, className, ...props }: SecretInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        type={visible ? 'text' : 'password'}
        className={cn(inputBaseClass, 'pr-11', mono && 'font-mono', className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Hide value' : 'Show value'}
        className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-violet-500/20 dark:hover:text-zinc-200"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

interface DetailRowProps {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  actions?: React.ReactNode;
}

export function DetailRow({ label, value, mono = false, actions }: DetailRowProps) {
  return (
    <div className="flex flex-col gap-1 border-b border-zinc-100 py-3 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4 dark:border-violet-500/15">
      <span className="shrink-0 text-xs font-medium text-zinc-500 sm:pt-0.5 dark:text-zinc-400">
        {label}
      </span>
      <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-end">
        <div
          data-selectable="true"
          className={cn(
            'min-w-0 break-words text-sm text-zinc-900 sm:text-right dark:text-zinc-100',
            mono && 'font-mono tabular-nums break-all'
          )}
        >
          {value || <span className="text-zinc-400 dark:text-zinc-500">—</span>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
    </div>
  );
}
