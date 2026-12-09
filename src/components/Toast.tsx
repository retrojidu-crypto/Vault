import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { ToastMessage } from '../lib/types';
import { cn } from '../lib/utils';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
  hasBottomNav?: boolean;
}

export function ToastContainer({ toasts, onDismiss, hasBottomNav = false }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className={cn(
        'pointer-events-none fixed right-4 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:right-6',
        hasBottomNav
          ? 'bottom-[calc(4.75rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]'
          : 'bottom-[calc(1.25rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]'
      )}
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : Info;

          return (
            <motion.div
              key={toast.id}
              layout
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                'pointer-events-auto flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-xl dark:bg-[#161129]',
                toast.type === 'success' && 'border-emerald-200 dark:border-emerald-800/60',
                toast.type === 'error' && 'border-red-200 dark:border-red-800/60',
                toast.type === 'info' && 'border-zinc-200 dark:border-violet-500/25'
              )}
            >
              <Icon
                className={cn(
                  'mt-0.5 h-4 w-4 shrink-0',
                  toast.type === 'success' && 'text-emerald-600 dark:text-emerald-400',
                  toast.type === 'error' && 'text-red-600 dark:text-red-400',
                  toast.type === 'info' && 'text-violet-600 dark:text-violet-300'
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-violet-500/15 dark:hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
