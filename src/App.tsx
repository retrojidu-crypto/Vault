import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { AnimatePresence, motion } from 'motion/react';
import { BanksPage } from './app/banks/BanksPage';
import { CustomCategoryPage } from './app/custom/CustomCategoryPage';
import { DashboardPage } from './app/dashboard/DashboardPage';
import { NotesPage } from './app/notes/NotesPage';
import { PasswordsPage } from './app/passwords/PasswordsPage';
import { PinnedPage } from './app/pinned/PinnedPage';
import { SearchPage } from './app/search/SearchPage';
import { SecretCodesPage } from './app/secret-codes/SecretCodesPage';
import { SettingsPage } from './app/settings/SettingsPage';
import { SocialAccountsPage } from './app/social-accounts/SocialAccountsPage';
import { BottomNav } from './components/BottomNav';
import { CustomCategoryModal } from './components/CustomCategoryModal';
import { Header } from './components/Header';
import { LoadingSpinner } from './components/LoadingSpinner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ToastContainer } from './components/Toast';
import { VaultLockScreen } from './components/VaultLockScreen';
import { consumeTopBackHandler } from './lib/back-stack';
import { decryptVaultEnvelope, encryptVaultPayload } from './lib/crypto';
import { resetLockoutState } from './lib/lockout';
import {
  hasEncryptedVault,
  purgeLegacyLocalStorage,
  readEncryptedEnvelope,
  readLegacyLocalStorageSnapshot,
  wipeEncryptedVault,
  writeEncryptedEnvelope,
} from './lib/private-storage';
import {
  buildActivityEntry,
  createEmptyVaultSnapshot,
  getStoredTheme,
  normalizeVaultSnapshot,
  saveStoredTheme,
} from './lib/storage';
import type {
  ActivityAction,
  AutoLockMinutes,
  BankRecord,
  CollectionKey,
  CustomCategory,
  CustomCategoryIcon,
  CustomRecord,
  NoteRecord,
  PasswordRecord,
  SecretCodeRecord,
  SocialAccountRecord,
  ThemeMode,
  ToastMessage,
  VaultRoute,
  VaultStateSnapshot,
} from './lib/types';
import { generateId } from './lib/utils';

const VALID_ROUTES: string[] = [
  'dashboard',
  'search',
  'pinned',
  'banks',
  'passwords',
  'social-accounts',
  'secret-codes',
  'notes',
  'settings',
];

function isValidRoute(segment: string): segment is VaultRoute {
  return VALID_ROUTES.includes(segment) || segment.startsWith('custom:');
}

function parseRouteFromLocation(): VaultRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const hashSegment = window.location.hash.replace(/^#\/?/, '').trim();
  if (isValidRoute(hashSegment)) return hashSegment;

  const pathSegment = window.location.pathname.replace(/^\/+/, '').split('/')[0];
  if (isValidRoute(pathSegment)) return pathSegment;

  return 'dashboard';
}

const ROUTE_PRIMARY_ACTION: Partial<Record<VaultRoute, string>> = {
  banks: 'Add Bank Detail',
  passwords: 'Add Password',
  'social-accounts': 'Add Social Account',
  'secret-codes': 'Add Secret Code',
  notes: 'Add Private Note',
};

type BootState = 'loading' | 'setup' | 'locked' | 'unlocked';
type CategoryRoute = Exclude<VaultRoute, 'dashboard' | 'settings' | 'search' | 'pinned'>;

