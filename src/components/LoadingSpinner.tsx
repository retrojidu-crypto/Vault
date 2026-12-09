import { cn } from '../lib/utils';

interface LoadingSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
}

export function LoadingSpinner({
  size = 'md',
  label,
  className,
}: LoadingSpinnerProps) {
  const sizeClass =
    size === 'sm'
      ? 'h-4 w-4 border-2'
      : size === 'lg'
        ? 'h-9 w-9 border-[3px]'
        : 'h-6 w-6 border-2';

  return (
    <div className={cn('inline-flex items-center justify-center gap-2.5', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'inline-block animate-spin rounded-full border-violet-400/25 border-t-violet-500 dark:border-violet-400/20 dark:border-t-violet-400',
          sizeClass
        )}
      />
      {label && (
        <span className="text-sm font-medium text-zinc-700 dark:text-zinc-200">{label}</span>
      )}
    </div>
  );
}
