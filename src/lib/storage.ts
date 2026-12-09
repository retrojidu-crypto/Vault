import {
  createDemoBanks,
  createDemoNotes,
  createDemoPasswords,
  createDemoSecretCodes,
  createDemoSocialAccounts,
  createInitialDemoActivity,
} from './demo-data';
import type {
  ActivityAction,
  ActivityItem,
  CollectionKey,
  ThemeMode,
  VaultStateSnapshot,
} from './types';
import { generateId } from './utils';

const THEME_KEY = 'vault_theme';

export function normalizeVaultSnapshot(snapshot: VaultStateSnapshot): VaultStateSnapshot {
  return {
    ...snapshot,
    banks: snapshot.banks ?? [],
    passwords: snapshot.passwords ?? [],
    socialAccounts: snapshot.socialAccounts ?? [],
    secretCodes: snapshot.secretCodes ?? [],
    notes: snapshot.notes ?? [],
    customCategories: snapshot.customCategories ?? [],
    customRecords: snapshot.customRecords ?? [],
    activity: snapshot.activity ?? [],
  };
}

export function createDemoVaultSnapshot(theme: ThemeMode = 'dark'): VaultStateSnapshot {
  return {
    banks: createDemoBanks(),
    passwords: createDemoPasswords(),
    socialAccounts: createDemoSocialAccounts(),
    secretCodes: createDemoSecretCodes(),
    notes: createDemoNotes(),
    customCategories: [],
    customRecords: [],
    activity: createInitialDemoActivity(),
    preferences: {
      theme,
      autoLockMinutes: 5,
      lockOnBackground: true,
    },
  };
}

export function createEmptyVaultSnapshot(theme: ThemeMode = 'dark'): VaultStateSnapshot {
  return {
    banks: [],
    passwords: [],
    socialAccounts: [],
    secretCodes: [],
    notes: [],
    customCategories: [],
    customRecords: [],
    activity: [],
    preferences: {
      theme,
      autoLockMinutes: 5,
      lockOnBackground: true,
    },
  };
}

export function buildActivityEntry(
  action: ActivityAction,
  collection: CollectionKey | 'system',
  label: string
): ActivityItem {
  return {
    id: generateId('act'),
    action,
    collection,
    label,
    timestamp: new Date().toISOString(),
  };
}

export function getStoredTheme(): ThemeMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'dark';
    const stored = window.localStorage.getItem(THEME_KEY);
    return stored === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveStoredTheme(theme: ThemeMode): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}
