import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Database,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  HardDrive,
  KeyRound,
  Lock,
  Moon,
  Share2,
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
  type BackupFileFormat,
  detectBackupFileFormat,
  prepareEncryptedVaultExport,
  preparePlainCsvExport,
  preparePlainJsonExport,
  preparePlainTxtExport,
  type PreparedExportFile,
  restoreBackupFromText,
  saveExportToStorage,
  shareExportFile,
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
  onClearAllRecords: () => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

type PlainExportFormat = 'json' | 'txt' | 'csv';

const RESTORE_FORMAT_LABELS: Record<Exclude<BackupFileFormat, 'unknown'>, string> = {
  vault: 'Encrypted .vault backup',
  json: 'Plain JSON export (.json)',
  txt: 'Readable text export (.txt)',
};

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
  onClearAllRecords,
  onNotify,
}: SettingsPageProps) {
  const [diagnostics, setDiagnostics] = useState<StorageDiagnostics | null>(null);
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

  // Restore Backup Modal (.vault / .json / .txt)
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreFileName, setRestoreFileName] = useState('');
  const [restoreFileText, setRestoreFileText] = useState<string | null>(null);
  const [restoreFormat, setRestoreFormat] = useState<BackupFileFormat>('unknown');
  const [restorePassphrase, setRestorePassphrase] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Export Ready Action Popup (Share vs Save to Storage)
  const [pendingExport, setPendingExport] = useState<PreparedExportFile | null>(null);
  const [exportActionBusy, setExportActionBusy] = useState<'save' | 'share' | null>(null);
  const [exportActionError, setExportActionError] = useState<string | null>(null);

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
    try {
      let prepared: PreparedExportFile | null = null;
      if (plainExportFormat === 'json') {
        prepared = preparePlainJsonExport(vault);
      } else if (plainExportFormat === 'txt') {
        prepared = preparePlainTxtExport(vault);
      } else if (plainExportFormat === 'csv') {
        prepared = preparePlainCsvExport(vault);
      }
      if (prepared) {
        setPlainExportFormat(null);
        setExportVerifyPw('');
        setExportActionError(null);
        setPendingExport(prepared);
      }
    } catch {
      setExportVerifyError('Could not prepare export file.');
    } finally {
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
      try {
        const prepared = await prepareEncryptedVaultExport(vault, vaultExportPassphrase);
        setVaultExportOpen(false);
        setVaultExportPassphrase('');
        setExportActionError(null);
        setPendingExport(prepared);
      } catch {
        setVaultExportError('Failed to encrypt backup file.');
      } finally {
        setVaultExportBusy(false);
      }
      return;
    }

    if (!onVerifyMasterPassword(vaultExportPassphrase)) {
      setVaultExportError('Enter your current Vault PIN to confirm.');
      return;
    }

    setVaultExportBusy(true);
    try {
      const prepared = await prepareEncryptedVaultExport(vault, vaultExportPassphrase);
      setVaultExportOpen(false);
      setVaultExportPassphrase('');
      setExportActionError(null);
      setPendingExport(prepared);
    } catch {
      setVaultExportError('Failed to encrypt backup file.');
    } finally {
      setVaultExportBusy(false);
    }
  };

  const handleSaveExportToStorage = async () => {
    if (!pendingExport) return;
    setExportActionError(null);
    setExportActionBusy('save');
    try {
      const res = await saveExportToStorage(pendingExport);
      onExportLogged(pendingExport.formatLabel);
      onNotify(
        'success',
        'Saved to storage',
        res.savedToDocuments ? `Saved to ${res.locationLabel}` : `Downloaded ${res.locationLabel}`
      );
      setPendingExport(null);
    } catch (err) {
      setExportActionError(
        err instanceof Error ? err.message : 'Could not save file to device storage.'
      );
    } finally {
      setExportActionBusy(null);
    }
  };

  const handleSharePreparedExport = async () => {
    if (!pendingExport) return;
    setExportActionError(null);
    setExportActionBusy('share');
    onSuspendBackgroundLock(true);
    try {
      const res = await shareExportFile(pendingExport);
      if (res.shared) {
        onExportLogged(pendingExport.formatLabel);
        onNotify('success', 'Export shared', `Shared ${pendingExport.filename}.`);
        setPendingExport(null);
      }
    } catch (err) {
      setExportActionError(
        err instanceof Error ? err.message : 'Could not open share menu on this device.'
      );
    } finally {
      onSuspendBackgroundLock(false);
      setExportActionBusy(null);
    }
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    onSuspendBackgroundLock(false);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const detected = detectBackupFileFormat(text, file.name);
      setRestoreFileText(text);
      setRestoreFileName(file.name);
      setRestoreFormat(detected);
      setRestorePassphrase('');
      setRestoreError(
        detected === 'unknown'
          ? 'Unrecognized file format. Choose a NEXVAULT .vault, .json, or .txt backup.'
          : null
      );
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
      setRestoreError('Choose a .vault, .json, or .txt file first.');
      return;
    }
    if (restoreFormat === 'unknown') {
      setRestoreError('Unrecognized backup file. Choose a valid .vault, .json, or .txt export.');
      return;
    }
    if (restoreFormat === 'vault' && !restorePassphrase) {
      setRestoreError('Enter the PIN or passphrase used to encrypt this backup.');
      return;
    }

    setRestoreBusy(true);
    try {
      const { snapshot, format } = await restoreBackupFromText(
        restoreFileText,
        restorePassphrase,
        restoreFileName
      );
      await onImportSnapshot(snapshot, restoreFileName || `.${format} backup`);
      setRestoreOpen(false);
      setRestoreFileText(null);
      setRestoreFileName('');
      setRestoreFormat('unknown');
      setRestorePassphrase('');
      onNotify(
        'success',
        'Backup restored',
        format === 'vault'
          ? 'Encrypted vault updated from .vault backup.'
          : `Imported records from .${format} export and encrypted with your Vault PIN.`
      );
    } catch (err) {
      if (err instanceof VaultCryptoError) {
        setRestoreError(err.message);
      } else {
        setRestoreError('Could not restore backup file.');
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
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Appearance &amp; Offline App
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Switch theme or install NEXVAULT for offline access.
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
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]"
      >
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
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500"
          >
            <KeyRound className="h-4 w-4" />
            <span>Change Vault PIN</span>
          </button>

          <button
            type="button"
            onClick={onLockVault}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
          >
            <Lock className="h-4 w-4" />
            <span>Lock Vault Now</span>
          </button>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-violet-500/15">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Export &amp; Restore
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Back up or restore with encrypted <code className="font-mono text-xs">.vault</code>{' '}
              files, or import/export <code className="font-mono text-xs">.json</code>,{' '}
              <code className="font-mono text-xs">.txt</code>, and{' '}
              <code className="font-mono text-xs">.csv</code> files.
            </p>
          </div>
          <Download className="h-5 w-5 shrink-0 text-violet-500" />
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-violet-500/20 dark:bg-[#0D0A1A]">
            <h3 className="font-display text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Backup &amp; Restore
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
              Export an AES-256 encrypted <code className="font-mono">.vault</code> archive, or
              restore any <code className="font-mono">.vault</code>,{' '}
              <code className="font-mono">.json</code>, or{' '}
              <code className="font-mono">.txt</code> export.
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
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-violet-500"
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
                  setRestoreFormat('unknown');
                  setRestorePassphrase('');
                  setRestoreOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Restore Backup</span>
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
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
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
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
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
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-2xl border border-zinc-200 bg-white p-4 sm:p-6 dark:border-violet-500/20 dark:bg-[#130F23]"
      >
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
            onClick={() => setConfirmClearOpen(true)}
            disabled={totalRecords === 0}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 bg-white px-4 text-sm font-medium text-red-600 transition-colors hover:bg-red-50 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-900/60 dark:bg-[#19142B] dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>Clear All Records</span>
          </button>
        </div>
      </motion.section>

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
              <span>
                {plainExportBusy ? 'Preparing...' : `Prepare ${plainExportFormat?.toUpperCase()}`}
              </span>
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
              <span>{vaultExportBusy ? 'Encrypting...' : 'Create .vault'}</span>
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

      {/* Restore Backup Modal (.vault / .json / .txt) */}
      <RecordModal
        isOpen={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        title="Restore Vault Backup"
        subtitle="Replaces your current vault contents from a .vault, .json, or .txt export."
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
              <span>{restoreBusy ? 'Restoring...' : 'Restore Backup'}</span>
            </button>
          </>
        }
      >
        <form id="vault-restore-form" onSubmit={handleRestoreSubmit} className="space-y-4">
          <input
            ref={restoreInputRef}
            type="file"
            onChange={handleRestoreFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={openRestoreFilePicker}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-sm font-medium text-zinc-700 transition-colors hover:border-violet-400 dark:border-violet-500/30 dark:bg-[#0D0A1A] dark:text-zinc-200"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {restoreFileName ? restoreFileName : 'Choose .vault, .json, or .txt file'}
            </span>
          </button>

          {restoreFileText && restoreFormat !== 'unknown' && (
            <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2 text-xs font-medium text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
              <FileCheck2 className="h-4 w-4 shrink-0" />
              <span>Detected: {RESTORE_FORMAT_LABELS[restoreFormat]}</span>
            </div>
          )}

          {restoreFormat === 'vault' && (
            <FieldWrapper label="Backup PIN or Passphrase" htmlFor="settingsRestorePw">
              <SecretInput
                id="settingsRestorePw"
                value={restorePassphrase}
                onChange={(e) => setRestorePassphrase(e.target.value)}
                placeholder="Enter backup PIN or passphrase"
              />
            </FieldWrapper>
          )}

          {(restoreFormat === 'json' || restoreFormat === 'txt') && (
            <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-xs leading-relaxed text-zinc-600 dark:border-violet-500/20 dark:bg-[#0D0A1A] dark:text-zinc-400">
              Imported records will be encrypted on this device with your current Vault PIN.
            </p>
          )}

          {restoreError && (
            <p className="text-xs text-red-600 dark:text-red-400">{restoreError}</p>
          )}
        </form>
      </RecordModal>

      {/* Export Ready Action Modal (Save to Storage vs Share) */}
      <RecordModal
        isOpen={Boolean(pendingExport)}
        onClose={() => {
          if (!exportActionBusy) {
            setPendingExport(null);
            setExportActionError(null);
          }
        }}
        title="Export Ready"
        subtitle={
          pendingExport
            ? `${pendingExport.formatLabel} · ${pendingExport.filename}`
            : undefined
        }
        maxWidthClass="max-w-md"
        footer={
          <button
            type="button"
            disabled={Boolean(exportActionBusy)}
            onClick={() => {
              setPendingExport(null);
              setExportActionError(null);
            }}
            className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
          >
            Close
          </button>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Choose whether to save this file to your device&apos;s Documents storage or open the
            share menu.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={Boolean(exportActionBusy)}
              onClick={handleSaveExportToStorage}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:opacity-60"
            >
              {exportActionBusy === 'save' ? (
                <LoadingSpinner size="sm" />
              ) : (
                <Download className="h-4 w-4 shrink-0" />
              )}
              <span>Save to Storage</span>
            </button>

            <button
              type="button"
              disabled={Boolean(exportActionBusy)}
              onClick={handleSharePreparedExport}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50 disabled:opacity-60 dark:border-violet-500/25 dark:bg-[#19142B] dark:text-zinc-100 dark:hover:bg-[#221B3D]"
            >
              {exportActionBusy === 'share' ? (
                <LoadingSpinner size="sm" />
              ) : (
                <Share2 className="h-4 w-4 shrink-0" />
              )}
              <span>Share</span>
            </button>
          </div>

          {exportActionError && (
            <p className="text-xs text-red-600 dark:text-red-400">{exportActionError}</p>
          )}
        </div>
      </RecordModal>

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
