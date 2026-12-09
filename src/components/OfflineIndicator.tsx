import { AnimatePresence, motion } from 'motion/react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/usePWAInstall';
import { cn } from '../lib/utils';

interface OfflineIndicatorProps {
  hasBottomNav?: boolean;
}

export function OfflineIndicator({ hasBottomNav = false }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  return (
    <AnimatePresence>
      {!isOnline && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          role="status"
          className={cn(
            'fixed left-4 z-40 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 shadow-md dark:border-amber-800 dark:bg-amber-950/90 dark:text-amber-200',
            hasBottomNav
              ? 'bottom-[calc(4.75rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]'
              : 'bottom-[calc(1rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))]'
          )}
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>Offline Mode — Running locally</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
