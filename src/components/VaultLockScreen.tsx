import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Delete, FileCheck2, Lock, Upload } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { FieldWrapper, SecretInput } from './FormPrimitives';
import { LoadingSpinner } from './LoadingSpinner';
import { RecordModal } from './RecordModal';
import { VaultCryptoError } from '../lib/crypto';
import {
  type BackupFileFormat,
  detectBackupFileFormat,
  restoreBackupFromText,
} from '../lib/export-import';
import {
  clearExpiredLockout,
  formatCooldownRemaining,
  getLockoutState,
  MAX_ATTEMPTS_BEFORE_COOLDOWN,
  recordFailedPinAttempt,
  resetLockoutState,
} from '../lib/lockout';
import type { VaultStateSnapshot } from '../lib/types';
import { cn } from '../lib/utils';

interface VaultLockScreenProps {
  mode: 'setup' | 'unlock';
  legacyRecordCount: number;
  onCreateVault: (password: string) => Promise<void>;
  onUnlockVault: (password: string) => Promise<void>;
  onRestoreBackup: (
    snapshot: VaultStateSnapshot,
    newPassword: string,
    formatLabel: string
  ) => Promise<void>;
  onWipeVault: () => Promise<void>;
}

const PIN_LENGTH = 6;
const RESET_HOLD_MS = 5000;

const FORMAT_LABELS: Record<Exclude<BackupFileFormat, 'unknown'>, string> = {
  vault: 'Encrypted .vault backup',
  json: 'Unencrypted .json export',
  txt: 'Unencrypted .txt export',
};

