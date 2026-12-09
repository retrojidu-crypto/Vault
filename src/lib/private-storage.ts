import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { isValidEncryptedEnvelope } from './crypto';
import type {
  EncryptedVaultEnvelope,
  StorageBackendType,
  StorageDiagnostics,
  VaultStateSnapshot,
} from './types';

const ANDROID_DIR_NAME = '.vault_secure';
const ANDROID_FILE_PATH = `${ANDROID_DIR_NAME}/vault_store.enc`;

const OPFS_DIR_NAME = '.vault_private';
const OPFS_FILE_NAME = 'vault_store.enc';
const IDB_NAME = 'pdv_encrypted_store';
const IDB_STORE = 'vault_files';
const IDB_KEY = 'primary_vault';

const LEGACY_KEYS = [
  'banks',
  'passwords',
  'socialAccounts',
  'secretCodes',
  'notes',
  'vault_activity',
  'vault_initialized',
] as const;

function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

async function readFromAndroidPrivate(): Promise<EncryptedVaultEnvelope | null> {
  try {
    const result = await Filesystem.readFile({
      path: ANDROID_FILE_PATH,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });
    if (typeof result.data !== 'string' || !result.data) return null;
    const parsed: unknown = JSON.parse(result.data);
    return isValidEncryptedEnvelope(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeToAndroidPrivate(envelope: EncryptedVaultEnvelope): Promise<void> {
  await Filesystem.writeFile({
    path: ANDROID_FILE_PATH,
    data: JSON.stringify(envelope),
    directory: Directory.Data,
    encoding: Encoding.UTF8,
    recursive: true,
  });
}

async function deleteFromAndroidPrivate(): Promise<void> {
  try {
    await Filesystem.deleteFile({
      path: ANDROID_FILE_PATH,
      directory: Directory.Data,
    });
  } catch {
    // Ignore if absent
  }
}

async function supportsOpfs(): Promise<boolean> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.getDirectory !== 'function'
    ) {
      return false;
    }
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
    const testHandle = await dir.getFileHandle('.probe', { create: true });
    if (typeof testHandle.createWritable !== 'function') {
      return false;
    }
    await dir.removeEntry('.probe');
    return true;
  } catch {
    return false;
  }
}

async function readFromOpfs(): Promise<EncryptedVaultEnvelope | null> {
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: false });
    const fileHandle = await dir.getFileHandle(OPFS_FILE_NAME, { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    if (!text) return null;
    const parsed: unknown = JSON.parse(text);
    return isValidEncryptedEnvelope(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function writeToOpfs(envelope: EncryptedVaultEnvelope): Promise<void> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: true });
  const fileHandle = await dir.getFileHandle(OPFS_FILE_NAME, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(envelope));
  await writable.close();
}

async function deleteFromOpfs(): Promise<void> {
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR_NAME, { create: false });
    await dir.removeEntry(OPFS_FILE_NAME);
  } catch {
    // Ignore if absent
  }
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open error'));
  });
}

async function readFromIdb(): Promise<EncryptedVaultEnvelope | null> {
  try {
    const db = await openIdb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        const result: unknown = req.result;
        resolve(isValidEncryptedEnvelope(result) ? result : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeToIdb(envelope: EncryptedVaultEnvelope): Promise<void> {
  const db = await openIdb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const store = tx.objectStore(IDB_STORE);
    const req = store.put(envelope, IDB_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('IndexedDB write failed'));
  });
}

async function deleteFromIdb(): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.delete(IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (isNativeAndroid()) return true;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export async function readEncryptedEnvelope(): Promise<EncryptedVaultEnvelope | null> {
  if (isNativeAndroid()) {
    const androidEnvelope = await readFromAndroidPrivate();
    if (androidEnvelope) return androidEnvelope;
  }
  if (await supportsOpfs()) {
    const opfsEnvelope = await readFromOpfs();
    if (opfsEnvelope) return opfsEnvelope;
  }
  return readFromIdb();
}

export async function hasEncryptedVault(): Promise<boolean> {
  const envelope = await readEncryptedEnvelope();
  return envelope !== null;
}

export async function writeEncryptedEnvelope(
  envelope: EncryptedVaultEnvelope
): Promise<StorageBackendType> {
  if (isNativeAndroid()) {
    await writeToAndroidPrivate(envelope);
    await writeToIdb(envelope);
    return 'android-private';
  }

  await requestPersistentStorage();

  if (await supportsOpfs()) {
    try {
      await writeToOpfs(envelope);
      await writeToIdb(envelope);
      return 'opfs';
    } catch {
      await writeToIdb(envelope);
      return 'indexeddb';
    }
  }

  await writeToIdb(envelope);
  return 'indexeddb';
}

export async function getStorageDiagnostics(): Promise<StorageDiagnostics> {
  const envelope = await readEncryptedEnvelope();
  const bytesUsed = envelope ? new Blob([JSON.stringify(envelope)]).size : 0;

  if (isNativeAndroid()) {
    return {
      backend: 'android-private',
      persisted: true,
      bytesUsed,
      updatedAt: envelope?.updatedAt ?? null,
    };
  }

  const opfsAvailable = await supportsOpfs();
  let persisted = false;
  try {
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    persisted = false;
  }

  return {
    backend: opfsAvailable ? 'opfs' : 'indexeddb',
    persisted,
    bytesUsed,
    updatedAt: envelope?.updatedAt ?? null,
  };
}

export async function wipeEncryptedVault(): Promise<void> {
  if (isNativeAndroid()) {
    await deleteFromAndroidPrivate();
  }
  await deleteFromOpfs();
  await deleteFromIdb();
  purgeLegacyLocalStorage();
}

function safeParseArray(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function readLegacyLocalStorageSnapshot(): VaultStateSnapshot | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const hasLegacy = LEGACY_KEYS.some((key) => window.localStorage.getItem(key) !== null);
    if (!hasLegacy) return null;

    const banks = safeParseArray(window.localStorage.getItem('banks')) as VaultStateSnapshot['banks'];
    const passwords = safeParseArray(
      window.localStorage.getItem('passwords')
    ) as VaultStateSnapshot['passwords'];
    const socialAccounts = safeParseArray(
      window.localStorage.getItem('socialAccounts')
    ) as VaultStateSnapshot['socialAccounts'];
    const secretCodes = safeParseArray(
      window.localStorage.getItem('secretCodes')
    ) as VaultStateSnapshot['secretCodes'];
    const notes = safeParseArray(window.localStorage.getItem('notes')) as VaultStateSnapshot['notes'];
    const activity = safeParseArray(
      window.localStorage.getItem('vault_activity')
    ) as VaultStateSnapshot['activity'];

    const total =
      banks.length +
      passwords.length +
      socialAccounts.length +
      secretCodes.length +
      notes.length;

    if (total === 0) return null;

    return {
      banks,
      passwords,
      socialAccounts,
      secretCodes,
      notes,
      activity,
    };
  } catch {
    return null;
  }
}

export function purgeLegacyLocalStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    for (const key of LEGACY_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}
