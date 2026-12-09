import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  decryptVaultEnvelope,
  encryptVaultPayload,
  isValidEncryptedEnvelope,
  VaultCryptoError,
} from './crypto';
import { normalizeVaultSnapshot } from './storage';
import type {
  BankRecord,
  CardType,
  CustomCardLine,
  CustomCategory,
  CustomRecord,
  NoteRecord,
  PasswordRecord,
  RecoveryContact,
  SecretCodeRecord,
  SocialAccountRecord,
  VaultStateSnapshot,
} from './types';
import { generateId, getEffectiveSocialRecoveryContacts } from './utils';

export type BackupFileFormat = 'vault' | 'json' | 'txt' | 'unknown';

export interface PreparedExportFile {
  filename: string;
  content: string;
  mimeType: string;
  formatLabel: string;
}

export interface SaveExportResult {
  savedToDocuments: boolean;
  locationLabel: string;
}

export interface ShareExportResult {
  shared: boolean;
  cancelled?: boolean;
}

const DOCUMENTS_EXPORT_DIR = 'NEXVAULT';

async function saveToDocumentsFolder(filename: string, content: string): Promise<string | null> {
  const relativePath = `${DOCUMENTS_EXPORT_DIR}/${filename}`;
  try {
    await Filesystem.writeFile({
      path: relativePath,
      data: content,
      directory: Directory.Documents,
      encoding: Encoding.UTF8,
      recursive: true,
    });
    return `Documents/${relativePath}`;
  } catch {
    try {
      const perms = await Filesystem.checkPermissions();
      if (perms.publicStorage !== 'granted') {
        const requested = await Filesystem.requestPermissions();
        if (requested.publicStorage !== 'granted') {
          return null;
        }
      }
      await Filesystem.writeFile({
        path: relativePath,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
      return `Documents/${relativePath}`;
    } catch {
      return null;
    }
  }
}

export async function saveExportToStorage(
  exportFile: PreparedExportFile
): Promise<SaveExportResult> {
  if (Capacitor.isNativePlatform()) {
    const documentsPath = await saveToDocumentsFolder(exportFile.filename, exportFile.content);
    if (!documentsPath) {
      throw new Error('Could not save file to Documents storage.');
    }
    return {
      savedToDocuments: true,
      locationLabel: documentsPath,
    };
  }

  const blob = new Blob([exportFile.content], { type: exportFile.mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFile.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    savedToDocuments: false,
    locationLabel: exportFile.filename,
  };
}

export async function shareExportFile(
  exportFile: PreparedExportFile
): Promise<ShareExportResult> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Filesystem.writeFile({
        path: exportFile.filename,
        data: exportFile.content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      const { uri } = await Filesystem.getUri({
        path: exportFile.filename,
        directory: Directory.Cache,
      });
      await Share.share({
        title: exportFile.filename,
        text: `NEXVAULT export (${exportFile.filename})`,
        url: uri,
        dialogTitle: 'Share exported vault file',
      });
      return { shared: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return { shared: false, cancelled: true };
      }
      throw err;
    }
  }

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof File !== 'undefined'
  ) {
    const file = new File([exportFile.content], exportFile.filename, { type: exportFile.mimeType });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: exportFile.filename,
          files: [file],
        });
        return { shared: true };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return { shared: false, cancelled: true };
        }
        throw err;
      }
    }
  }

  throw new Error('Share menu is not supported in this browser. Use Save to Storage instead.');
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function prepareEncryptedVaultExport(
  vault: VaultStateSnapshot,
  passphrase: string
): Promise<PreparedExportFile> {
  const envelope = await encryptVaultPayload(vault, passphrase);
  return {
    filename: `nexvault-${dateStamp()}.vault`,
    content: JSON.stringify(envelope, null, 2),
    mimeType: 'application/octet-stream',
    formatLabel: 'Encrypted Backup (.vault)',
  };
}