export default function App() {
  const [bootState, setBootState] = useState<BootState>('loading');
  const [legacySnapshot, setLegacySnapshot] = useState<VaultStateSnapshot | null>(null);
  const [activeRoute, setActiveRoute] = useState<VaultRoute>(() => parseRouteFromLocation());
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [createCategoryModalOpen, setCreateCategoryModalOpen] = useState(false);

  const [vault, setVault] = useState<VaultStateSnapshot | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => getStoredTheme());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [createTriggers, setCreateTriggers] = useState<Record<string, number>>({});

  // Master PIN kept strictly in memory only while unlocked
  const masterPasswordRef = useRef<string | null>(null);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const routeHistoryRef = useRef<VaultRoute[]>([]);
  const lastExitAttemptRef = useRef<number>(0);
  const suspendBackgroundLockRef = useRef<boolean>(false);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveStoredTheme(theme);

    const statusColor = theme === 'dark' ? '#080510' : '#f7f5fc';
    document.body.style.backgroundColor = statusColor;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', statusColor);
    }

    if (Capacitor.isNativePlatform()) {
      void SystemBars.setStyle({
        style: theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
      }).catch(() => {});
    }
  }, [theme]);

  useEffect(() => {
    let active = true;
    async function bootstrap() {
      const exists = await hasEncryptedVault();
      if (!active) return;
      if (exists) {
        setBootState('locked');
      } else {
        const legacy = readLegacyLocalStorageSnapshot();
        setLegacySnapshot(legacy);
        setBootState('setup');
      }
    }
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      setActiveRoute(parseRouteFromLocation());
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (bootState === 'unlocked' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeRoute, bootState]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev, { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const navigate = useCallback(
    (route: VaultRoute) => {
      setActiveRoute((current) => {
        if (current !== route) {
          if (route === 'dashboard') {
            routeHistoryRef.current = [];
          } else {
            routeHistoryRef.current.push(current);
          }
        }
        return route;
      });

      if (typeof window !== 'undefined') {
        const targetHash = `#/${route}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
    },
    []
  );

  const handleBackNavigation = useCallback((): boolean => {
    // 1. Close topmost open modal, confirm dialog, quick-add sheet, or mobile drawer
    if (consumeTopBackHandler()) {
      return true;
    }

    // 2. If unlocked and not on dashboard, step back in route history
    if (bootState === 'unlocked' && activeRoute !== 'dashboard') {
      const previous = routeHistoryRef.current.pop() ?? 'dashboard';
      setActiveRoute(previous);
      if (typeof window !== 'undefined') {
        const targetHash = `#/${previous}`;
        if (window.location.hash !== targetHash) {
          window.location.hash = targetHash;
        }
      }
      return true;
    }

    return false;
  }, [bootState, activeRoute]);

  // Native Android back gesture / hardware back button interception
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const listenerPromise = CapacitorApp.addListener('backButton', () => {
      if (handleBackNavigation()) {
        return;
      }

      const now = Date.now();
      if (now - lastExitAttemptRef.current < 2000) {
        void CapacitorApp.exitApp();
      } else {
        lastExitAttemptRef.current = now;
        notify('info', 'Press back again to exit');
      }
    });

    return () => {
      void listenerPromise.then((handle) => handle.remove());
    };
  }, [handleBackNavigation, notify]);

  const persistSnapshotEncrypted = useCallback(
    (snapshot: VaultStateSnapshot, passwordOverride?: string): Promise<void> => {
      const password = passwordOverride ?? masterPasswordRef.current;
      if (!password) return Promise.resolve();

      const task = writeQueueRef.current.then(async () => {
        const envelope = await encryptVaultPayload(snapshot, password);
        await writeEncryptedEnvelope(envelope);
      });
      writeQueueRef.current = task.catch((err) => {
        console.error('Encrypted write failed:', err);
      });
      return task;
    },
    []
  );

  const lockVault = useCallback(
    (reason?: string) => {
      masterPasswordRef.current = null;
      setVault(null);
      setQuickAddOpen(false);
      routeHistoryRef.current = [];
      setBootState('locked');
      if (reason) {
        notify('info', 'Vault locked', reason);
      }
    },
    [notify]
  );

  // Auto-lock inactivity timer
  const autoLockMinutes: AutoLockMinutes = vault?.preferences?.autoLockMinutes ?? 5;

  useEffect(() => {
    if (bootState !== 'unlocked' || autoLockMinutes === 0) return;

    let timerId = window.setTimeout(
      () => lockVault(`Locked automatically after ${autoLockMinutes} min of inactivity.`),
      autoLockMinutes * 60_000
    );

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(
        () => lockVault(`Locked automatically after ${autoLockMinutes} min of inactivity.`),
        autoLockMinutes * 60_000
      );
    };

    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));

    return () => {
      window.clearTimeout(timerId);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [bootState, autoLockMinutes, lockVault]);

  const lockOnBackground = vault?.preferences?.lockOnBackground ?? true;

  const setBackgroundLockSuspended = useCallback((suspended: boolean) => {
    suspendBackgroundLockRef.current = suspended;
  }, []);

  useEffect(() => {
    if (bootState !== 'unlocked' || !lockOnBackground) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && !suspendBackgroundLockRef.current) {
        lockVault('Locked when app moved to background.');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    const listenerPromise = Capacitor.isNativePlatform()
      ? CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (!isActive && !suspendBackgroundLockRef.current) {
            lockVault('Locked when app moved to background.');
          }
        })
      : null;

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (listenerPromise) {
        void listenerPromise.then((handle) => handle.remove());
      }
    };
  }, [bootState, lockOnBackground, lockVault]);

  const handleCreateVault = useCallback(
    async (password: string) => {
      let initialSnapshot: VaultStateSnapshot;
      if (legacySnapshot) {
        initialSnapshot = normalizeVaultSnapshot({
          ...legacySnapshot,
          activity: [
            buildActivityEntry('imported', 'system', 'Migrated existing records into AES-256 vault'),
            ...legacySnapshot.activity,
          ].slice(0, 30),
          preferences: {
            theme,
            autoLockMinutes: 5,
            lockOnBackground: true,
          },
        });
      } else {
        initialSnapshot = createEmptyVaultSnapshot(theme);
      }

      await persistSnapshotEncrypted(initialSnapshot, password);
      purgeLegacyLocalStorage();
      setLegacySnapshot(null);

      masterPasswordRef.current = password;
      setVault(initialSnapshot);
      setActiveRoute('dashboard');
      if (typeof window !== 'undefined' && window.location.hash !== '#/dashboard') {
        window.location.hash = '#/dashboard';
      }
      setBootState('unlocked');
      notify(
        'success',
        'Encrypted vault created',
        'Stored locally in private device storage.'
      );
    },
    [legacySnapshot, persistSnapshotEncrypted, theme, notify]
  );

  const handleUnlockVault = useCallback(
    async (password: string) => {
      const envelope = await readEncryptedEnvelope();
      if (!envelope) {
        setBootState('setup');
        return;
      }
      const decrypted = normalizeVaultSnapshot(await decryptVaultEnvelope(envelope, password));
      const unlockedSnapshot: VaultStateSnapshot = {
        ...decrypted,
        activity: [
          buildActivityEntry('unlocked', 'system', 'Vault unlocked'),
          ...decrypted.activity,
        ].slice(0, 30),
        preferences: decrypted.preferences ?? { theme, autoLockMinutes: 5, lockOnBackground: true },
      };

      masterPasswordRef.current = password;
      if (unlockedSnapshot.preferences?.theme) {
        setTheme(unlockedSnapshot.preferences.theme);
      }
      setVault(unlockedSnapshot);
      setBootState('unlocked');
      void persistSnapshotEncrypted(unlockedSnapshot, password);
    },
    [persistSnapshotEncrypted, theme]
  );

  const handleRestoreFromLockScreen = useCallback(
    async (snapshot: VaultStateSnapshot, password: string, formatLabel = '.vault backup') => {
      const normalized = normalizeVaultSnapshot(snapshot);
      const restored: VaultStateSnapshot = {
        ...normalized,
        activity: [
          buildActivityEntry('imported', 'system', `Restored vault from ${formatLabel}`),
          ...normalized.activity,
        ].slice(0, 30),
        preferences: normalized.preferences ?? { theme, autoLockMinutes: 5, lockOnBackground: true },
      };

      await persistSnapshotEncrypted(restored, password);
      purgeLegacyLocalStorage();
      setLegacySnapshot(null);

      masterPasswordRef.current = password;
      if (restored.preferences?.theme) {
        setTheme(restored.preferences.theme);
      }
      setVault(restored);
      setActiveRoute('dashboard');
      if (typeof window !== 'undefined' && window.location.hash !== '#/dashboard') {
        window.location.hash = '#/dashboard';
      }
      setBootState('unlocked');
      notify('success', 'Backup restored', 'Your encrypted vault is unlocked.');
    },
    [persistSnapshotEncrypted, theme, notify]
  );

  const handleWipeVault = useCallback(async () => {
    await wipeEncryptedVault();
    resetLockoutState();
    masterPasswordRef.current = null;
    setVault(null);
    setLegacySnapshot(null);
    setBootState('setup');
    notify('info', 'Vault wiped', 'Create a new 6-digit PIN to initialize a fresh vault.');
  }, [notify]);

  const mutateVault = useCallback(
    (
      updater: (prev: VaultStateSnapshot) => VaultStateSnapshot,
      activity?: { action: ActivityAction; collection: CollectionKey | 'system'; label: string }
    ) => {
      setVault((prev) => {
        if (!prev) return prev;
        const base = updater(prev);
        const next: VaultStateSnapshot = activity
          ? {
              ...base,
              activity: [
                buildActivityEntry(activity.action, activity.collection, activity.label),
                ...base.activity,
              ].slice(0, 30),
            }
          : base;
        void persistSnapshotEncrypted(next);
        return next;
      });
    },
    [persistSnapshotEncrypted]
  );

  const handleTogglePin = useCallback(
    (collection: CollectionKey, id: string, label: string) => {
      let nextPinnedState = false;
      setVault((prev) => {
        if (!prev) return prev;
        const toggleItem = <T extends { id: string; pinned?: boolean }>(arr: T[]): T[] =>
          arr.map((item) => {
            if (item.id !== id) return item;
            nextPinnedState = !item.pinned;
            return { ...item, pinned: nextPinnedState };
          });

        const updated: VaultStateSnapshot = {
          ...prev,
          banks: collection === 'banks' ? toggleItem(prev.banks) : prev.banks,
          passwords: collection === 'passwords' ? toggleItem(prev.passwords) : prev.passwords,
          socialAccounts:
            collection === 'socialAccounts'
              ? toggleItem(prev.socialAccounts)
              : prev.socialAccounts,
          secretCodes:
            collection === 'secretCodes' ? toggleItem(prev.secretCodes) : prev.secretCodes,
          notes: collection === 'notes' ? toggleItem(prev.notes) : prev.notes,
          customRecords:
            collection === 'customRecords'
              ? toggleItem(prev.customRecords ?? [])
              : prev.customRecords ?? [],
        };

        const withActivity: VaultStateSnapshot = {
          ...updated,
          activity: [
            buildActivityEntry(nextPinnedState ? 'pinned' : 'unpinned', collection, label),
            ...updated.activity,
          ].slice(0, 30),
        };
        void persistSnapshotEncrypted(withActivity);
        return withActivity;
      });

      notify('info', nextPinnedState ? 'Pinned to quick access' : 'Unpinned', label);
    },
    [persistSnapshotEncrypted, notify]
  );

  const handleDeleteRecord = useCallback(
    (collection: CollectionKey, id: string, label: string) => {
      mutateVault(
        (prev) => ({
          ...prev,
          banks: collection === 'banks' ? prev.banks.filter((b) => b.id !== id) : prev.banks,
          passwords:
            collection === 'passwords' ? prev.passwords.filter((p) => p.id !== id) : prev.passwords,
          socialAccounts:
            collection === 'socialAccounts'
              ? prev.socialAccounts.filter((s) => s.id !== id)
              : prev.socialAccounts,
          secretCodes:
            collection === 'secretCodes'
              ? prev.secretCodes.filter((c) => c.id !== id)
              : prev.secretCodes,
          notes: collection === 'notes' ? prev.notes.filter((n) => n.id !== id) : prev.notes,
          customRecords:
            collection === 'customRecords'
              ? (prev.customRecords ?? []).filter((r) => r.id !== id)
              : prev.customRecords ?? [],
        }),
        { action: 'deleted', collection, label }
      );
    },
    [mutateVault]
  );

  const triggerCreateOnRoute = useCallback(
    (route: CategoryRoute) => {
      navigate(route);
      setCreateTriggers((prev) => ({
        ...prev,
        [route]: (prev[route] ?? 0) + 1,
      }));
    },
    [navigate]
  );

  const handleThemeChange = useCallback(
    (nextTheme: ThemeMode) => {
      setTheme(nextTheme);
      mutateVault((prev) => ({
        ...prev,
        preferences: {
          autoLockMinutes: prev.preferences?.autoLockMinutes ?? 5,
          lockOnBackground: prev.preferences?.lockOnBackground ?? true,
          theme: nextTheme,
        },
      }));
    },
    [mutateVault]
  );

  const handleAutoLockChange = useCallback(
    (minutes: AutoLockMinutes) => {
      mutateVault((prev) => ({
        ...prev,
        preferences: {
          theme: prev.preferences?.theme ?? theme,
          lockOnBackground: prev.preferences?.lockOnBackground ?? true,
          autoLockMinutes: minutes,
        },
      }));
    },
    [mutateVault, theme]
  );

  const handleLockOnBackgroundChange = useCallback(
    (enabled: boolean) => {
      mutateVault((prev) => ({
        ...prev,
        preferences: {
          theme: prev.preferences?.theme ?? theme,
          autoLockMinutes: prev.preferences?.autoLockMinutes ?? 5,
          lockOnBackground: enabled,
        },
      }));
    },
    [mutateVault, theme]
  );

  const handleVerifyMasterPassword = useCallback((candidate: string): boolean => {
    return Boolean(masterPasswordRef.current) && candidate === masterPasswordRef.current;
  }, []);

  const handleChangeMasterPassword = useCallback(
    async (_currentPassword: string, newPassword: string) => {
      if (!vault) return;
      const updatedSnapshot: VaultStateSnapshot = {
        ...vault,
        activity: [
          buildActivityEntry('updated', 'system', 'Updated Vault PIN'),
          ...vault.activity,
        ].slice(0, 30),
      };
      await persistSnapshotEncrypted(updatedSnapshot, newPassword);
      masterPasswordRef.current = newPassword;
      setVault(updatedSnapshot);
    },
    [vault, persistSnapshotEncrypted]
  );

  const handleCreateCustomCategory = useCallback(
    (name: string, icon: CustomCategoryIcon) => {
      const now = new Date().toISOString();
      const newCategory: CustomCategory = {
        id: generateId('cat'),
        name,
        icon,
        createdAt: now,
      };
      mutateVault(
        (prev) => ({
          ...prev,
          customCategories: [...(prev.customCategories ?? []), newCategory],
        }),
        { action: 'created', collection: 'customRecords', label: `Category: ${name}` }
      );
      setCreateCategoryModalOpen(false);
      navigate(`custom:${newCategory.id}`);
      notify('success', 'Category created', `${name} added to your vault.`);
    },
    [mutateVault, navigate, notify]
  );

  const handleRenameCustomCategory = useCallback(
    (categoryId: string, name: string, icon: CustomCategoryIcon) => {
      mutateVault(
        (prev) => ({
          ...prev,
          customCategories: (prev.customCategories ?? []).map((c) =>
            c.id === categoryId ? { ...c, name, icon } : c
          ),
        }),
        { action: 'updated', collection: 'customRecords', label: `Category: ${name}` }
      );
    },
    [mutateVault]
  );

  const handleDeleteCustomCategory = useCallback(
    (categoryId: string, name: string) => {
      mutateVault(
        (prev) => ({
          ...prev,
          customCategories: (prev.customCategories ?? []).filter((c) => c.id !== categoryId),
          customRecords: (prev.customRecords ?? []).filter((r) => r.categoryId !== categoryId),
        }),
        { action: 'deleted', collection: 'customRecords', label: `Category: ${name}` }
      );
      navigate('dashboard');
      notify('info', 'Category deleted', `${name} removed.`);
    },
    [mutateVault, navigate, notify]
  );

  const handleImportSnapshot = useCallback(
    async (imported: VaultStateSnapshot, label: string) => {
      const normalized = normalizeVaultSnapshot(imported);
      const next: VaultStateSnapshot = {
        ...normalized,
        activity: [
          buildActivityEntry('imported', 'system', `Restored ${label}`),
          ...normalized.activity,
        ].slice(0, 30),
        preferences: normalized.preferences ?? {
          theme,
          autoLockMinutes,
          lockOnBackground,
        },
      };
      await persistSnapshotEncrypted(next);
      setVault(next);
    },
    [persistSnapshotEncrypted, theme, autoLockMinutes, lockOnBackground]
  );

  const handleClearAllRecords = useCallback(() => {
    const empty = createEmptyVaultSnapshot(theme);
    empty.preferences = { theme, autoLockMinutes, lockOnBackground };
    empty.activity = [buildActivityEntry('cleared', 'system', 'All vault collections cleared')];
    setVault(empty);
    void persistSnapshotEncrypted(empty);
  }, [theme, autoLockMinutes, lockOnBackground, persistSnapshotEncrypted]);

  const legacyCount = legacySnapshot
    ? legacySnapshot.banks.length +
      legacySnapshot.passwords.length +
      legacySnapshot.socialAccounts.length +
      legacySnapshot.secretCodes.length +
      legacySnapshot.notes.length
    : 0;

  if (bootState === 'loading') {
    return (
      <div className="vault-ambient-bg pt-safe pb-safe flex min-h-dvh items-center justify-center">
        <LoadingSpinner size="lg" label="Initializing encrypted vault..." />
      </div>
    );
  }

  if (bootState === 'setup' || bootState === 'locked' || !vault) {
    return (
      <AnimatePresence mode="wait">
        <motion.div
          key={bootState}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          <VaultLockScreen
            mode={bootState === 'setup' ? 'setup' : 'unlock'}
            legacyRecordCount={legacyCount}
            onCreateVault={handleCreateVault}
            onUnlockVault={handleUnlockVault}
            onRestoreBackup={handleRestoreFromLockScreen}
            onWipeVault={handleWipeVault}
          />
          <OfflineIndicator />
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        </motion.div>
      </AnimatePresence>
    );
  }

  const customCategories = vault.customCategories ?? [];
  const customRecords = vault.customRecords ?? [];
  const activeCustomCategory = activeRoute.startsWith('custom:')
    ? customCategories.find((c) => `custom:${c.id}` === activeRoute) ?? null
    : null;

  const pinnedCount =
    vault.banks.filter((b) => b.pinned).length +
    vault.passwords.filter((p) => p.pinned).length +
    vault.socialAccounts.filter((s) => s.pinned).length +
    vault.secretCodes.filter((c) => c.pinned).length +
    vault.notes.filter((n) => n.pinned).length +
    customRecords.filter((r) => r.pinned).length;

  const primaryActionLabel = activeCustomCategory
    ? 'Add Entry'
    : ROUTE_PRIMARY_ACTION[activeRoute];
  const handleHeaderPrimaryAction =
    activeCustomCategory ||
    activeRoute === 'banks' ||
    activeRoute === 'passwords' ||
    activeRoute === 'social-accounts' ||
    activeRoute === 'secret-codes' ||
    activeRoute === 'notes'
      ? () => triggerCreateOnRoute(activeRoute as CategoryRoute)
      : undefined;

  const isHomePage =
    activeRoute === 'dashboard' ||
    (activeRoute.startsWith('custom:') && !activeCustomCategory);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="vault-ambient-bg flex min-h-dvh flex-col overflow-x-hidden text-zinc-900 dark:text-zinc-100"
    >
      {!isHomePage && (
        <Header
          activeRoute={activeRoute}
          customTitle={activeCustomCategory?.name}
          onBack={() => void handleBackNavigation()}
          primaryActionLabel={primaryActionLabel}
          onPrimaryAction={handleHeaderPrimaryAction}
        />
      )}

      <main
        className={`mx-auto w-full max-w-3xl flex-1 px-4 py-5 pb-[calc(6rem+var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] sm:px-6 ${
          isHomePage ? 'pt-safe' : ''
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeRoute}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {isHomePage && <DashboardPage vault={vault} onNavigate={navigate} />}

              {activeRoute === 'search' && (
                <SearchPage
                  vault={vault}
                  onNavigate={navigate}
                  onTogglePin={handleTogglePin}
                  onDeleteRecord={handleDeleteRecord}
                  onLogCopy={(collection, label) =>
                    mutateVault((prev) => prev, { action: 'copied', collection, label })
                  }
                  onNotify={notify}
                />
              )}

              {activeRoute === 'pinned' && (
                <PinnedPage
                  vault={vault}
                  onNavigate={navigate}
                  onTogglePin={handleTogglePin}
                  onDeleteRecord={handleDeleteRecord}
                  onLogCopy={(collection, label) =>
                    mutateVault((prev) => prev, { action: 'copied', collection, label })
                  }
                  onNotify={notify}
                />
              )}

              {activeRoute === 'banks' && (
                <BanksPage
                  records={vault.banks}
                  onCreate={(record: BankRecord, label: string) =>
                    mutateVault(
                      (prev) => ({ ...prev, banks: [record, ...prev.banks] }),
                      { action: 'created', collection: 'banks', label }
                    )
                  }
                  onUpdate={(record: BankRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        banks: prev.banks.map((b) => (b.id === record.id ? record : b)),
                      }),
                      { action: 'updated', collection: 'banks', label }
                    )
                  }
                  onDelete={(id: string, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        banks: prev.banks.filter((b) => b.id !== id),
                      }),
                      { action: 'deleted', collection: 'banks', label }
                    )
                  }
                  onTogglePin={(id, label) => handleTogglePin('banks', id, label)}
                  onLogCopy={(label) =>
                    mutateVault((prev) => prev, {
                      action: 'copied',
                      collection: 'banks',
                      label,
                    })
                  }
                  onNotify={notify}
                  openCreateTrigger={createTriggers.banks}
                />
              )}

              {activeRoute === 'passwords' && (
                <PasswordsPage
                  records={vault.passwords}
                  onCreate={(record: PasswordRecord, label: string) =>
                    mutateVault(
                      (prev) => ({ ...prev, passwords: [record, ...prev.passwords] }),
                      { action: 'created', collection: 'passwords', label }
                    )
                  }
                  onUpdate={(record: PasswordRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        passwords: prev.passwords.map((p) => (p.id === record.id ? record : p)),
                      }),
                      { action: 'updated', collection: 'passwords', label }
                    )
                  }
                  onDelete={(id: string, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        passwords: prev.passwords.filter((p) => p.id !== id),
                      }),
                      { action: 'deleted', collection: 'passwords', label }
                    )
                  }
                  onTogglePin={(id, label) => handleTogglePin('passwords', id, label)}
                  onLogCopy={(label) =>
                    mutateVault((prev) => prev, {
                      action: 'copied',
                      collection: 'passwords',
                      label,
                    })
                  }
                  onNotify={notify}
                  openCreateTrigger={createTriggers.passwords}
                />
              )}

              {activeRoute === 'social-accounts' && (
                <SocialAccountsPage
                  records={vault.socialAccounts}
                  onCreate={(record: SocialAccountRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        socialAccounts: [record, ...prev.socialAccounts],
                      }),
                      { action: 'created', collection: 'socialAccounts', label }
                    )
                  }
                  onUpdate={(record: SocialAccountRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        socialAccounts: prev.socialAccounts.map((s) =>
                          s.id === record.id ? record : s
                        ),
                      }),
                      { action: 'updated', collection: 'socialAccounts', label }
                    )
                  }
                  onDelete={(id: string, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        socialAccounts: prev.socialAccounts.filter((s) => s.id !== id),
                      }),
                      { action: 'deleted', collection: 'socialAccounts', label }
                    )
                  }
                  onTogglePin={(id, label) => handleTogglePin('socialAccounts', id, label)}
                  onLogCopy={(label) =>
                    mutateVault((prev) => prev, {
                      action: 'copied',
                      collection: 'socialAccounts',
                      label,
                    })
                  }
                  onNotify={notify}
                  openCreateTrigger={createTriggers['social-accounts']}
                />
              )}

              {activeRoute === 'secret-codes' && (
                <SecretCodesPage
                  records={vault.secretCodes}
                  onCreate={(record: SecretCodeRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        secretCodes: [record, ...prev.secretCodes],
                      }),
                      { action: 'created', collection: 'secretCodes', label }
                    )
                  }
                  onUpdate={(record: SecretCodeRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        secretCodes: prev.secretCodes.map((c) =>
                          c.id === record.id ? record : c
                        ),
                      }),
                      { action: 'updated', collection: 'secretCodes', label }
                    )
                  }
                  onDelete={(id: string, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        secretCodes: prev.secretCodes.filter((c) => c.id !== id),
                      }),
                      { action: 'deleted', collection: 'secretCodes', label }
                    )
                  }
                  onTogglePin={(id, label) => handleTogglePin('secretCodes', id, label)}
                  onLogCopy={(label) =>
                    mutateVault((prev) => prev, {
                      action: 'copied',
                      collection: 'secretCodes',
                      label,
                    })
                  }
                  onNotify={notify}
                  openCreateTrigger={createTriggers['secret-codes']}
                />
              )}

              {activeRoute === 'notes' && (
                <NotesPage
                  records={vault.notes}
                  onCreate={(record: NoteRecord, label: string) =>
                    mutateVault(
                      (prev) => ({ ...prev, notes: [record, ...prev.notes] }),
                      { action: 'created', collection: 'notes', label }
                    )
                  }
                  onUpdate={(record: NoteRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        notes: prev.notes.map((n) => (n.id === record.id ? record : n)),
                      }),
                      { action: 'updated', collection: 'notes', label }
                    )
                  }
                  onDelete={(id: string, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        notes: prev.notes.filter((n) => n.id !== id),
                      }),
                      { action: 'deleted', collection: 'notes', label }
                    )
                  }
                  onTogglePin={(id, label) => handleTogglePin('notes', id, label)}
                  onLogCopy={(label) =>
                    mutateVault((prev) => prev, {
                      action: 'copied',
                      collection: 'notes',
                      label,
                    })
                  }
                  onNotify={notify}
                  openCreateTrigger={createTriggers.notes}
                />
              )}

              {activeCustomCategory && (
                <CustomCategoryPage
                  category={activeCustomCategory}
                  records={customRecords.filter((r) => r.categoryId === activeCustomCategory.id)}
                  onCreate={(record: CustomRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        customRecords: [record, ...(prev.customRecords ?? [])],
                      }),
                      { action: 'created', collection: 'customRecords', label }
                    )
                  }
                  onUpdate={(record: CustomRecord, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        customRecords: (prev.customRecords ?? []).map((r) =>
                          r.id === record.id ? record : r
                        ),
                      }),
                      { action: 'updated', collection: 'customRecords', label }
                    )
                  }
                  onDelete={(id: string, label: string) =>
                    mutateVault(
                      (prev) => ({
                        ...prev,
                        customRecords: (prev.customRecords ?? []).filter((r) => r.id !== id),
                      }),
                      { action: 'deleted', collection: 'customRecords', label }
                    )
                  }
                  onTogglePin={(id, label) => handleTogglePin('customRecords', id, label)}
                  onRenameCategory={handleRenameCustomCategory}
                  onDeleteCategory={handleDeleteCustomCategory}
                  onLogCopy={(label) =>
                    mutateVault((prev) => prev, {
                      action: 'copied',
                      collection: 'customRecords',
                      label,
                    })
                  }
                  onNotify={notify}
                  openCreateTrigger={createTriggers[activeRoute]}
                />
              )}

              {activeRoute === 'settings' && (
                <SettingsPage
                  theme={theme}
                  onThemeChange={handleThemeChange}
                  autoLockMinutes={autoLockMinutes}
                  onAutoLockChange={handleAutoLockChange}
                  lockOnBackground={lockOnBackground}
                  onLockOnBackgroundChange={handleLockOnBackgroundChange}
                  onSuspendBackgroundLock={setBackgroundLockSuspended}
                  vault={vault}
                  onVerifyMasterPassword={handleVerifyMasterPassword}
                  onChangeMasterPassword={handleChangeMasterPassword}
                  onLockVault={() => lockVault('Vault locked manually.')}
                  onExportLogged={(formatLabel) =>
                    mutateVault((prev) => prev, {
                      action: 'exported',
                      collection: 'system',
                      label: formatLabel,
                    })
                  }
                  onImportSnapshot={handleImportSnapshot}
                  onClearAllRecords={handleClearAllRecords}
                  onNotify={notify}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

      <BottomNav
        activeRoute={activeRoute}
        onNavigate={navigate}
        quickAddOpen={quickAddOpen}
        onOpenQuickAdd={() => setQuickAddOpen(true)}
        onCloseQuickAdd={() => setQuickAddOpen(false)}
        onQuickCreate={triggerCreateOnRoute}
        onOpenCreateCategory={() => setCreateCategoryModalOpen(true)}
        customCategories={customCategories}
        pinnedCount={pinnedCount}
      />

      <CustomCategoryModal
        isOpen={createCategoryModalOpen}
        onClose={() => setCreateCategoryModalOpen(false)}
        onSave={handleCreateCustomCategory}
      />

      <OfflineIndicator hasBottomNav />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} hasBottomNav />
    </motion.div>
  );
}
