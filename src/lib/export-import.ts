import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import {
  decryptVaultEnvelope,
  encryptVaultPayload,
  isValidEncryptedEnvelope,
  VaultCryptoError,
} from './crypto';
import type { VaultStateSnapshot } from './types';
import { getEffectiveSocialRecoveryContacts } from './utils';

export interface ExportResult {
  savedToDocuments: boolean;
  documentsPath?: string;
  shared: boolean;
}

const DOCUMENTS_EXPORT_DIR = 'PersonalDigitalVault';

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

async function triggerFileDownload(
  content: string,
  filename: string,
  mimeType: string
): Promise<ExportResult> {
  if (Capacitor.isNativePlatform()) {
    const documentsPath = await saveToDocumentsFolder(filename, content);
    const savedToDocuments = Boolean(documentsPath);

    let shared = false;
    try {
      await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      const { uri } = await Filesystem.getUri({
        path: filename,
        directory: Directory.Cache,
      });
      await Share.share({
        title: filename,
        text: `Personal Digital Vault export (${filename})`,
        url: uri,
        dialogTitle: 'Save or share exported vault file',
      });
      shared = true;
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const userCancelled = msg.includes('cancel') || msg.includes('dismiss');
      if (!savedToDocuments && !userCancelled) {
        throw err;
      }
    }

    if (!savedToDocuments && !shared) {
      throw new Error('Could not save to Documents or open share menu.');
    }

    return {
      savedToDocuments,
      documentsPath: documentsPath ?? undefined,
      shared,
    };
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  let shared = false;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File !== 'undefined') {
    try {
      const file = new File([content], filename, { type: mimeType });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: filename,
          files: [file],
        });
        shared = true;
      }
    } catch {
      // Download already succeeded; ignore share dismissal or transient activation errors on web
    }
  }

  return {
    savedToDocuments: false,
    shared,
  };
}

function dateStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function exportEncryptedVaultFile(
  vault: VaultStateSnapshot,
  passphrase: string
): Promise<ExportResult> {
  const envelope = await encryptVaultPayload(vault, passphrase);
  return triggerFileDownload(
    JSON.stringify(envelope, null, 2),
    `personal-digital-vault-${dateStamp()}.vault`,
    'application/octet-stream'
  );
}

export async function exportPlainJsonFile(vault: VaultStateSnapshot): Promise<ExportResult> {
  const payload = {
    app: 'Personal Digital Vault',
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
  return triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `personal-digital-vault-${dateStamp()}.json`,
    'application/json'
  );
}

export async function exportPlainTxtFile(vault: VaultStateSnapshot): Promise<ExportResult> {
  const lines: string[] = [];
  const hr = '------------------------------------------------------------';
  const customCategories = vault.customCategories ?? [];
  const customRecords = vault.customRecords ?? [];

  lines.push('PERSONAL DIGITAL VAULT - UNENCRYPTED TEXT EXPORT');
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

  return triggerFileDownload(
    lines.join('\n'),
    `personal-digital-vault-${dateStamp()}.txt`,
    'text/plain;charset=utf-8'
  );
}

function csvCell(value: string): string {
  const safe = value ?? '';
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export async function exportPlainCsvFile(vault: VaultStateSnapshot): Promise<ExportResult> {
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
  return triggerFileDownload(
    csvText,
    `personal-digital-vault-${dateStamp()}.csv`,
    'text/csv;charset=utf-8'
  );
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
