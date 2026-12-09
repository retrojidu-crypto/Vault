const LOCKOUT_STORAGE_KEY = 'vault_pin_lockout_v1';

export const MAX_ATTEMPTS_BEFORE_COOLDOWN = 5;

export interface LockoutState {
  failedAttempts: number;
  lockedUntil: number | null;
}

const DEFAULT_STATE: LockoutState = {
  failedAttempts: 0,
  lockedUntil: null,
};

export function getLockoutState(): LockoutState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return DEFAULT_STATE;
    const raw = window.localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    const failedAttempts =
      typeof parsed.failedAttempts === 'number' && parsed.failedAttempts >= 0
        ? parsed.failedAttempts
        : 0;
    const lockedUntil =
      typeof parsed.lockedUntil === 'number' && parsed.lockedUntil > Date.now()
        ? parsed.lockedUntil
        : null;
    return { failedAttempts, lockedUntil };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveLockoutState(state: LockoutState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCooldownSecondsForAttempts(failedAttempts: number): number {
  if (failedAttempts < MAX_ATTEMPTS_BEFORE_COOLDOWN) return 0;
  if (failedAttempts === 5) return 30;
  if (failedAttempts <= 7) return 60;
  if (failedAttempts <= 9) return 300; // 5 minutes
  return 900; // 15 minutes
}

export function recordFailedPinAttempt(): LockoutState {
  const prev = getLockoutState();
  const failedAttempts = prev.failedAttempts + 1;
  const cooldownSeconds = getCooldownSecondsForAttempts(failedAttempts);
  const lockedUntil = cooldownSeconds > 0 ? Date.now() + cooldownSeconds * 1000 : null;
  const next: LockoutState = { failedAttempts, lockedUntil };
  saveLockoutState(next);
  return next;
}

export function clearExpiredLockout(): LockoutState {
  const current = getLockoutState();
  if (current.lockedUntil && current.lockedUntil <= Date.now()) {
    const next: LockoutState = {
      failedAttempts: current.failedAttempts,
      lockedUntil: null,
    };
    saveLockoutState(next);
    return next;
  }
  return current;
}

export function resetLockoutState(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(LOCKOUT_STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function formatCooldownRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