export function preparePlainJsonExport(vault: VaultStateSnapshot): PreparedExportFile {
  const payload = {
    app: 'NEXVAULT',
    exportedAt: new Date().toISOString(),
    warning: 'UNENCRYPTED EXPORT - STORE SECURELY',
    collections: {
      banks: vault.banks,
      passwords: vault.passwords,
      socialAccounts: vault.socialAccounts,
      secretCodes: vault.secretCodes,
      notes: vault.notes,
      customCategories: vault.customCategories ?? [],
      customRecords: vault.customRecords ?? [],
    },
  };
  return {
    filename: `nexvault-${dateStamp()}.json`,
    content: JSON.stringify(payload, null, 2),
    mimeType: 'application/json',
    formatLabel: 'Plain JSON (.json)',
  };
}

export function preparePlainTxtExport(vault: VaultStateSnapshot): PreparedExportFile {
  const lines: string[] = [];
  const hr = '------------------------------------------------------------';
  const customCategories = vault.customCategories ?? [];
  const customRecords = vault.customRecords ?? [];

  lines.push('NEXVAULT - UNENCRYPTED TEXT EXPORT');
  lines.push(`Exported: ${new Date().toLocaleString()}`);
  lines.push(
    `Totals: ${vault.banks.length} Banks | ${vault.passwords.length} Passwords | ${vault.socialAccounts.length} Social | ${vault.secretCodes.length} Codes | ${vault.notes.length} Notes | ${customRecords.length} Custom`
  );
  lines.push('WARNING: This file contains plaintext data. Keep it secure.');
  lines.push('');

  const pushExtras = (
    recoveryContacts?: Array<{ type: string; label?: string; value: string }>,
    customLines?: Array<{ label: string; value: string }>
  ) => {
    recoveryContacts?.forEach((rc, idx) => {
      if (!rc.value.trim()) return;
      const prefix = rc.type === 'email' ? 'Recovery Email' : 'Recovery Phone';
      const lbl = rc.label?.trim() ? `${prefix} (${rc.label.trim()})` : `${prefix} #${idx + 1}`;
      lines.push(`${lbl} : ${rc.value}`);
    });
    customLines?.forEach((cl, idx) => {
      if (!cl.value.trim() && !cl.label.trim()) return;
      lines.push(`${cl.label.trim() || `Custom Line #${idx + 1}`} : ${cl.value}`);
    });
  };

  lines.push('=== 1. BANK DETAILS ===');
  if (vault.banks.length === 0) {
    lines.push('(No bank records)');
  } else {
    vault.banks.forEach((b, i) => {
      lines.push(hr);
      lines.push(`[${i + 1}] ${b.bankName} (${b.accountType})`);
      lines.push(`Account Holder : ${b.accountHolder}`);
      lines.push(`Account Number : ${b.accountNumber}`);
      lines.push(`Routing Number : ${b.routingNumber}`);
      lines.push(`Branch         : ${b.branch || '-'}`);
      lines.push(
        `Card           : ${b.cardNickname || '-'} (${b.cardType}${b.expiry ? `, Exp ${b.expiry}` : ''})`
      );
      pushExtras(b.recoveryContacts, b.customLines);
      lines.push(`Notes          : ${b.notes || '-'}`);
    });
  }
  lines.push('');

  lines.push('=== 2. PASSWORD MANAGER ===');
  if (vault.passwords.length === 0) {
    lines.push('(No password records)');
  } else {
    vault.passwords.forEach((p, i) => {
      lines.push(hr);
      lines.push(`[${i + 1}] ${p.website} (${p.category})`);
      lines.push(`URL      : ${p.url}`);
      lines.push(`Username : ${p.username || '-'}`);
      lines.push(`Email    : ${p.email || '-'}`);
      lines.push(`Password : ${p.password}`);
      pushExtras(p.recoveryContacts, p.customLines);
      lines.push(`Notes    : ${p.notes || '-'}`);
    });
  }
  lines.push('');

  lines.push('=== 3. SOCIAL ACCOUNTS ===');
  if (vault.socialAccounts.length === 0) {
    lines.push('(No social account records)');
  } else {
    vault.socialAccounts.forEach((s, i) => {
      lines.push(hr);
      lines.push(`[${i + 1}] ${s.platform} (${s.username})`);
      lines.push(`Profile URL    : ${s.profileUrl || '-'}`);
      lines.push(`Email          : ${s.email}`);
      lines.push(`Password       : ${s.password}`);
      pushExtras(getEffectiveSocialRecoveryContacts(s), s.customLines);
      lines.push(`Notes          : ${s.notes || '-'}`);
    });
  }
  lines.push('');

  lines.push('=== 4. SECRET CODES ===');
  if (vault.secretCodes.length === 0) {
    lines.push('(No secret code records)');
  } else {
    vault.secretCodes.forEach((c, i) => {
      lines.push(hr);
      lines.push(`[${i + 1}] ${c.title} (${c.category})`);
      lines.push(`Service     : ${c.service}`);
      lines.push(`Code Value  : ${c.value}`);
      lines.push(`Description : ${c.description || '-'}`);
      pushExtras(c.recoveryContacts, c.customLines);
      lines.push(`Notes       : ${c.notes || '-'}`);
    });
  }
  lines.push('');

  lines.push('=== 5. PRIVATE NOTES ===');
  if (vault.notes.length === 0) {
    lines.push('(No private notes)');
  } else {
    vault.notes.forEach((n, i) => {
      lines.push(hr);
      lines.push(`[${i + 1}] ${n.title} (${n.category})`);
      lines.push(`Tags    : ${n.tags.join(', ') || '-'}`);
      lines.push(`Updated : ${n.updatedAt}`);
      pushExtras(undefined, n.customLines);
      lines.push('Content :');
      lines.push(n.description);
    });
  }

  if (customCategories.length > 0 || customRecords.length > 0) {
    lines.push('');
    lines.push('=== 6. CUSTOM CATEGORIES ===');
    const categoryNameMap = new Map(customCategories.map((c) => [c.id, c.name]));
    if (customRecords.length === 0) {
      lines.push('(No custom category records)');
    } else {
      customRecords.forEach((r, i) => {
        lines.push(hr);
        lines.push(`[${i + 1}] ${r.title} (${categoryNameMap.get(r.categoryId) ?? 'Custom'})`);
        pushExtras(r.recoveryContacts, r.customLines);
        lines.push(`Notes : ${r.notes || '-'}`);
      });
    }
  }

  return {
    filename: `nexvault-${dateStamp()}.txt`,
    content: lines.join('\n'),
    mimeType: 'text/plain;charset=utf-8',
    formatLabel: 'Readable Report (.txt)',
  };
}

function csvCell(value: string): string {
  const safe = value ?? '';
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function preparePlainCsvExport(vault: VaultStateSnapshot): PreparedExportFile {
  const headers = [
    'Collection',
    'Title',
    'Primary_Identifier',
    'Secondary_Identifier',
    'Secret_Value',
    'Category_Or_Type',
    'URL',
    'Recovery_Contacts',
    'Branch_Or_Routing',
    'Expiry',
    'Custom_Lines',
    'Notes',
    'Created_At',
    'Updated_At',
  ];

  const rows: string[][] = [headers];

  const formatRecoveryCsv = (
    contacts?: Array<{ type: string; label?: string; value: string }>
  ) =>
    (contacts ?? [])
      .filter((c) => c.value.trim())
      .map((c) => `${c.type}${c.label ? `(${c.label})` : ''}: ${c.value}`)
      .join(' | ');

  const formatCustomLinesCsv = (customLines?: Array<{ label: string; value: string }>) =>
    (customLines ?? [])
      .filter((l) => l.value.trim() || l.label.trim())
      .map((l) => `${l.label || 'Line'}: ${l.value}`)
      .join(' | ');

  vault.banks.forEach((b) => {
    rows.push([
      'Bank Details',
      b.bankName,
      b.accountHolder,
      b.cardNickname,
      b.accountNumber,
      `${b.accountType} / ${b.cardType}`,
      '',
      formatRecoveryCsv(b.recoveryContacts),
      [b.routingNumber, b.branch].filter(Boolean).join(' / '),
      b.expiry,
      formatCustomLinesCsv(b.customLines),
      b.notes,
      b.createdAt,
      b.updatedAt,
    ]);
  });

  vault.passwords.forEach((p) => {
    rows.push([
      'Password Manager',
      p.website,
      p.username,
      p.email,
      p.password,
      p.category,
      p.url,
      formatRecoveryCsv(p.recoveryContacts),
      '',
      '',
      formatCustomLinesCsv(p.customLines),
      p.notes,
      p.createdAt,
      p.updatedAt,
    ]);
  });

  vault.socialAccounts.forEach((s) => {
    rows.push([
      'Social Accounts',
      s.platform,
      s.username,
      s.email,
      s.password,
      s.platform,
      s.profileUrl,
      formatRecoveryCsv(getEffectiveSocialRecoveryContacts(s)),
      '',
      '',
      formatCustomLinesCsv(s.customLines),
      s.notes,
      s.createdAt,
      s.updatedAt,
    ]);
  });

  vault.secretCodes.forEach((c) => {
    rows.push([
      'Secret Codes',
      c.title,
      c.service,
      c.description,
      c.value,
      c.category,
      '',
      formatRecoveryCsv(c.recoveryContacts),
      '',
      '',
      formatCustomLinesCsv(c.customLines),
      c.notes,
      c.createdAt,
      c.updatedAt,
    ]);
  });

  vault.notes.forEach((n) => {
    rows.push([
      'Private Notes',
      n.title,
      n.category,
      n.tags.join('; '),
      '',
      n.category,
      '',
      '',
      '',
      '',
      formatCustomLinesCsv(n.customLines),
      n.description,
      n.createdAt,
      n.updatedAt,
    ]);
  });

  const catNames = new Map((vault.customCategories ?? []).map((c) => [c.id, c.name]));
  (vault.customRecords ?? []).forEach((r) => {
    rows.push([
      catNames.get(r.categoryId) ?? 'Custom Category',
      r.title,
      '',
      '',
      '',
      catNames.get(r.categoryId) ?? 'Custom',
      '',
      formatRecoveryCsv(r.recoveryContacts),
      '',
      '',
      formatCustomLinesCsv(r.customLines),
      r.notes,
      r.createdAt,
      r.updatedAt,
    ]);
  });

  const csvText = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  return {
    filename: `nexvault-${dateStamp()}.csv`,
    content: csvText,
    mimeType: 'text/csv;charset=utf-8',
    formatLabel: 'Spreadsheet (.csv)',
  };
}

function isPlainJsonCollectionContainer(input: unknown): input is Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return false;
  const obj = input as Record<string, unknown>;
  const root =
    obj.collections && typeof obj.collections === 'object' && !Array.isArray(obj.collections)
      ? (obj.collections as Record<string, unknown>)
      : obj;

  return (
    Array.isArray(root.banks) ||
    Array.isArray(root.passwords) ||
    Array.isArray(root.socialAccounts) ||
    Array.isArray(root.secretCodes) ||
    Array.isArray(root.notes) ||
    Array.isArray(root.customCategories) ||
    Array.isArray(root.customRecords)
  );
}

const TXT_SECTION_PATTERNS = [
  /^===\s*1\.\s*BANK DETAILS\s*===/im,
  /^===\s*2\.\s*PASSWORD MANAGER\s*===/im,
  /^===\s*3\.\s*SOCIAL ACCOUNTS\s*===/im,
  /^===\s*4\.\s*SECRET CODES\s*===/im,
  /^===\s*5\.\s*PRIVATE NOTES\s*===/im,
  /^===\s*6\.\s*CUSTOM CATEGORIES\s*===/im,
];

function looksLikeVaultTxtExport(rawText: string): boolean {
  if (
    /NEXVAULT\s*-\s*UNENCRYPTED TEXT EXPORT/i.test(rawText) ||
    /PERSONAL DIGITAL VAULT\s*-\s*UNENCRYPTED TEXT EXPORT/i.test(rawText)
  ) {
    return true;
  }
  return TXT_SECTION_PATTERNS.some((pattern) => pattern.test(rawText));
}

export function detectBackupFileFormat(rawText: string, filename = ''): BackupFileFormat {
  const trimmed = rawText.trim();
  if (!trimmed) return 'unknown';

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (isValidEncryptedEnvelope(parsed)) {
      return 'vault';
    }
    if (isPlainJsonCollectionContainer(parsed)) {
      return 'json';
    }
  } catch {
    // Not JSON; check TXT format below
  }

  if (looksLikeVaultTxtExport(trimmed)) {
    return 'txt';
  }

  const lower = filename.toLowerCase();
  if (lower.endsWith('.vault')) return 'vault';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.txt')) return 'txt';

  return 'unknown';
}

