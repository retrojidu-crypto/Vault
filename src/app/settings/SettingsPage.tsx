import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  HardDrive,
  KeyRound,
  Lock,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CustomSelect } from '../../components/CustomSelect';
import { FieldWrapper, SecretInput } from '../../components/FormPrimitives';
import { LoadingSpinner } from '../../components/LoadingSpinner';
import { PWAInstallButton } from '../../components/PWAInstallButton';
import { RecordModal } from '../../components/RecordModal';
import { VaultCryptoError } from '../../lib/crypto';
import {
  exportEncryptedVaultFile,
  exportPlainCsvFile,
  exportPlainJsonFile,
  exportPlainTxtFile,
  parseAndDecryptBackupFile,
} from '../../lib/export-import';
import { getStorageDiagnostics } from '../../lib/private-storage';
import type {
  AutoLockMinutes,
  StorageDiagnostics,
  ThemeMode,
  VaultStateSnapshot,
} from '../../lib/types';
import { cn } from '../../lib/utils';

interface SettingsPageProps {
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  autoLockMinutes: AutoLockMinutes;
  onAutoLockChange: (minutes: AutoLockMinutes) => void;
  lockOnBackground: boolean;
  onLockOnBackgroundChange: (enabled: boolean) => void;
  onSuspendBackgroundLock: (suspended: boolean) => void;
  vault: VaultStateSnapshot;
  onVerifyMasterPassword: (candidate: string) => boolean;
  onChangeMasterPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onLockVault: () => void;
  onExportLogged: (formatLabel: string) => void;
  onImportSnapshot: (snapshot: VaultStateSnapshot, label: string) => Promise<void>;
  onResetDemoData: () => void;
  onClearAllRecords: () => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

type PlainExportFormat = 'json' | 'txt' | 'csv';

export function SettingsPage({
  theme,
  onThemeChange,
  autoLockMinutes,
  onAutoLockChange,
  lockOnBackground,
  onLockOnBackgroundChange,
  onSuspendBackgroundLock,
  vault,
  onVerifyMasterPassword,
  onChangeMasterPassword,
  onLockVault,
  onExportLogged,
  onImportSnapshot,
  onResetDemoData,
  onClearAllRecords,
  onNotify,
}: SettingsPageProps) {
  const [diagnostics, setDiagnostics] = useState<StorageDiagnostics | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  // Change Vault PIN Modal
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  // Plain Export Verification Modal
  const [plainExportFormat, setPlainExportFormat] = useState<PlainExportFormat | null>(null);
  const [exportVerifyPw, setExportVerifyPw] = useState('');
  const [exportVerifyError, setExportVerifyError] = useState<string | null>(null);
  const [plainExportBusy, setPlainExportBusy] = useState(false);

  // Encrypted .vault Export Modal
  const [vaultExportOpen, setVaultExportOpen] = useState(false);
  const [vaultExportMode, setVaultExportMode] = useState<'master' | 'custom'>('master');
  const [vaultExportPassphrase, setVaultExportPassphrase] = useState('');
  const [vaultExportError, setVaultExportError] = useState<string | null>(null);
  const [vaultExportBusy, setVaultExportBusy] = useState(false);

  // Restore .vault Modal
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreFileText, setRestoreFileText] = useState<string | null>(null);
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void getStorageDiagnostics().then(setDiagnostics);
  }, [vault]);

  const customRecordsCount = (vault.customRecords ?? []).length;
  const totalRecords =
    vault.banks.length +
    vault.passwords.length +
    vault.socialAccounts.length +
    vault.secretCodes.length +
    vault.notes.length +
    customRecordsCount;

  const handlePasswordChangeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);

    if (!onVerifyMasterPassword(currentPw)) {
      setPwError('Current Vault PIN is incorrect.');
      return;
    }
    if (!/^\d{6}$/.test(newPw)) {
      setPwError('New Vault PIN must be exactly 6 digits (0–9).');
      return;
    }
    if (newPw !== confirmNewPw) {
      setPwError('New PINs do not match.');
      return;
    }

    setPwBusy(true);
    try {
      await onChangeMasterPassword(currentPw, newPw);
      setPwModalOpen(false);
      setCurrentPw('');
      setNewPw('');
      setConfirmNewPw('');
      onNotify(
        'success',
        'Vault PIN updated',
        'Vault re-encrypted with a fresh salt and IV.'
      );
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Could not update Vault PIN.');
    } finally {
      setPwBusy(false);
    }
  };

  const handlePlainExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExportVerifyError(null);

    if (!onVerifyMasterPassword(exportVerifyPw)) {
      setExportVerifyError('Incorrect Vault PIN.');
      return;
    }

    setPlainExportBusy(true);
    onSuspendBackgroundLock(true);
    try {
      if (plainExportFormat === 'json') {
        const res = await exportPlainJsonFile(vault);
        onExportLogged('Plain JSON (.json)');
        onNotify(
          'success',
          'JSON exported',
          res.documentsPath
            ? `Saved to ${res.documentsPath}`
            : 'Exported unencrypted JSON file.'
        );
      } else if (plainExportFormat === 'txt') {
        const res = await exportPlainTxtFile(vault);
        onExportLogged('Readable Report (.txt)');
        onNotify(
          'success',
          'TXT report exported',
          res.documentsPath
            ? `Saved to ${res.documentsPath}`
            : 'Exported readable text report.'
        );
      } else if (plainExportFormat === 'csv') {
        const res = await exportPlainCsvFile(vault);
        onExportLogged('Spreadsheet (.csv)');
        onNotify(
          'success',
          'CSV exported',
          res.documentsPath
            ? `Saved to ${res.documentsPath}`
            : 'Exported spreadsheet CSV file.'
        );
      }
      setPlainExportFormat(null);
      setExportVerifyPw('');
    } catch {
      setExportVerifyError('Could not export file on this device.');
    } finally {
      onSuspendBackgroundLock(false);
      setPlainExportBusy(false);
    }
  };

  const handleVaultExportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setVaultExportError(null);

    if (vaultExportMode === 'custom') {
      if (vaultExportPassphrase.length < 4) {
        setVaultExportError('Backup passphrase must be at least 4 characters.');
        return;
      }
      setVaultExportBusy(true);
      onSuspendBackgroundLock(true);
      try {
        const res = await exportEncryptedVaultFile(vault, vaultExportPassphrase);
        onExportLogged('Encrypted Backup (.vault)');
        onNotify(
          'success',
          'Encrypted backup exported',
          res.documentsPath ? `Saved to ${res.documentsPath}` : 'Saved .vault backup file.'
        );
        setVaultExportOpen(false);
        setVaultExportPassphrase('');
      } catch {
        setVaultExportError('Failed to encrypt backup file.');
      } finally {
        onSuspendBackgroundLock(false);
        setVaultExportBusy(false);
      }
      return;
    }

    if (!onVerifyMasterPassword(vaultExportPassphrase)) {
      setVaultExportError('Enter your current Vault PIN to confirm.');
      return;
    }

    setVaultExportBusy(true);
    onSuspendBackgroundLock(true);
    try {
      const res = await exportEncryptedVaultFile(vault, vaultExportPassphrase);
      onExportLogged('Encrypted Backup (.vault)');
      onNotify(
        'success',
        'Encrypted backup exported',
        res.documentsPath ? `Saved to ${res.documentsPath}` : 'Saved .vault backup file.'
      );
      setVaultExportOpen(false);
      setVaultExportPassphrase('');
    } catch {
      setVaultExportError('Failed to encrypt backup file.');
    } finally {
      onSuspendBackgroundLock(false);
      setVaultExportBusy(false);
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    onSuspendBackgroundLock(false);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRestoreFileText(text);
      setRestoreFileName(file.name);
      setRestoreError(null);
    } catch {
      setRestoreError('Could not read the selected file.');
    }
  };

  const openRestoreFilePicker = () => {
    onSuspendBackgroundLock(true);
    const handleFocusBack = () => {
      window.setTimeout(() => {
        onSuspendBackgroundLock(false);
      }, 400);
      window.removeEventListener('focus', handleFocusBack);
    };
    window.addEventListener('focus', handleFocusBack);
    restoreInputRef.current?.click();
  };

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestoreError(null);

    if (!restoreFileText) {
      setRestoreError('Select a .vault backup file first.');
      return;
    }
    if (!restorePassphrase) {
      setRestoreError('Enter the PIN or passphrase used to encrypt this backup.');
      return;
    }

    setRestoreBusy(true);
    try {
      const decrypted = await parseAndDecryptBackupFile(restoreFileText, restorePassphrase);
      await onImportSnapshot(decrypted, restoreFileName || 'Encrypted .vault backup');
      setRestoreOpen(false);
      setRestoreFileText(null);
      setRestoreFileName('');
      setRestorePassphrase('');
      onNotify('success', 'Backup restored', 'Encrypted vault updated from backup.');
    } catch (err) {
      if (err instanceof VaultCryptoError) {
        setRestoreError(err.message);
      } else {
        setRestoreError('Could not decrypt backup file.');
      }
    } finally {
      setRestoreBusy(false);
    }
  };

  const collectionBreakdown = [
    { key: 'banks', label: 'Bank Details', count: vault.banks.length },
    { key: 'passwords', label: 'Passwords', count: vault.passwords.length },
    { key: 'socialAccounts', label: 'Social Accounts', count: vault.socialAccounts.length },
    { key: 'secretCodes', label: 'Secret Codes', count: vault.secretCodes.length },
    { key: 'notes', label: 'Private Notes', count: vault.notes.length },
    { key: 'customRecords', label: 'Custom', count: customRecordsCount },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5 sm:space-y-6">
      <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Appearance &amp; Offline App
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Switch theme or install Personal Digital Vault for offline access.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PWAInstallButton />

            <div
              className="inline-flex rounded-xl border border-zinc-200 bg-zinc-100 p-1 dark:border-violet-500/20 dark:bg-[#0D0A1A]"
              role="group"
              aria-label="Color theme"
            >
              <button
                type="button"
                onClick={() => {
                  onThemeChange('light');
                  onNotify('info', 'Light mode enabled');
                }}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap',
                  theme === 'light'
                    ? 'bg-white text-zinc-900 shadow-sm dark:bg-violet-500/25 dark:text-white'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                )}
              >
                <Sun className="h-4 w-4" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onThemeChange('dark');
                  onNotify('info', 'Dark mode enabled');
                }}
                className={cn(
                  'inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-sm font-medium transition-colors whitespace-nowrap',
                  theme === 'dark'
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                )}
              >
                <Moon className="h-4 w-4" />
                <span>Dark</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-violet-500/15">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Security &amp; Vault PIN
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Manage vault auto-locking and update your 6-digit AES-256 encryption PIN.
            </p>
          </div>
          <ShieldCheck className="h-5 w-5 shrink-0 text-violet-500" />
        </div>

        <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <label
              htmlFor="autoLockSelect"
              className="block text-sm font-medium text-zinc-900 dark:text-zinc-100"
            >
              Auto-Lock Inactivity Timeout
            </label>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Automatically clears decrypted data from memory when idle.
            </p>
          </div>
          <CustomSelect
            id="autoLockSelect"
            ariaLabel="Auto-lock timeout"
            value={String(autoLockMinutes)}
            onChange={(val) => {
              const mins = Number(val) as AutoLockMinutes;
              onAutoLockChange(mins);
              onNotify(
                'info',
                'Auto-lock updated',
                mins === 0 ? 'Auto-lock disabled.' : `Vault will lock after ${mins} min idle.`
              );
            }}
            className="sm:w-52"
            options={[
              { label: 'After 1 minute', value: '1' },
              { label: 'After 5 minutes', value: '5' },
              { label: 'After 15 minutes', value: '15' },
              { label: 'Never (Manual lock)', value: '0' },
            ]}
          />
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 border-t border-zinc-100 pt-5 dark:border-violet-500/15">
          <div className="space-y-1">
            <span
              id="lockOnBgLabel"
              className="block text-sm font-medium text-zinc-900 dark:text-zinc-100"
            >
              Lock on App Background / Tab Switch
            </span>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Immediately locks the vault when switching apps or leaving this tab.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={lockOnBackground}
            aria-labelledby="lockOnBgLabel"
            onClick={() => {
              const next = !lockOnBackground;
              onLockOnBackgroundChange(next);
              onNotify(
                'info',
                next ? 'Background lock enabled' : 'Background lock disabled',
                next
                  ? 'Vault will lock immediately when moved to background.'
                  : 'Vault will rely on the inactivity timer.'
              );
            }}
            className={cn(
              'relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200',
              lockOnBackground
                ? 'bg-violet-600'
                : 'bg-zinc-300 dark:bg-zinc-700'
            )}
          >
            <span
              className={cn(
                'inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200',
                lockOnBackground ? 'translate-x-6' : 'translate-x-1'
              )}
            />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-5 dark:border-violet-500/15">
          <button
            type="button"
            onClick={() => {
              setPwError(null);
              setCurrentPw('');
              setNewPw('');
              setConfirmNewPw('');
              setPwModalOpen(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
          >
            <KeyRound className="h-4 w-4" />
            <span>Change Vault PIN</span>
          </button>

          <button
            type="button"
            onClick={onLockVault}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
          >
            <Lock className="h-4 w-4" />
            <span>Lock Vault Now</span>
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-violet-500/15">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Export &amp; Backup
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Create portable encrypted <code className="font-mono text-xs">.vault</code> backups
              or export plain <code className="font-mono text-xs">.json</code>,{' '}
              <code className="font-mono text-xs">.txt</code>, and{' '}
              <code className="font-mono text-xs">.csv</code> files.
            </p>
          </div>
          <Download className="h-5 w-5 shrink-0 text-violet-500" />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-violet-500/20 dark:bg-[#0D0A1A]">
            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Encrypted Backup (.vault)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Recommended for moving between phones or storing safely in cloud drives. Protected
              with AES-256-GCM.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setVaultExportError(null);
                  setVaultExportPassphrase('');
                  setVaultExportMode('master');
                  setVaultExportOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-3.5 text-xs font-medium text-white hover:bg-violet-500"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .vault</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRestoreError(null);
                  setRestoreFileName('');
                  setRestoreFileText(null);
                  setRestorePassphrase('');
                  setRestoreOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Restore .vault</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-violet-500/20 dark:bg-[#0D0A1A]">
            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Plain Unencrypted Exports
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Requires Vault PIN verification. Readable in any text editor, JSON viewer, or
              spreadsheet app.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setExportVerifyError(null);
                  setExportVerifyPw('');
                  setPlainExportFormat('json');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <Database className="h-3.5 w-3.5" />
                <span>JSON</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExportVerifyError(null);
                  setExportVerifyPw('');
                  setPlainExportFormat('txt');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>TXT</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExportVerifyError(null);
                  setExportVerifyPw('');
                  setPlainExportFormat('csv');
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-violet-500/15">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Private Device Storage &amp; Records
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Encrypted vault data lives inside sandboxed private storage hidden from Android file
              managers.
            </p>
          </div>
          <HardDrive className="h-5 w-5 shrink-0 text-violet-500" />
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Private Storage Engine
            </dt>
            <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
              {diagnostics?.backend === 'android-private'
                ? 'Android Private Storage (.vault_secure)'
                : diagnostics?.backend === 'opfs'
                  ? 'Origin Private File System (OPFS)'
                  : 'Encrypted IndexedDB Store'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              OS Persistence Status
            </dt>
            <dd className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
              {diagnostics?.persisted ? 'Persistent Storage Granted' : 'Origin-Protected'}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Encrypted Envelope Size
            </dt>
            <dd className="mt-1 font-mono font-medium text-zinc-900 tabular-nums dark:text-zinc-100">
              {((diagnostics?.bytesUsed ?? 0) / 1024).toFixed(1)} KB ({totalRecords} records)
            </dd>
          </div>
        </dl>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {collectionBreakdown.map((item) => (
            <div
              key={item.key}
              className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 dark:border-violet-500/20 dark:bg-[#0D0A1A]"
            >
              <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">{item.label}</div>
              <div className="font-display mt-1 text-lg font-semibold text-zinc-900 tabular-nums dark:text-zinc-100">
                {item.count}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-zinc-100 pt-5 dark:border-violet-500/15">
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>Load Sample Demo Data</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            disabled={totalRecords === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-medium text-red-600 hover:bg-red-50 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/60 dark:bg-[#19142B] dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>Clear All Records</span>
          </button>
        </div>
      </section>

      {/* Change Vault PIN Modal */}
      <RecordModal
        isOpen={pwModalOpen}
        onClose={() => setPwModalOpen(false)}
        title="Change Vault PIN"
        subtitle="Re-encrypts all vault records with a new 6-digit PIN, salt, and IV."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPwModalOpen(false)}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="change-pw-form"
              disabled={pwBusy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {pwBusy && <LoadingSpinner size="sm" />}
              <span>{pwBusy ? 'Re-encrypting...' : 'Update PIN'}</span>
            </button>
          </>
        }
      >
        <form id="change-pw-form" onSubmit={handlePasswordChangeSubmit} className="space-y-4">
          <FieldWrapper label="Current Vault PIN" htmlFor="curMasterPw">
            <SecretInput
              id="curMasterPw"
              inputMode="numeric"
              maxLength={12}
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder="Current PIN"
            />
          </FieldWrapper>

          <FieldWrapper label="New 6-Digit PIN" htmlFor="newMasterPw">
            <SecretInput
              id="newMasterPw"
              inputMode="numeric"
              maxLength={6}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6 digits"
            />
          </FieldWrapper>

          <FieldWrapper label="Confirm New PIN" htmlFor="confirmNewMasterPw">
            <SecretInput
              id="confirmNewMasterPw"
              inputMode="numeric"
              maxLength={6}
              value={confirmNewPw}
              onChange={(e) => setConfirmNewPw(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Re-enter 6 digits"
            />
          </FieldWrapper>

          {pwError && <p className="text-xs text-red-600 dark:text-red-400">{pwError}</p>}
        </form>
      </RecordModal>

      {/* Plain Export Verification Modal */}
      <RecordModal
        isOpen={Boolean(plainExportFormat)}
        onClose={() => setPlainExportFormat(null)}
        title={`Export Unencrypted ${plainExportFormat?.toUpperCase() ?? ''}`}
        subtitle="Verify your Vault PIN to export a readable file."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPlainExportFormat(null)}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="plain-export-form"
              disabled={plainExportBusy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {plainExportBusy && <LoadingSpinner size="sm" />}
              <span>Download {plainExportFormat?.toUpperCase()}</span>
            </button>
          </>
        }
      >
        <form id="plain-export-form" onSubmit={handlePlainExportSubmit} className="space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              This file is <strong>unencrypted plaintext</strong>. Anyone with access to the
              exported file can read your records.
            </span>
          </div>

          <FieldWrapper label="Confirm Vault PIN" htmlFor="plainExportPw">
            <SecretInput
              id="plainExportPw"
              inputMode="numeric"
              value={exportVerifyPw}
              onChange={(e) => setExportVerifyPw(e.target.value)}
              placeholder="Enter Vault PIN"
            />
          </FieldWrapper>

          {exportVerifyError && (
            <p className="text-xs text-red-600 dark:text-red-400">{exportVerifyError}</p>
          )}
        </form>
      </RecordModal>

      {/* Encrypted .vault Export Modal */}
      <RecordModal
        isOpen={vaultExportOpen}
        onClose={() => setVaultExportOpen(false)}
        title="Export Encrypted .vault Backup"
        subtitle="Encrypt the backup with your current Vault PIN or a custom passphrase."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setVaultExportOpen(false)}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vault-export-form"
              disabled={vaultExportBusy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {vaultExportBusy && <LoadingSpinner size="sm" />}
              <span>{vaultExportBusy ? 'Encrypting...' : 'Download .vault'}</span>
            </button>
          </>
        }
      >
        <form id="vault-export-form" onSubmit={handleVaultExportSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-100 p-1 dark:border-violet-500/20 dark:bg-[#0D0A1A]">
            <button
              type="button"
              onClick={() => {
                setVaultExportMode('master');
                setVaultExportPassphrase('');
                setVaultExportError(null);
              }}
              className={cn(
                'h-9 rounded-lg text-xs font-medium transition-colors',
                vaultExportMode === 'master'
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-violet-600 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-400'
              )}
            >
              Use Vault PIN
            </button>
            <button
              type="button"
              onClick={() => {
                setVaultExportMode('custom');
                setVaultExportPassphrase('');
                setVaultExportError(null);
              }}
              className={cn(
                'h-9 rounded-lg text-xs font-medium transition-colors',
                vaultExportMode === 'custom'
                  ? 'bg-white text-zinc-900 shadow-sm dark:bg-violet-600 dark:text-white'
                  : 'text-zinc-600 dark:text-zinc-400'
              )}
            >
              Custom Passphrase
            </button>
          </div>

          <FieldWrapper
            label={
              vaultExportMode === 'master'
                ? 'Confirm Vault PIN'
                : 'Backup Encryption Passphrase'
            }
            htmlFor="vaultExportPass"
          >
            <SecretInput
              id="vaultExportPass"
              value={vaultExportPassphrase}
              onChange={(e) => setVaultExportPassphrase(e.target.value)}
              placeholder={
                vaultExportMode === 'master'
                  ? 'Enter Vault PIN'
                  : 'Enter custom backup passphrase'
              }
            />
          </FieldWrapper>

          {vaultExportError && (
            <p className="text-xs text-red-600 dark:text-red-400">{vaultExportError}</p>
          )}
        </form>
      </RecordModal>

      {/* Restore .vault Backup Modal */}
      <RecordModal
        isOpen={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        title="Restore Encrypted .vault Backup"
        subtitle="Replaces your current vault contents with the decrypted backup."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRestoreOpen(false)}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vault-restore-form"
              disabled={restoreBusy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {restoreBusy && <LoadingSpinner size="sm" />}
              <span>{restoreBusy ? 'Decrypting...' : 'Restore Backup'}</span>
            </button>
          </>
        }
      >
        <form id="vault-restore-form" onSubmit={handleRestoreSubmit} className="space-y-4">
          <input
            ref={restoreInputRef}
            type="file"
            accept=".vault,application/json"
            onChange={handleRestoreFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={openRestoreFilePicker}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-sm font-medium text-zinc-700 hover:border-violet-400 dark:border-violet-500/30 dark:bg-[#0D0A1A] dark:text-zinc-200"
          >
            <Upload className="h-4 w-4" />
            <span className="truncate">
              {restoreFileName ? restoreFileName : 'Choose .vault file'}
            </span>
          </button>

          <FieldWrapper label="Backup PIN or Passphrase" htmlFor="settingsRestorePw">
            <SecretInput
              id="settingsRestorePw"
              value={restorePassphrase}
              onChange={(e) => setRestorePassphrase(e.target.value)}
              placeholder="Enter backup PIN or passphrase"
            />
          </FieldWrapper>

          {restoreError && (
            <p className="text-xs text-red-600 dark:text-red-400">{restoreError}</p>
          )}
        </form>
      </RecordModal>

      <ConfirmDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          onResetDemoData();
          onNotify(
            'success',
            'Sample demo records loaded',
            'Loaded 41 sample records into your encrypted vault.'
          );
        }}
        variant="neutral"
        title="Load sample demo records?"
        description="This replaces your current records with the 41 fictional sample records inside your encrypted vault."
        confirmLabel="Load Sample Data"
      />

      <ConfirmDialog
        isOpen={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          onClearAllRecords();
          onNotify('info', 'All records cleared', 'Your encrypted vault is now empty.');
        }}
        title="Clear all vault records?"
        description="This removes every record and custom category inside your encrypted vault. Your Vault PIN remains active."
        confirmLabel="Clear All Records"
      />
    </div>
  );
}
