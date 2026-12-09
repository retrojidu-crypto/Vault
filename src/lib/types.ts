export type CoreVaultRoute =
  | 'dashboard'
  | 'search'
  | 'pinned'
  | 'banks'
  | 'passwords'
  | 'social-accounts'
  | 'secret-codes'
  | 'notes'
  | 'settings';

export type VaultRoute = CoreVaultRoute | `custom:${string}`;

export type CollectionKey =
  | 'banks'
  | 'passwords'
  | 'socialAccounts'
  | 'secretCodes'
  | 'notes'
  | 'customRecords';

export type ThemeMode = 'light' | 'dark';

export type AutoLockMinutes = 1 | 5 | 15 | 0;

export type StorageBackendType = 'android-private' | 'opfs' | 'indexeddb';

export type BankAccountType = string;

export type CardType = 'Debit' | 'Credit' | 'Virtual' | 'None';

export interface RecoveryContact {
  id: string;
  type: 'email' | 'phone';
  label?: string;
  value: string;
}

export interface CustomCardLine {
  id: string;
  label: string;
  value: string;
  showCopy: boolean;
  maskValue?: boolean;
}

export type CustomCategoryIcon =
  | 'folder'
  | 'key'
  | 'shield'
  | 'credit-card'
  | 'globe'
  | 'file-text'
  | 'smartphone'
  | 'lock';

export interface CustomCategory {
  id: string;
  name: string;
  icon: CustomCategoryIcon;
  createdAt: string;
}

export interface CustomRecord {
  id: string;
  categoryId: string;
  title: string;
  notes: string;
  recoveryContacts?: RecoveryContact[];
  customLines: CustomCardLine[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BankRecord {
  id: string;
  bankName: string;
  accountHolder: string;
  accountNumber: string;
  accountType: BankAccountType;
  branch: string;
  routingNumber: string;
  cardNickname: string;
  cardType: CardType;
  expiry: string;
  notes: string;
  recoveryContacts?: RecoveryContact[];
  customLines?: CustomCardLine[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PasswordCategory = string;

export interface PasswordRecord {
  id: string;
  website: string;
  url: string;
  username: string;
  email: string;
  password: string;
  category: PasswordCategory;
  notes: string;
  recoveryContacts?: RecoveryContact[];
  customLines?: CustomCardLine[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SocialPlatform = string;

export interface SocialAccountRecord {
  id: string;
  platform: SocialPlatform;
  profileUrl: string;
  username: string;
  email: string;
  password: string;
  recoveryEmail: string;
  phone: string;
  recoveryContacts?: RecoveryContact[];
  customLines?: CustomCardLine[];
  notes: string;
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type SecretCodeCategory = string;

export interface SecretCodeRecord {
  id: string;
  title: string;
  value: string;
  category: SecretCodeCategory;
  service: string;
  description: string;
  notes: string;
  recoveryContacts?: RecoveryContact[];
  customLines?: CustomCardLine[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NoteCategory = string;

export interface NoteRecord {
  id: string;
  title: string;
  description: string;
  category: NoteCategory;
  tags: string[];
  customLines?: CustomCardLine[];
  pinned?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'copied'
  | 'reset'
  | 'cleared'
  | 'unlocked'
  | 'exported'
  | 'imported'
  | 'pinned'
  | 'unpinned';

export interface ActivityItem {
  id: string;
  action: ActivityAction;
  collection: CollectionKey | 'system';
  label: string;
  timestamp: string;
}

export type AnyVaultRecord =
  | BankRecord
  | PasswordRecord
  | SocialAccountRecord
  | SecretCodeRecord
  | NoteRecord
  | CustomRecord;

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'error';
  title: string;
  description?: string;
}

export interface VaultPreferences {
  theme: ThemeMode;
  autoLockMinutes: AutoLockMinutes;
  lockOnBackground?: boolean;
}

export interface VaultStateSnapshot {
  banks: BankRecord[];
  passwords: PasswordRecord[];
  socialAccounts: SocialAccountRecord[];
  secretCodes: SecretCodeRecord[];
  notes: NoteRecord[];
  customCategories?: CustomCategory[];
  customRecords?: CustomRecord[];
  activity: ActivityItem[];
  preferences?: VaultPreferences;
}

export interface EncryptedVaultEnvelope {
  version: 1;
  app: 'NEXVAULT' | 'PersonalDigitalVault';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;
  cipher: 'AES-256-GCM';
  iv: string;
  ciphertext: string;
  updatedAt: string;
}

export interface StorageDiagnostics {
  backend: StorageBackendType;
  persisted: boolean;
  bytesUsed: number;
  updatedAt: string | null;
}