export async function parseAndDecryptBackupFile(
  rawText: string,
  passphrase: string
): Promise<VaultStateSnapshot> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new VaultCryptoError('CORRUPTED_DATA', 'The selected file is not a valid .vault backup.');
  }

  if (!isValidEncryptedEnvelope(parsed)) {
    throw new VaultCryptoError(
      'CORRUPTED_DATA',
      'Unrecognized backup format. Expected an encrypted .vault file.'
    );
  }

  return decryptVaultEnvelope(parsed, passphrase);
}

export function parsePlainJsonBackupFile(rawText: string): VaultStateSnapshot {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new VaultCryptoError('CORRUPTED_DATA', 'The selected JSON file is not valid JSON.');
  }

  if (!isPlainJsonCollectionContainer(parsed)) {
    throw new VaultCryptoError(
      'CORRUPTED_DATA',
      'Unrecognized JSON format. Expected a NEXVAULT JSON export.'
    );
  }

  const obj = parsed as Record<string, unknown>;
  const root =
    obj.collections && typeof obj.collections === 'object' && !Array.isArray(obj.collections)
      ? (obj.collections as Record<string, unknown>)
      : obj;

  const snapshot: VaultStateSnapshot = {
    banks: Array.isArray(root.banks) ? (root.banks as BankRecord[]) : [],
    passwords: Array.isArray(root.passwords) ? (root.passwords as PasswordRecord[]) : [],
    socialAccounts: Array.isArray(root.socialAccounts)
      ? (root.socialAccounts as SocialAccountRecord[])
      : [],
    secretCodes: Array.isArray(root.secretCodes) ? (root.secretCodes as SecretCodeRecord[]) : [],
    notes: Array.isArray(root.notes) ? (root.notes as NoteRecord[]) : [],
    customCategories: Array.isArray(root.customCategories)
      ? (root.customCategories as CustomCategory[])
      : [],
    customRecords: Array.isArray(root.customRecords)
      ? (root.customRecords as CustomRecord[])
      : [],
    activity: Array.isArray(obj.activity) ? (obj.activity as VaultStateSnapshot['activity']) : [],
    preferences:
      obj.preferences && typeof obj.preferences === 'object'
        ? (obj.preferences as VaultStateSnapshot['preferences'])
        : undefined,
  };

  return normalizeVaultSnapshot(snapshot);
}

