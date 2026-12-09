import type {
  BankRecord,
  CollectionKey,
  CustomCardLine,
  CustomRecord,
  NoteRecord,
  PasswordRecord,
  RecoveryContact,
  SecretCodeRecord,
  SocialAccountRecord,
} from './types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export function generateId(prefix = 'rec'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown date';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Unknown time';
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return 'Just now';
  }
  const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 60) return 'Just now';
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return formatDate(isoString);
}

export function maskSecret(value: string, visibleTail = 4): string {
  if (!value) return '—';
  if (value.length <= visibleTail) {
    return '•'.repeat(Math.max(4, value.length));
  }
  const tail = value.slice(-visibleTail);
  return `${'•'.repeat(Math.min(10, Math.max(4, value.length - visibleTail)))} ${tail}`;
}

export function maskPassword(value: string): string {
  if (!value) return '—';
  return '•'.repeat(Math.min(14, Math.max(8, value.length)));
}

export function sanitizeExternalUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isValidUrlInput(rawUrl: string): boolean {
  if (!rawUrl.trim()) return false;
  return sanitizeExternalUrl(rawUrl) !== null;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function generateStrongPassword(length = 16): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*-_+=?';
  const all = upper + lower + digits + symbols;
  const targetLength = Math.max(10, length);

  const randomValues = new Uint32Array(targetLength);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(randomValues);
  } else {
    for (let i = 0; i < targetLength; i += 1) {
      randomValues[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  const chars: string[] = [
    upper[randomValues[0] % upper.length],
    lower[randomValues[1] % lower.length],
    digits[randomValues[2] % digits.length],
    symbols[randomValues[3] % symbols.length],
  ];

  for (let i = 4; i < targetLength; i += 1) {
    chars.push(all[randomValues[i] % all.length]);
  }

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomValues[i] % (i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function getCollectionLabel(collection: CollectionKey | 'system'): string {
  switch (collection) {
    case 'banks':
      return 'Bank Details';
    case 'passwords':
      return 'Passwords';
    case 'socialAccounts':
      return 'Social Accounts';
    case 'secretCodes':
      return 'Secret Codes';
    case 'notes':
      return 'Private Notes';
    case 'customRecords':
      return 'Custom Category';
    case 'system':
      return 'Vault System';
  }
}

export function getEffectiveSocialRecoveryContacts(
  record: Pick<SocialAccountRecord, 'recoveryEmail' | 'phone' | 'recoveryContacts'>
): RecoveryContact[] {
  if (record.recoveryContacts && record.recoveryContacts.length > 0) {
    return record.recoveryContacts.filter((c) => c.value.trim().length > 0);
  }
  const derived: RecoveryContact[] = [];
  if (record.recoveryEmail?.trim()) {
    derived.push({
      id: 'legacy-rec-email',
      type: 'email',
      label: 'Recovery Email',
      value: record.recoveryEmail.trim(),
    });
  }
  if (record.phone?.trim()) {
    derived.push({
      id: 'legacy-rec-phone',
      type: 'phone',
      label: 'Recovery Phone',
      value: record.phone.trim(),
    });
  }
  return derived;
}

function appendExtrasToFields(
  fields: Array<[string, string | undefined | null]>,
  recoveryContacts?: RecoveryContact[],
  customLines?: CustomCardLine[]
): Array<[string, string | undefined | null]> {
  const result = [...fields];
  if (recoveryContacts && recoveryContacts.length > 0) {
    recoveryContacts.forEach((contact, index) => {
      if (!contact.value.trim()) return;
      const prefix = contact.type === 'email' ? 'Recovery Email' : 'Recovery Phone';
      const label = contact.label?.trim()
        ? `${prefix} (${contact.label.trim()})`
        : recoveryContacts.length > 1
          ? `${prefix} #${index + 1}`
          : prefix;
      result.push([label, contact.value]);
    });
  }
  if (customLines && customLines.length > 0) {
    customLines.forEach((line, index) => {
      if (!line.value.trim() && !line.label.trim()) return;
      result.push([line.label.trim() || `Custom Line #${index + 1}`, line.value]);
    });
  }
  return result;
}

function buildFormattedBlock(
  header: string,
  fields: Array<[string, string | undefined | null]>,
  createdAt: string,
  updatedAt: string
): string {
  const lines: string[] = [header];
  for (const [label, value] of fields) {
    if (value && value.trim()) {
      lines.push(`${label}: ${value.trim()}`);
    }
  }
  lines.push(`Created: ${formatDateTime(createdAt)}`);
  lines.push(`Modified: ${formatDateTime(updatedAt)}`);
  return lines.join('\n');
}

export function formatBankRecordForCopy(record: BankRecord): string {
  return buildFormattedBlock(
    `[Bank Details] ${record.bankName}`,
    appendExtrasToFields(
      [
        ['Bank Name', record.bankName],
        ['Account Holder', record.accountHolder],
        ['Account Type', record.accountType],
        ['Account Number', record.accountNumber],
        ['Routing Number', record.routingNumber],
        ['Branch', record.branch],
        ['Card Nickname', record.cardNickname],
        ['Card Type', record.cardType !== 'None' ? record.cardType : ''],
        ['Expiry', record.expiry],
        ['Notes', record.notes],
      ],
      record.recoveryContacts,
      record.customLines
    ),
    record.createdAt,
    record.updatedAt
  );
}

export function formatPasswordRecordForCopy(record: PasswordRecord): string {
  return buildFormattedBlock(
    `[Password] ${record.website}`,
    appendExtrasToFields(
      [
        ['Website', record.website],
        ['Category', record.category],
        ['URL', record.url],
        ['Username', record.username],
        ['Email', record.email],
        ['Password', record.password],
        ['Notes', record.notes],
      ],
      record.recoveryContacts,
      record.customLines
    ),
    record.createdAt,
    record.updatedAt
  );
}

export function formatSocialRecordForCopy(record: SocialAccountRecord): string {
  const contacts = getEffectiveSocialRecoveryContacts(record);
  return buildFormattedBlock(
    `[Social Account] ${record.platform}`,
    appendExtrasToFields(
      [
        ['Platform', record.platform],
        ['Username', record.username],
        ['Email', record.email],
        ['Password', record.password],
        ['Profile URL', record.profileUrl],
        ['Notes', record.notes],
      ],
      contacts,
      record.customLines
    ),
    record.createdAt,
    record.updatedAt
  );
}

export function formatSecretCodeRecordForCopy(record: SecretCodeRecord): string {
  return buildFormattedBlock(
    `[Secret Code] ${record.title}`,
    appendExtrasToFields(
      [
        ['Title', record.title],
        ['Category', record.category],
        ['Service', record.service],
        ['Secret Value', record.value],
        ['Description', record.description],
        ['Notes', record.notes],
      ],
      record.recoveryContacts,
      record.customLines
    ),
    record.createdAt,
    record.updatedAt
  );
}

export function formatNoteRecordForCopy(record: NoteRecord): string {
  return buildFormattedBlock(
    `[Private Note] ${record.title}`,
    appendExtrasToFields(
      [
        ['Title', record.title],
        ['Category', record.category],
        ['Tags', record.tags.join(', ')],
        ['Content', record.description],
      ],
      undefined,
      record.customLines
    ),
    record.createdAt,
    record.updatedAt
  );
}

export function formatCustomRecordForCopy(
  record: CustomRecord,
  categoryName = 'Custom Category'
): string {
  return buildFormattedBlock(
    `[${categoryName}] ${record.title}`,
    appendExtrasToFields(
      [
        ['Title', record.title],
        ['Notes', record.notes],
      ],
      record.recoveryContacts,
      record.customLines
    ),
    record.createdAt,
    record.updatedAt
  );
}