export function VaultLockScreen({
  mode,
  legacyRecordCount,
  onCreateVault,
  onUnlockVault,
  onRestoreBackup,
  onWipeVault,
}: VaultLockScreenProps) {
  const [pin, setPin] = useState('');
  const [setupStep, setSetupStep] = useState<'create' | 'confirm'>('create');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [busyMessage, setBusyMessage] = useState('Unlocking...');

  // Phone-style lockout restrictions
  const [failedAttempts, setFailedAttempts] = useState<number>(() => getLockoutState().failedAttempts);
  const [lockedUntil, setLockedUntil] = useState<number | null>(() => getLockoutState().lockedUntil);
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    const until = getLockoutState().lockedUntil;
    return until ? Math.max(0, until - Date.now()) : 0;
  });

  const [restoreOpen, setRestoreOpen] = useState(false);
  const [backupFileText, setBackupFileText] = useState<string | null>(null);
  const [backupFileName, setBackupFileName] = useState('');
  const [backupFormat, setBackupFormat] = useState<BackupFileFormat>('unknown');
  const [backupPassword, setBackupPassword] = useState('');
  const [newVaultPin, setNewVaultPin] = useState('');
  const [confirmNewVaultPin, setConfirmNewVaultPin] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [confirmWipeOpen, setConfirmWipeOpen] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isLockedOut = mode === 'unlock' && lockedUntil !== null && remainingMs > 0;

  const cancelLockHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const startLockHold = useCallback(() => {
    if (mode !== 'unlock' || busy || restoreOpen || confirmWipeOpen) return;
    cancelLockHold();
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      setConfirmWipeOpen(true);
    }, RESET_HOLD_MS);
  }, [mode, busy, restoreOpen, confirmWipeOpen, cancelLockHold]);

  useEffect(() => {
    return () => cancelLockHold();
  }, [cancelLockHold]);

  useEffect(() => {
    if (mode !== 'unlock' || busy || restoreOpen || confirmWipeOpen) {
      cancelLockHold();
    }
  }, [mode, busy, restoreOpen, confirmWipeOpen, cancelLockHold]);

  // Countdown tick while locked out
  useEffect(() => {
    if (!lockedUntil) {
      setRemainingMs(0);
      return;
    }

    const updateCountdown = () => {
      const diff = lockedUntil - Date.now();
      if (diff <= 0) {
        const refreshed = clearExpiredLockout();
        setLockedUntil(refreshed.lockedUntil);
        setRemainingMs(0);
        setError(null);
      } else {
        setRemainingMs(diff);
      }
    };

    updateCountdown();
    const interval = window.setInterval(updateCountdown, 250);
    return () => window.clearInterval(interval);
  }, [lockedUntil]);

  const triggerError = useCallback((msg: string) => {
    setError(msg);
    setPin('');
    setShakeKey((k) => k + 1);
  }, []);

  const submitPin = useCallback(
    async (enteredPin: string) => {
      if (busy || isLockedOut) return;
      setError(null);

      if (mode === 'setup') {
        if (setupStep === 'create') {
          setFirstPin(enteredPin);
          setPin('');
          setSetupStep('confirm');
          return;
        }
        if (enteredPin !== firstPin) {
          setSetupStep('create');
          setFirstPin('');
          triggerError('PINs did not match');
          return;
        }

        setBusy(true);
        setBusyMessage('Encrypting vault...');
        try {
          await onCreateVault(enteredPin);
          resetLockoutState();
        } catch (err) {
          triggerError(err instanceof Error ? err.message : 'Could not create vault.');
        } finally {
          setBusy(false);
        }
        return;
      }

      setBusy(true);
      setBusyMessage('Unlocking...');
      try {
        await onUnlockVault(enteredPin);
        resetLockoutState();
        setFailedAttempts(0);
        setLockedUntil(null);
        setPin('');
      } catch (err) {
        if (err instanceof VaultCryptoError) {
          const updated = recordFailedPinAttempt();
          setFailedAttempts(updated.failedAttempts);
          setLockedUntil(updated.lockedUntil);
          if (updated.lockedUntil) {
            setRemainingMs(Math.max(0, updated.lockedUntil - Date.now()));
            triggerError('Too many wrong attempts');
          } else {
            const left = Math.max(1, MAX_ATTEMPTS_BEFORE_COOLDOWN - updated.failedAttempts);
            triggerError(`Incorrect PIN · ${left} ${left === 1 ? 'try' : 'tries'} left`);
          }
        } else {
          triggerError('Unable to decrypt vault.');
        }
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      isLockedOut,
      mode,
      setupStep,
      firstPin,
      onCreateVault,
      onUnlockVault,
      triggerError,
    ]
  );

  const handleDigitPress = useCallback(
    (digit: string) => {
      if (busy || isLockedOut || restoreOpen || confirmWipeOpen) return;
      setError(null);
      setPin((prev) => {
        if (prev.length >= PIN_LENGTH) return prev;
        const next = prev + digit;
        if (next.length === PIN_LENGTH) {
          window.setTimeout(() => {
            void submitPin(next);
          }, 80);
        }
        return next;
      });
    },
    [busy, isLockedOut, restoreOpen, confirmWipeOpen, submitPin]
  );

  const handleBackspace = useCallback(() => {
    if (busy || isLockedOut || restoreOpen || confirmWipeOpen) return;
    setError(null);
    setPin((prev) => prev.slice(0, -1));
  }, [busy, isLockedOut, restoreOpen, confirmWipeOpen]);

  // Hardware keyboard support
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (restoreOpen || confirmWipeOpen || isLockedOut) return;
      if (/^[0-9]$/.test(event.key)) {
        handleDigitPress(event.key);
      } else if (event.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleDigitPress, handleBackspace, restoreOpen, confirmWipeOpen, isLockedOut]);

  const openRestoreModal = () => {
    setBackupFileText(null);
    setBackupFileName('');
    setBackupFormat('unknown');
    setBackupPassword('');
    setNewVaultPin('');
    setConfirmNewVaultPin('');
    setRestoreError(null);
    setRestoreOpen(true);
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const detected = detectBackupFileFormat(text, file.name);
      setBackupFileText(text);
      setBackupFileName(file.name);
      setBackupFormat(detected);
      setBackupPassword('');
      setNewVaultPin('');
      setConfirmNewVaultPin('');
      setRestoreError(
        detected === 'unknown'
          ? 'Unrecognized file format. Choose a NEXVAULT .vault, .json, or .txt backup.'
          : null
      );
    } catch {
      setRestoreError('Could not read selected backup file.');
    }
  };

  const backupUsesCustomPassphrase =
    backupFormat === 'vault' &&
    backupPassword.length > 0 &&
    !/^\d{6}$/.test(backupPassword);

  const requiresNewSixDigitPin =
    backupFormat === 'json' || backupFormat === 'txt' || backupUsesCustomPassphrase;

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestoreError(null);

    if (!backupFileText) {
      setRestoreError('Choose a .vault, .json, or .txt backup file first.');
      return;
    }

    if (backupFormat === 'unknown') {
      setRestoreError('Unrecognized backup file. Choose a valid .vault, .json, or .txt export.');
      return;
    }

    if (backupFormat === 'vault' && !backupPassword) {
      setRestoreError('Enter the backup PIN or passphrase.');
      return;
    }

    let resolvedVaultPin = backupPassword;
    if (requiresNewSixDigitPin) {
      if (!/^\d{6}$/.test(newVaultPin)) {
        setRestoreError('Set a 6-digit Vault PIN (0–9) to protect the restored vault.');
        return;
      }
      if (newVaultPin !== confirmNewVaultPin) {
        setRestoreError('New 6-digit PINs do not match.');
        return;
      }
      resolvedVaultPin = newVaultPin;
    }

    setRestoreBusy(true);
    try {
      const { snapshot, format } = await restoreBackupFromText(
        backupFileText,
        backupPassword,
        backupFileName
      );
      await onRestoreBackup(snapshot, resolvedVaultPin, `.${format} backup`);
      resetLockoutState();
      setRestoreOpen(false);
    } catch (err) {
      if (err instanceof VaultCryptoError) {
        setRestoreError(err.message);
      } else {
        setRestoreError('Failed to restore backup file.');
      }
    } finally {
      setRestoreBusy(false);
    }
  };

  const heading =
    mode === 'setup'
      ? setupStep === 'create'
        ? 'Create Pin'
        : 'Confirm Pin'
      : 'Pin Unlock';

  const keypadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <div className="vault-ambient-bg pt-safe pb-safe flex min-h-dvh flex-col items-center justify-center overflow-y-auto px-4 py-6 text-zinc-900 sm:py-8 dark:text-zinc-100">
      <motion.main
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="flex w-full max-w-sm flex-col items-center"
      >
        <div className="flex min-h-[40px] items-center justify-center gap-2.5">
          <AnimatePresence mode="wait" initial={false}>
            <motion.h1
              key={heading}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="font-display text-3xl font-medium tracking-tight text-zinc-900 dark:text-white"
            >
              {heading}
            </motion.h1>
          </AnimatePresence>
          {mode === 'unlock' && (
            <button
              type="button"
              disabled={busy}
              onPointerDown={(e) => {
                e.preventDefault();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  // Ignore if pointer capture is unsupported
                }
                startLockHold();
              }}
              onPointerUp={cancelLockHold}
              onPointerCancel={cancelLockHold}
              onLostPointerCapture={cancelLockHold}
              onContextMenu={(e) => e.preventDefault()}
              aria-label="Vault lock"
              className="relative inline-flex h-9 w-9 touch-none select-none items-center justify-center rounded-full text-zinc-700 disabled:opacity-50 dark:text-violet-300"
            >
              <Lock className="h-5 w-5 text-zinc-700 dark:text-violet-300" />
            </button>
          )}
        </div>

        {mode === 'setup' && legacyRecordCount > 0 && (
          <div className="mt-3 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-1.5 text-center text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
            Migrating {legacyRecordCount} records
          </div>
        )}

        {/* 6 Rounded Square PIN Boxes */}
        <motion.div
          key={shakeKey}
          animate={
            shakeKey > 0
              ? { x: [0, -10, 10, -8, 8, -4, 4, 0] }
              : { x: 0 }
          }
          transition={{ duration: 0.35 }}
          className="mt-6 flex w-full max-w-[320px] items-center justify-center gap-1.5 sm:mt-7 sm:gap-2.5"
          aria-label="6-digit PIN entry display"
        >
          {Array.from({ length: PIN_LENGTH }).map((_, index) => {
            const filled = index < pin.length;
            const active = index === pin.length && !busy && !isLockedOut;
            return (
              <motion.div
                key={index}
                animate={filled ? { scale: [1, 1.07, 1] } : { scale: 1 }}
                transition={{ duration: 0.14 }}
                className={cn(
                  'flex h-12 flex-1 max-w-[48px] items-center justify-center rounded-2xl border transition-colors duration-150 sm:h-14',
                  isLockedOut
                    ? 'border-red-400/35 bg-red-950/20'
                    : filled
                      ? 'border-violet-500 bg-violet-600/15 dark:border-violet-400/70 dark:bg-[#1E1635]'
                      : active
                        ? 'border-violet-400/60 bg-white/70 dark:border-violet-400/45 dark:bg-[#141024]'
                        : 'border-zinc-300 bg-white/50 dark:border-violet-400/20 dark:bg-[#120E20]'
                )}
              >
                {filled && (
                  <motion.span
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.12 }}
                    className="h-2.5 w-2.5 rounded-full bg-violet-600 dark:bg-violet-300"
                  />
                )}
              </motion.div>
            );
          })}
        </motion.div>

        {/* Feedback / Lockout Countdown / Loading Spinner */}
        <div className="mt-3.5 flex min-h-[28px] items-center justify-center sm:mt-4">
          <AnimatePresence mode="wait">
            {busy ? (
              <motion.div
                key="busy"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <LoadingSpinner size="sm" label={busyMessage} />
              </motion.div>
            ) : isLockedOut ? (
              <motion.div
                key="lockout"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                role="alert"
                className="inline-flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/10 px-3.5 py-1 text-xs font-medium text-red-500 dark:text-red-300"
              >
                <Lock className="h-3.5 w-3.5 shrink-0" />
                <span className="font-mono tabular-nums">
                  Locked · Try again in {formatCooldownRemaining(remainingMs)}
                </span>
              </motion.div>
            ) : error ? (
              <motion.p
                key={`err-${error}`}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                role="alert"
                className="text-xs font-medium text-red-500 dark:text-red-400"
              >
                {error}
              </motion.p>
            ) : failedAttempts > 0 && mode === 'unlock' ? (
              <motion.p
                key="attempts"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-xs text-zinc-500 dark:text-zinc-400"
              >
                {Math.max(1, MAX_ATTEMPTS_BEFORE_COOLDOWN - failedAttempts)} attempts left before
                timer
              </motion.p>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Action Pill Buttons */}
        <div className="mt-4 flex w-full max-w-[270px] flex-col gap-2.5 sm:mt-5 sm:gap-3">
          <AnimatePresence initial={false}>
            {mode === 'setup' && setupStep === 'confirm' && (
              <motion.button
                key="start-over"
                type="button"
                disabled={busy}
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: 48, y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => {
                  setSetupStep('create');
                  setFirstPin('');
                  setPin('');
                  setError(null);
                }}
                className="w-full overflow-hidden rounded-full border border-zinc-200 bg-white/80 text-sm font-medium text-zinc-800 transition-transform duration-100 hover:bg-white active:scale-[0.98] disabled:opacity-50 dark:border-violet-400/15 dark:bg-[#18132B] dark:text-zinc-100 dark:hover:bg-[#211A3A]"
              >
                Start Over
              </motion.button>
            )}
          </AnimatePresence>

          <button
            type="button"
            disabled={busy}
            onClick={openRestoreModal}
            className="h-12 w-full rounded-full border border-zinc-200 bg-white/80 text-sm font-medium text-zinc-800 transition-transform duration-100 hover:bg-white active:scale-[0.98] disabled:opacity-50 dark:border-violet-400/15 dark:bg-[#18132B] dark:text-zinc-100 dark:hover:bg-[#211A3A]"
          >
            Restore Backup
          </button>
        </div>

        {/* 3x4 Custom Numeric Keypad */}
        <div className="mt-6 grid w-full max-w-[310px] grid-cols-3 gap-2.5 sm:mt-7 sm:gap-3">
          {keypadRows.flat().map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={busy || isLockedOut}
              onClick={() => handleDigitPress(digit)}
              className="flex h-13 items-center justify-center rounded-full border border-zinc-200 bg-white/85 text-xl font-medium text-zinc-900 transition-all duration-100 hover:bg-white active:scale-95 active:bg-violet-500/20 disabled:opacity-35 sm:h-14 dark:border-violet-400/10 dark:bg-[#151126] dark:text-white dark:hover:bg-[#1D1734] dark:active:bg-violet-500/30"
            >
              {digit}
            </button>
          ))}

          <div aria-hidden="true" />

          <button
            type="button"
            disabled={busy || isLockedOut}
            onClick={() => handleDigitPress('0')}
            className="flex h-13 items-center justify-center rounded-full border border-zinc-200 bg-white/85 text-xl font-medium text-zinc-900 transition-all duration-100 hover:bg-white active:scale-95 active:bg-violet-500/20 disabled:opacity-35 sm:h-14 dark:border-violet-400/10 dark:bg-[#151126] dark:text-white dark:hover:bg-[#1D1734] dark:active:bg-violet-500/30"
          >
            0
          </button>

          <button
            type="button"
            disabled={busy || isLockedOut}
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex h-13 items-center justify-center rounded-full border border-zinc-200 bg-white/85 text-zinc-800 transition-all duration-100 hover:bg-white active:scale-95 active:bg-violet-500/20 disabled:opacity-35 sm:h-14 dark:border-violet-400/10 dark:bg-[#151126] dark:text-white dark:hover:bg-[#1D1734] dark:active:bg-violet-500/30"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </motion.main>

      <RecordModal
        isOpen={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        title="Restore Vault Backup"
        subtitle="Supports encrypted .vault files as well as .json and .txt exports."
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
              form="lock-restore-form"
              disabled={restoreBusy}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {restoreBusy && <LoadingSpinner size="sm" />}
              <span>{restoreBusy ? 'Restoring...' : 'Restore'}</span>
            </button>
          </>
        }
      >
        <form id="lock-restore-form" onSubmit={handleRestoreSubmit} className="space-y-4">
          {mode === 'unlock' && (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Restoring replaces the encrypted vault currently saved on this device.</span>
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            onChange={handleBackupFileSelected}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-sm font-medium text-zinc-700 transition-colors hover:border-violet-400 dark:border-violet-500/30 dark:bg-[#0D0A1A] dark:text-zinc-200"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span className="truncate">
              {backupFileName || 'Select .vault, .json, or .txt file'}
            </span>
          </button>

          {backupFileText && backupFormat !== 'unknown' && (
            <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-3 py-2 text-xs font-medium text-violet-800 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-200">
              <FileCheck2 className="h-4 w-4 shrink-0" />
              <span>Detected: {FORMAT_LABELS[backupFormat]}</span>
            </div>
          )}

          {backupFormat === 'vault' && (
            <FieldWrapper
              label="Backup PIN or Passphrase"
              htmlFor="restoreBackupPass"
              hint={
                /^\d{6}$/.test(backupPassword)
                  ? 'This 6-digit PIN will also be set as your Vault PIN.'
                  : undefined
              }
            >
              <SecretInput
                id="restoreBackupPass"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="Enter backup PIN or passphrase"
              />
            </FieldWrapper>
          )}

          {requiresNewSixDigitPin && (
            <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-violet-500/20 dark:bg-[#0E0A1C]">
              <p className="text-xs text-zinc-600 dark:text-zinc-400">
                Set a 6-digit PIN to encrypt the restored vault on this device.
              </p>
              <FieldWrapper label="New 6-Digit Vault PIN" htmlFor="restoreNewPin">
                <SecretInput
                  id="restoreNewPin"
                  inputMode="numeric"
                  maxLength={6}
                  value={newVaultPin}
                  onChange={(e) => setNewVaultPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6 digits"
                />
              </FieldWrapper>
              <FieldWrapper label="Confirm 6-Digit PIN" htmlFor="restoreConfirmNewPin">
                <SecretInput
                  id="restoreConfirmNewPin"
                  inputMode="numeric"
                  maxLength={6}
                  value={confirmNewVaultPin}
                  onChange={(e) =>
                    setConfirmNewVaultPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="Re-enter 6 digits"
                />
              </FieldWrapper>
            </div>
          )}

          {restoreError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{restoreError}</span>
            </div>
          )}
        </form>
      </RecordModal>

      <ConfirmDialog
        isOpen={confirmWipeOpen}
        onClose={() => setConfirmWipeOpen(false)}
        onConfirm={() => {
          resetLockoutState();
          setFailedAttempts(0);
          setLockedUntil(null);
          void onWipeVault();
          setPin('');
          setError(null);
        }}
        title="Reset encrypted vault?"
        description="This permanently deletes the encrypted vault stored on this device so you can create a new 6-digit PIN."
        confirmLabel="Reset Vault"
      />
    </div>
  );
}