function cleanTxtDash(value: string): string {
  const trimmed = value.trim();
  return trimmed === '-' ? '' : trimmed;
}

function parseHeaderLine(line: string): { primary: string; secondary: string } {
  const withParen = line.match(/^\[\d+\]\s+(.+?)\s+\(([^()]*)\)\s*$/);
  if (withParen) {
    return {
      primary: withParen[1].trim(),
      secondary: withParen[2].trim(),
    };
  }
  const simple = line.match(/^\[\d+\]\s+(.+)$/);
  return {
    primary: simple ? simple[1].trim() : line.trim(),
    secondary: '',
  };
}

function parseExtraKeyValue(
  key: string,
  rawValue: string,
  recoveryContacts: RecoveryContact[],
  customLines: CustomCardLine[]
): void {
  const emailMatch = key.match(/^Recovery Email(?:\s*\(([^)]+)\)|\s*#\d+)?$/i);
  if (emailMatch) {
    const value = cleanTxtDash(rawValue);
    if (value) {
      recoveryContacts.push({
        id: generateId('rc'),
        type: 'email',
        ...(emailMatch[1]?.trim() ? { label: emailMatch[1].trim() } : {}),
        value,
      });
    }
    return;
  }

  const phoneMatch = key.match(/^Recovery Phone(?:\s*\(([^)]+)\)|\s*#\d+)?$/i);
  if (phoneMatch) {
    const value = cleanTxtDash(rawValue);
    if (value) {
      recoveryContacts.push({
        id: generateId('rc'),
        type: 'phone',
        ...(phoneMatch[1]?.trim() ? { label: phoneMatch[1].trim() } : {}),
        value,
      });
    }
    return;
  }

  if (key || rawValue.trim()) {
    customLines.push({
      id: generateId('line'),
      label: key,
      value: rawValue.trim(),
      showCopy: true,
      maskValue: false,
    });
  }
}

function parseBankCardField(rawValue: string): {
  cardNickname: string;
  cardType: CardType;
  expiry: string;
} {
  const trimmed = rawValue.trim();
  if (!trimmed || trimmed === '-' || trimmed === '- (None)') {
    return { cardNickname: '', cardType: 'None', expiry: '' };
  }

  const match = trimmed.match(/^(.*?)\s*\(([^,)]+)(?:,\s*Exp\s+([^)]+))?\)\s*$/i);
  if (!match) {
    return { cardNickname: cleanTxtDash(trimmed), cardType: 'None', expiry: '' };
  }

  const rawNick = cleanTxtDash(match[1]);
  const rawType = match[2].trim();
  const cardType: CardType =
    rawType === 'Debit' || rawType === 'Credit' || rawType === 'Virtual' || rawType === 'None'
      ? rawType
      : 'None';
  const expiry = (match[3] ?? '').trim();

  return { cardNickname: rawNick, cardType, expiry };
}

