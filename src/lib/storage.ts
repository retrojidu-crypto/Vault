import type {
  ActivityAction,
  ActivityItem,
  CollectionKey,
  CustomCardLine,
  RecoveryContact,
  ThemeMode,
  VaultStateSnapshot,
} from './types';
import { generateId } from './utils';

const THEME_KEY = 'vault_theme';

function ensureString(val: unknown, fallback = ''): string {
  return typeof val === 'string' ? val : fallback;
}

function ensureIsoDate(val: unknown, fallback: string): string {
  if (typeof val === 'string' && val.trim() && !Number.isNaN(new Date(val).getTime())) {
    return val;
  }
  return fallback;
}

function normalizeRecoveryContacts(input: unknown): RecoveryContact[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const cleaned: RecoveryContact[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const value = ensureString(obj.value).trim();
    if (!value) continue;
    const type: 'email' | 'phone' = obj.type === 'phone' ? 'phone' : 'email';
    const label = ensureString(obj.label).trim();
    cleaned.push({
      id: ensureString(obj.id) || generateId('rc'),
      type,
      ...(label ? { label } : {}),
      value,
    });
  }
  return cleaned;
}

function normalizeCustomLines(input: unknown): CustomCardLine[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const cleaned: CustomCardLine[] = [];
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const label = ensureString(obj.label).trim();
    const value = ensureString(obj.value).trim();
    if (!label && !value) continue;
    cleaned.push({
      id: ensureString(obj.id) || generateId('line'),
      label,
      value,
      showCopy: obj.showCopy !== false,
      maskValue: Boolean(obj.maskValue),
    });
  }
  return cleaned;
}

