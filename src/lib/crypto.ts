import type { EncryptedVaultEnvelope, VaultStateSnapshot } from './types';

export const PBKDF2_ITERATIONS = 310_000;

export class VaultCryptoError extends Error {
  code: 'INVALID_PASSWORD' | 'CORRUPTED_DATA' | 'CRYPTO_UNAVAILABLE';

  constructor(
    code: 'INVALID_PASSWORD' | 'CORRUPTED_DATA' | 'CRYPTO_UNAVAILABLE',
    message: string
  ) {
    super(message);
    this.name = 'VaultCryptoError';
    this.code = code;
  }
}

function getSubtle(): SubtleCrypto {
  if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) {
    throw new VaultCryptoError(
      'CRYPTO_UNAVAILABLE',
      'Web Crypto API is not available in this browser context.'
    );
  }
  return window.crypto.subtle;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    throw new VaultCryptoError('CORRUPTED_DATA', 'Encrypted payload encoding is invalid.');
  }
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultPayload(
  payload: VaultStateSnapshot,
  password: string
): Promise<EncryptedVaultEnvelope> {
  const subtle = getSubtle();
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(password, salt, PBKDF2_ITERATIONS);

  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(JSON.stringify(payload));
  const encryptedBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    plaintextBytes
  );

  return {
    version: 1,
    app: 'PersonalDigitalVault',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    cipher: 'AES-256-GCM',
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encryptedBuffer)),
    updatedAt: new Date().toISOString(),
  };
}

export function isValidEncryptedEnvelope(input: unknown): input is EncryptedVaultEnvelope {
  if (typeof input !== 'object' || input === null) return false;
  const obj = input as Record<string, unknown>;
  return (
    obj.version === 1 &&
    obj.kdf === 'PBKDF2-SHA256' &&
    typeof obj.iterations === 'number' &&
    obj.iterations >= 10_000 &&
    typeof obj.salt === 'string' &&
    obj.cipher === 'AES-256-GCM' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string'
  );
}

export async function decryptVaultEnvelope(
  envelope: EncryptedVaultEnvelope,
  password: string
): Promise<VaultStateSnapshot> {
  if (!isValidEncryptedEnvelope(envelope)) {
    throw new VaultCryptoError('CORRUPTED_DATA', 'Vault file format is unrecognized.');
  }

  const subtle = getSubtle();
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ciphertext = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(password, salt, envelope.iterations);

  let decryptedBuffer: ArrayBuffer;
  try {
    decryptedBuffer = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
  } catch {
    throw new VaultCryptoError(
      'INVALID_PASSWORD',
      'Incorrect password or tampered vault data.'
    );
  }

  try {
    const jsonText = new TextDecoder().decode(decryptedBuffer);
    const parsed = JSON.parse(jsonText) as Partial<VaultStateSnapshot>;
    return {
      banks: Array.isArray(parsed.banks) ? parsed.banks : [],
      passwords: Array.isArray(parsed.passwords) ? parsed.passwords : [],
      socialAccounts: Array.isArray(parsed.socialAccounts) ? parsed.socialAccounts : [],
      secretCodes: Array.isArray(parsed.secretCodes) ? parsed.secretCodes : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : [],
      customRecords: Array.isArray(parsed.customRecords) ? parsed.customRecords : [],
      activity: Array.isArray(parsed.activity) ? parsed.activity : [],
      preferences: parsed.preferences,
    };
  } catch {
    throw new VaultCryptoError('CORRUPTED_DATA', 'Decrypted vault payload could not be parsed.');
  }
}

export function evaluatePasswordStrength(password: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
} {
  if (!password) return { score: 0, label: 'Enter a password' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;

  if (password.length < 6) {
    return { score: 1, label: 'Too short (minimum 6 characters)' };
  }
  switch (score) {
    case 0:
    case 1:
      return { score: 1, label: 'Weak' };
    case 2:
      return { score: 2, label: 'Fair' };
    case 3:
      return { score: 3, label: 'Strong' };
    default:
      return { score: 4, label: 'Very Strong' };
  }
}