function splitSectionBlocks(sectionLines: string[]): string[][] {
  const blocks: string[][] = [];
  let current: string[] | null = null;

  for (const line of sectionLines) {
    if (/^-{20,}$/.test(line.trim())) {
      if (current && current.length > 0) {
        blocks.push(current);
      }
      current = [];
      continue;
    }
    if (current) {
      current.push(line);
    } else if (/^\[\d+\]\s+/.test(line.trim())) {
      current = [line];
    }
  }

  if (current && current.length > 0) {
    blocks.push(current);
  }

  return blocks;
}

export function parsePlainTxtBackupFile(rawText: string): VaultStateSnapshot {
  if (!looksLikeVaultTxtExport(rawText)) {
    throw new VaultCryptoError(
      'CORRUPTED_DATA',
      'Unrecognized text export format. Expected a NEXVAULT .txt export.'
    );
  }

  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  type SectionKey = 'banks' | 'passwords' | 'socialAccounts' | 'secretCodes' | 'notes' | 'custom';
  const sections: Record<SectionKey, string[]> = {
    banks: [],
    passwords: [],
    socialAccounts: [],
    secretCodes: [],
    notes: [],
    custom: [],
  };

  let activeSection: SectionKey | null = null;
  let foundSections = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^===\s*1\.\s*BANK DETAILS\s*===/i.test(trimmed)) {
      activeSection = 'banks';
      foundSections += 1;
      continue;
    }
    if (/^===\s*2\.\s*PASSWORD MANAGER\s*===/i.test(trimmed)) {
      activeSection = 'passwords';
      foundSections += 1;
      continue;
    }
    if (/^===\s*3\.\s*SOCIAL ACCOUNTS\s*===/i.test(trimmed)) {
      activeSection = 'socialAccounts';
      foundSections += 1;
      continue;
    }
    if (/^===\s*4\.\s*SECRET CODES\s*===/i.test(trimmed)) {
      activeSection = 'secretCodes';
      foundSections += 1;
      continue;
    }
    if (/^===\s*5\.\s*PRIVATE NOTES\s*===/i.test(trimmed)) {
      activeSection = 'notes';
      foundSections += 1;
      continue;
    }
    if (/^===\s*6\.\s*CUSTOM CATEGORIES\s*===/i.test(trimmed)) {
      activeSection = 'custom';
      foundSections += 1;
      continue;
    }

    if (activeSection) {
      sections[activeSection].push(line);
    }
  }

  if (foundSections === 0) {
    throw new VaultCryptoError(
      'CORRUPTED_DATA',
      'Could not find any NEXVAULT sections in the selected .txt file.'
    );
  }

  const now = new Date().toISOString();

  const banks: BankRecord[] = splitSectionBlocks(sections.banks).map((block) => {
    const header = parseHeaderLine(block[0] ?? '');
    const record: BankRecord = {
      id: generateId('bank'),
      bankName: header.primary || 'Untitled Bank',
      accountHolder: '',
      accountNumber: '',
      accountType: header.secondary || 'Checking',
      branch: '',
      routingNumber: '',
      cardNickname: '',
      cardType: 'None',
      expiry: '',
      notes: '',
      recoveryContacts: [],
      customLines: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };

    for (const line of block.slice(1)) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();

      switch (key) {
        case 'Account Holder':
          record.accountHolder = cleanTxtDash(rawVal);
          break;
        case 'Account Number':
          record.accountNumber = cleanTxtDash(rawVal);
          break;
        case 'Routing Number':
          record.routingNumber = cleanTxtDash(rawVal);
          break;
        case 'Branch':
          record.branch = cleanTxtDash(rawVal);
          break;
        case 'Card': {
          const parsedCard = parseBankCardField(rawVal);
          record.cardNickname = parsedCard.cardNickname;
          record.cardType = parsedCard.cardType;
          record.expiry = parsedCard.expiry;
          break;
        }
        case 'Notes':
          record.notes = cleanTxtDash(rawVal);
          break;
        default:
          parseExtraKeyValue(
            key,
            rawVal,
            record.recoveryContacts!,
            record.customLines!
          );
          break;
      }
    }

    return record;
  });

  const passwords: PasswordRecord[] = splitSectionBlocks(sections.passwords).map((block) => {
    const header = parseHeaderLine(block[0] ?? '');
    const record: PasswordRecord = {
      id: generateId('pwd'),
      website: header.primary || 'Untitled Login',
      url: '',
      username: '',
      email: '',
      password: '',
      category: header.secondary || 'Other',
      notes: '',
      recoveryContacts: [],
      customLines: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };

    for (const line of block.slice(1)) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();

      switch (key) {
        case 'URL':
          record.url = cleanTxtDash(rawVal);
          break;
        case 'Username':
          record.username = cleanTxtDash(rawVal);
          break;
        case 'Email':
          record.email = cleanTxtDash(rawVal);
          break;
        case 'Password':
          record.password = rawVal;
          break;
        case 'Notes':
          record.notes = cleanTxtDash(rawVal);
          break;
        default:
          parseExtraKeyValue(
            key,
            rawVal,
            record.recoveryContacts!,
            record.customLines!
          );
          break;
      }
    }

    return record;
  });

  const socialAccounts: SocialAccountRecord[] = splitSectionBlocks(sections.socialAccounts).map(
    (block) => {
      const header = parseHeaderLine(block[0] ?? '');
      const contacts: RecoveryContact[] = [];
      const customLines: CustomCardLine[] = [];
      const record: SocialAccountRecord = {
        id: generateId('soc'),
        platform: header.primary || 'Other',
        profileUrl: '',
        username: header.secondary || '',
        email: '',
        password: '',
        recoveryEmail: '',
        phone: '',
        recoveryContacts: contacts,
        customLines,
        notes: '',
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };

      for (const line of block.slice(1)) {
        const colonIdx = line.indexOf(':');
        if (colonIdx === -1) continue;
        const key = line.slice(0, colonIdx).trim();
        const rawVal = line.slice(colonIdx + 1).trim();

        switch (key) {
          case 'Profile URL':
            record.profileUrl = cleanTxtDash(rawVal);
            break;
          case 'Email':
            record.email = cleanTxtDash(rawVal);
            break;
          case 'Password':
            record.password = rawVal;
            break;
          case 'Notes':
            record.notes = cleanTxtDash(rawVal);
            break;
          default:
            parseExtraKeyValue(key, rawVal, contacts, customLines);
            break;
        }
      }

      record.recoveryEmail = contacts.find((c) => c.type === 'email')?.value ?? '';
      record.phone = contacts.find((c) => c.type === 'phone')?.value ?? '';
      return record;
    }
  );

  const secretCodes: SecretCodeRecord[] = splitSectionBlocks(sections.secretCodes).map((block) => {
    const header = parseHeaderLine(block[0] ?? '');
    const record: SecretCodeRecord = {
      id: generateId('code'),
      title: header.primary || 'Untitled Secret Code',
      value: '',
      category: header.secondary || '2FA Backup',
      service: '',
      description: '',
      notes: '',
      recoveryContacts: [],
      customLines: [],
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };

    for (const line of block.slice(1)) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();

      switch (key) {
        case 'Service':
          record.service = cleanTxtDash(rawVal);
          break;
        case 'Code Value':
          record.value = rawVal;
          break;
        case 'Description':
          record.description = cleanTxtDash(rawVal);
          break;
        case 'Notes':
          record.notes = cleanTxtDash(rawVal);
          break;
        default:
          parseExtraKeyValue(
            key,
            rawVal,
            record.recoveryContacts!,
            record.customLines!
          );
          break;
      }
    }

    return record;
  });

  const notes: NoteRecord[] = splitSectionBlocks(sections.notes).map((block) => {
    const header = parseHeaderLine(block[0] ?? '');
    const customLines: CustomCardLine[] = [];
    const contentLines: string[] = [];
    let inContent = false;
    let tags: string[] = [];
    let updatedAt = now;

    for (const line of block.slice(1)) {
      if (inContent) {
        contentLines.push(line);
        continue;
      }

      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();

      switch (key) {
        case 'Tags': {
          const cleanedTags = cleanTxtDash(rawVal);
          tags = cleanedTags
            ? cleanedTags
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
            : [];
          break;
        }
        case 'Updated':
          if (rawVal && !Number.isNaN(new Date(rawVal).getTime())) {
            updatedAt = rawVal;
          }
          break;
        case 'Content':
          inContent = true;
          if (rawVal) contentLines.push(rawVal);
          break;
        default:
          parseExtraKeyValue(key, rawVal, [], customLines);
          break;
      }
    }

    while (contentLines.length > 0 && contentLines[contentLines.length - 1] === '') {
      contentLines.pop();
    }

    return {
      id: generateId('note'),
      title: header.primary || 'Untitled Note',
      description: contentLines.join('\n'),
      category: header.secondary || 'Personal',
      tags,
      customLines,
      pinned: false,
      createdAt: updatedAt,
      updatedAt,
    };
  });

  const customCategoriesByName = new Map<string, CustomCategory>();
  const customRecords: CustomRecord[] = splitSectionBlocks(sections.custom).map((block) => {
    const header = parseHeaderLine(block[0] ?? '');
    const catName = header.secondary || 'Custom';
    let cat = customCategoriesByName.get(catName);
    if (!cat) {
      cat = {
        id: generateId('cat'),
        name: catName,
        icon: 'folder',
        createdAt: now,
      };
      customCategoriesByName.set(catName, cat);
    }

    const recoveryContacts: RecoveryContact[] = [];
    const customLines: CustomCardLine[] = [];
    let recNotes = '';

    for (const line of block.slice(1)) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const rawVal = line.slice(colonIdx + 1).trim();

      if (key === 'Notes') {
        recNotes = cleanTxtDash(rawVal);
      } else {
        parseExtraKeyValue(key, rawVal, recoveryContacts, customLines);
      }
    }

    return {
      id: generateId('crec'),
      categoryId: cat.id,
      title: header.primary || `Untitled ${catName}`,
      notes: recNotes,
      recoveryContacts,
      customLines,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };
  });

  return normalizeVaultSnapshot({
    banks,
    passwords,
    socialAccounts,
    secretCodes,
    notes,
    customCategories: Array.from(customCategoriesByName.values()),
    customRecords,
    activity: [],
  });
}

export async function restoreBackupFromText(
  rawText: string,
  passphrase = '',
  filename = ''
): Promise<{ snapshot: VaultStateSnapshot; format: 'vault' | 'json' | 'txt' }> {
  const format = detectBackupFileFormat(rawText, filename);

  if (format === 'vault') {
    if (!passphrase) {
      throw new VaultCryptoError(
        'INVALID_PASSWORD',
        'Enter the backup PIN or passphrase.'
      );
    }
    const snapshot = await parseAndDecryptBackupFile(rawText, passphrase);
    return { snapshot, format: 'vault' };
  }

  if (format === 'json') {
    const snapshot = parsePlainJsonBackupFile(rawText);
    return { snapshot, format: 'json' };
  }

  if (format === 'txt') {
    const snapshot = parsePlainTxtBackupFile(rawText);
    return { snapshot, format: 'txt' };
  }

  throw new VaultCryptoError(
    'CORRUPTED_DATA',
    'Unrecognized backup file. Choose a valid .vault, .json, or .txt NEXVAULT export.'
  );
}