export function normalizeVaultSnapshot(snapshot: VaultStateSnapshot): VaultStateSnapshot {
  const now = new Date().toISOString();

  const banks = (Array.isArray(snapshot.banks) ? snapshot.banks : []).map((b) => ({
    id: ensureString(b?.id) || generateId('bank'),
    bankName: ensureString(b?.bankName) || 'Untitled Bank',
    accountHolder: ensureString(b?.accountHolder),
    accountNumber: ensureString(b?.accountNumber),
    accountType: ensureString(b?.accountType, 'Checking') || 'Checking',
    branch: ensureString(b?.branch),
    routingNumber: ensureString(b?.routingNumber),
    cardNickname: ensureString(b?.cardNickname),
    cardType:
      b?.cardType === 'Debit' ||
      b?.cardType === 'Credit' ||
      b?.cardType === 'Virtual' ||
      b?.cardType === 'None'
        ? b.cardType
        : ('None' as const),
    expiry: ensureString(b?.expiry),
    notes: ensureString(b?.notes),
    recoveryContacts: normalizeRecoveryContacts(b?.recoveryContacts),
    customLines: normalizeCustomLines(b?.customLines),
    pinned: Boolean(b?.pinned),
    createdAt: ensureIsoDate(b?.createdAt, now),
    updatedAt: ensureIsoDate(b?.updatedAt, now),
  }));

  const passwords = (Array.isArray(snapshot.passwords) ? snapshot.passwords : []).map((p) => ({
    id: ensureString(p?.id) || generateId('pwd'),
    website: ensureString(p?.website) || 'Untitled Login',
    url: ensureString(p?.url),
    username: ensureString(p?.username),
    email: ensureString(p?.email),
    password: ensureString(p?.password),
    category: ensureString(p?.category, 'Other') || 'Other',
    notes: ensureString(p?.notes),
    recoveryContacts: normalizeRecoveryContacts(p?.recoveryContacts),
    customLines: normalizeCustomLines(p?.customLines),
    pinned: Boolean(p?.pinned),
    createdAt: ensureIsoDate(p?.createdAt, now),
    updatedAt: ensureIsoDate(p?.updatedAt, now),
  }));

  const socialAccounts = (
    Array.isArray(snapshot.socialAccounts) ? snapshot.socialAccounts : []
  ).map((s) => ({
    id: ensureString(s?.id) || generateId('soc'),
    platform: ensureString(s?.platform, 'Other') || 'Other',
    profileUrl: ensureString(s?.profileUrl),
    username: ensureString(s?.username),
    email: ensureString(s?.email),
    password: ensureString(s?.password),
    recoveryEmail: ensureString(s?.recoveryEmail),
    phone: ensureString(s?.phone),
    recoveryContacts: normalizeRecoveryContacts(s?.recoveryContacts),
    customLines: normalizeCustomLines(s?.customLines),
    notes: ensureString(s?.notes),
    pinned: Boolean(s?.pinned),
    createdAt: ensureIsoDate(s?.createdAt, now),
    updatedAt: ensureIsoDate(s?.updatedAt, now),
  }));

  const secretCodes = (Array.isArray(snapshot.secretCodes) ? snapshot.secretCodes : []).map(
    (c) => ({
      id: ensureString(c?.id) || generateId('code'),
      title: ensureString(c?.title) || 'Untitled Secret Code',
      value: ensureString(c?.value),
      category: ensureString(c?.category, '2FA Backup') || '2FA Backup',
      service: ensureString(c?.service),
      description: ensureString(c?.description),
      notes: ensureString(c?.notes),
      recoveryContacts: normalizeRecoveryContacts(c?.recoveryContacts),
      customLines: normalizeCustomLines(c?.customLines),
      pinned: Boolean(c?.pinned),
      createdAt: ensureIsoDate(c?.createdAt, now),
      updatedAt: ensureIsoDate(c?.updatedAt, now),
    })
  );

  const notes = (Array.isArray(snapshot.notes) ? snapshot.notes : []).map((n) => ({
    id: ensureString(n?.id) || generateId('note'),
    title: ensureString(n?.title) || 'Untitled Note',
    description: ensureString(n?.description),
    category: ensureString(n?.category, 'Personal') || 'Personal',
    tags: Array.isArray(n?.tags)
      ? n.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [],
    customLines: normalizeCustomLines(n?.customLines),
    pinned: Boolean(n?.pinned),
    createdAt: ensureIsoDate(n?.createdAt, now),
    updatedAt: ensureIsoDate(n?.updatedAt, now),
  }));

  const customCategories = (
    Array.isArray(snapshot.customCategories) ? snapshot.customCategories : []
  )
    .filter((cat) => cat && typeof cat === 'object')
    .map((cat) => ({
      id: ensureString(cat.id) || generateId('cat'),
      name: ensureString(cat.name, 'Custom Category') || 'Custom Category',
      icon: cat.icon ?? ('folder' as const),
      createdAt: ensureIsoDate(cat.createdAt, now),
    }));

  const categoryIds = new Set(customCategories.map((c) => c.id));

  const customRecords = (
    Array.isArray(snapshot.customRecords) ? snapshot.customRecords : []
  ).map((rec) => {
    let categoryId = ensureString(rec?.categoryId);
    if (!categoryId || !categoryIds.has(categoryId)) {
      const fallbackCat = customCategories[0];
      if (fallbackCat) {
        categoryId = fallbackCat.id;
      } else {
        const createdCatId = categoryId || generateId('cat');
        customCategories.push({
          id: createdCatId,
          name: 'Custom',
          icon: 'folder',
          createdAt: now,
        });
        categoryIds.add(createdCatId);
        categoryId = createdCatId;
      }
    }
    return {
      id: ensureString(rec?.id) || generateId('crec'),
      categoryId,
      title: ensureString(rec?.title) || 'Untitled Entry',
      notes: ensureString(rec?.notes),
      recoveryContacts: normalizeRecoveryContacts(rec?.recoveryContacts),
      customLines: normalizeCustomLines(rec?.customLines) ?? [],
      pinned: Boolean(rec?.pinned),
      createdAt: ensureIsoDate(rec?.createdAt, now),
      updatedAt: ensureIsoDate(rec?.updatedAt, now),
    };
  });

  return {
    ...snapshot,
    banks,
    passwords,
    socialAccounts,
    secretCodes,
    notes,
    customCategories,
    customRecords,
    activity: Array.isArray(snapshot.activity) ? snapshot.activity : [],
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
