import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Edit2,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  Pin,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DetailRow,
  FieldWrapper,
  inputBaseClass,
  SecretInput,
  textareaBaseClass,
} from '../../components/FormPrimitives';
import {
  buildCustomCardRows,
  CategorySelectWithCustom,
  CustomLinesEditor,
  CustomLinesViewRows,
  RecoveryContactsEditor,
  RecoveryContactsViewRows,
  sanitizeCustomLines,
  sanitizeRecoveryContacts,
} from '../../components/RecordExtrasEditor';
import { RecordModal } from '../../components/RecordModal';
import { SearchBar } from '../../components/SearchBar';
import { VaultRecordCard } from '../../components/VaultRecordCard';
import type {
  CustomCardLine,
  RecoveryContact,
  SocialAccountRecord,
  SocialPlatform,
} from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatDateTime,
  formatSocialRecordForCopy,
  generateId,
  generateStrongPassword,
  getEffectiveSocialRecoveryContacts,
  isValidEmail,
  isValidUrlInput,
  maskPassword,
  sanitizeExternalUrl,
} from '../../lib/utils';

interface SocialAccountsPageProps {
  records: SocialAccountRecord[];
  onCreate: (record: SocialAccountRecord, label: string) => void;
  onUpdate: (record: SocialAccountRecord, label: string) => void;
  onDelete: (id: string, label: string) => void;
  onTogglePin: (id: string, label: string) => void;
  onLogCopy: (label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  openCreateTrigger?: number;
}

const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'Facebook',
  'Instagram',
  'Google',
  'LinkedIn',
  'X',
  'TikTok',
  'GitHub',
  'Discord',
  'Other',
];

interface SocialFormState {
  platform: SocialPlatform;
  profileUrl: string;
  username: string;
  email: string;
  password: string;
  recoveryContacts: RecoveryContact[];
  customLines: CustomCardLine[];
  notes: string;
}

const EMPTY_FORM: SocialFormState = {
  platform: 'Google',
  profileUrl: '',
  username: '',
  email: '',
  password: '',
  recoveryContacts: [],
  customLines: [],
  notes: '',
};

export function SocialAccountsPage({
  records,
  onCreate,
  onUpdate,
  onDelete,
  onTogglePin,
  onLogCopy,
  onNotify,
  openCreateTrigger,
}: SocialAccountsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);

  const [viewingRecord, setViewingRecord] = useState<SocialAccountRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<SocialAccountRecord | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<SocialFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof SocialFormState | 'recovery', string>>>(
    {}
  );
  const [deletingRecord, setDeletingRecord] = useState<SocialAccountRecord | null>(null);

  const openCreateModal = () => {
    setEditingRecord(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      openCreateModal();
    }
  }, [openCreateTrigger]);

  const openEditModal = (record: SocialAccountRecord) => {
    setEditingRecord(record);
    setForm({
      platform: record.platform,
      profileUrl: record.profileUrl,
      username: record.username,
      email: record.email,
      password: record.password,
      recoveryContacts: getEffectiveSocialRecoveryContacts(record).map((c) => ({ ...c })),
      customLines: record.customLines ? record.customLines.map((l) => ({ ...l })) : [],
      notes: record.notes,
    });
    setErrors({});
    setViewingRecord(null);
    setIsFormOpen(true);
  };

  const isRevealed = (id: string) => revealAll || Boolean(revealedIds[id]);
  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (value: string, fieldLabel: string, platform: string) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${fieldLabel} is blank.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(`${platform} (${fieldLabel})`);
      onNotify('success', `${fieldLabel} copied`, 'Copied to clipboard.');
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy value.');
    }
  };

  const handleCopyAll = async (record: SocialAccountRecord) => {
    const ok = await copyTextToClipboard(formatSocialRecordForCopy(record));
    if (ok) {
      onLogCopy(`${record.platform} (All Details)`);
      onNotify('success', 'All details copied', `${record.platform} copied as formatted text.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy details.');
    }
  };

  const validate = (): boolean => {
    const nextErrors: Partial<Record<keyof SocialFormState | 'recovery', string>> = {};
    if (form.email.trim() && !isValidEmail(form.email)) {
      nextErrors.email = 'Enter a valid email address.';
    }
    if (form.profileUrl.trim() && !isValidUrlInput(form.profileUrl)) {
      nextErrors.profileUrl = 'Enter a valid URL.';
    }
    const badRecovery = form.recoveryContacts.find(
      (c) => c.type === 'email' && c.value.trim() && !isValidEmail(c.value)
    );
    if (badRecovery) {
      nextErrors.recovery = `Invalid recovery email: ${badRecovery.value}`;
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const now = new Date().toISOString();
    const normalizedUrl = form.profileUrl.trim()
      ? sanitizeExternalUrl(form.profileUrl) ?? form.profileUrl.trim()
      : '';
    const resolvedPlatform = form.platform.trim() || 'Other';
    const cleanContacts = sanitizeRecoveryContacts(form.recoveryContacts);
    const cleanLines = sanitizeCustomLines(form.customLines);
    const firstRecoveryEmail = cleanContacts.find((c) => c.type === 'email')?.value ?? '';
    const firstRecoveryPhone = cleanContacts.find((c) => c.type === 'phone')?.value ?? '';
    const displayLabel = form.username.trim()
      ? `${resolvedPlatform} (${form.username.trim()})`
      : resolvedPlatform;

    if (editingRecord) {
      const updated: SocialAccountRecord = {
        ...editingRecord,
        platform: resolvedPlatform,
        profileUrl: normalizedUrl,
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password.trim(),
        recoveryEmail: firstRecoveryEmail,
        phone: firstRecoveryPhone,
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        notes: form.notes.trim(),
        updatedAt: now,
      };
      onUpdate(updated, displayLabel);
      onNotify('success', 'Social account updated', `${updated.platform} saved.`);
    } else {
      const created: SocialAccountRecord = {
        id: generateId('soc'),
        platform: resolvedPlatform,
        profileUrl: normalizedUrl,
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password.trim(),
        recoveryEmail: firstRecoveryEmail,
        phone: firstRecoveryPhone,
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        notes: form.notes.trim(),
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onCreate(created, displayLabel);
      onNotify('success', 'Social account added', `${created.platform} saved.`);
    }
    setIsFormOpen(false);
  };

  const availablePlatforms = useMemo(() => {
    const custom = records.map((r) => r.platform).filter(Boolean);
    return Array.from(new Set([...SOCIAL_PLATFORMS, ...custom]));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records
      .filter((item) => {
        if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
        if (!query) return true;
        return [
          item.platform,
          item.username,
          item.email,
          item.recoveryEmail,
          item.phone,
          item.profileUrl,
          item.notes,
          ...(item.recoveryContacts ?? []).map((c) => `${c.label ?? ''} ${c.value}`),
          ...(item.customLines ?? []).map((l) => `${l.label} ${l.value}`),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'platform-asc') return a.platform.localeCompare(b.platform);
        if (sortBy === 'username-asc') return a.username.localeCompare(b.username);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [records, searchQuery, platformFilter, sortBy]);

  const activeViewing = viewingRecord
    ? records.find((r) => r.id === viewingRecord.id) ?? viewingRecord
    : null;

  const hasFilters = Boolean(searchQuery) || platformFilter !== 'all';

  return (
    <div className="space-y-4">
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search platform, handle, email, phone..."
        filterLabel="Platform"
        filterValue={platformFilter}
        onFilterChange={setPlatformFilter}
        filterOptions={[
          { label: 'All Platforms', value: 'all' },
          ...availablePlatforms.map((p) => ({ label: p, value: p })),
        ]}
        sortValue={sortBy}
        onSortChange={setSortBy}
        sortOptions={[
          { label: 'Recently Modified', value: 'newest' },
          { label: 'Platform (A–Z)', value: 'platform-asc' },
          { label: 'Username (A–Z)', value: 'username-asc' },
        ]}
        rightSlot={
          <button
            type="button"
            onClick={() => setRevealAll((prev) => !prev)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap dark:border-violet-500/25 dark:bg-[#141024] dark:text-zinc-200 dark:hover:bg-violet-500/15"
          >
            {revealAll ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{revealAll ? 'Hide All' : 'Show All'}</span>
          </button>
        }
      />

      {filteredRecords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-violet-500/20 dark:bg-[#130F23]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-violet-500/25 dark:bg-[#1C1633] dark:text-violet-300">
            <FolderOpen className="h-5 w-5" />
          </div>
          <h3 className="font-display mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {hasFilters ? 'No matching social accounts' : 'No social accounts stored'}
          </h3>
          <div className="mt-5">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setPlatformFilter('all');
                }}
                className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#1A1430] dark:text-zinc-200"
              >
                Clear Filters
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
              >
                <Plus className="h-4 w-4" />
                <span>Add Social Account</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredRecords.map((item) => {
            const revealed = isRevealed(item.id);
            return (
              <VaultRecordCard
                key={item.id}
                title={item.platform}
                pinned={Boolean(item.pinned)}
                revealed={revealed}
                onView={() => setViewingRecord(item)}
                onTogglePin={() =>
                  onTogglePin(item.id, `${item.platform} (${item.username || item.email})`)
                }
                onToggleReveal={() => toggleReveal(item.id)}
                onCopyAll={() => void handleCopyAll(item)}
                onEdit={() => openEditModal(item)}
                onDelete={() => setDeletingRecord(item)}
                onCopyRow={(val, label) => void handleCopy(val, label, item.platform)}
                rows={[
                  {
                    key: 'username',
                    value: item.username || '—',
                    copyValue: item.username,
                    copyLabel: 'Username',
                  },
                  {
                    key: 'email',
                    value: item.email || item.phone || '—',
                    copyValue: item.email || item.phone,
                    copyLabel: item.email ? 'Email' : 'Phone',
                    muted: true,
                  },
                  {
                    key: 'password',
                    value: revealed ? item.password : maskPassword(item.password),
                    copyValue: item.password,
                    copyLabel: 'Password',
                    mono: true,
                  },
                  ...buildCustomCardRows(item.customLines, revealed),
                ]}
              />
            );
          })}
        </div>
      )}

      <RecordModal
        isOpen={Boolean(activeViewing)}
        onClose={() => setViewingRecord(null)}
        title={activeViewing ? `${activeViewing.platform}` : 'Social Account'}
        subtitle={activeViewing?.username || activeViewing?.email || undefined}
        footer={
          activeViewing && (
            <>
              <button
                type="button"
                onClick={() => void handleCopyAll(activeViewing)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
              >
                <Copy className="h-4 w-4" />
                <span>Copy All</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onTogglePin(
                    activeViewing.id,
                    `${activeViewing.platform} (${activeViewing.username || activeViewing.email})`
                  )
                }
                className={cn(
                  'inline-flex h-10 items-center gap-1.5 rounded-xl border px-4 text-sm font-medium transition-colors',
                  activeViewing.pinned
                    ? 'border-violet-500/40 bg-violet-600/15 text-violet-600 dark:text-violet-300'
                    : 'border-zinc-200 text-zinc-700 dark:border-violet-500/20 dark:text-zinc-200'
                )}
              >
                <Pin className={cn('h-4 w-4', activeViewing.pinned && 'fill-current')} />
                <span>{activeViewing.pinned ? 'Pinned' : 'Pin'}</span>
              </button>
              {sanitizeExternalUrl(activeViewing.profileUrl) && (
                <a
                  href={sanitizeExternalUrl(activeViewing.profileUrl)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
                >
                  <ExternalLink className="h-4 w-4" />
                  <span>Open</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => openEditModal(activeViewing)}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
              >
                <Edit2 className="h-4 w-4" />
                <span>Edit</span>
              </button>
            </>
          )
        }
      >
        {activeViewing && (
          <div>
            <DetailRow label="Platform" value={activeViewing.platform} />
            <DetailRow
              label="Profile URL"
              mono
              value={activeViewing.profileUrl}
              actions={
                activeViewing.profileUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(activeViewing.profileUrl, 'Profile URL', activeViewing.platform)
                    }
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow
              label="Username"
              value={activeViewing.username}
              actions={
                activeViewing.username && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(activeViewing.username, 'Username', activeViewing.platform)
                    }
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow
              label="Email"
              value={activeViewing.email}
              actions={
                activeViewing.email && (
                  <button
                    type="button"
                    onClick={() => handleCopy(activeViewing.email, 'Email', activeViewing.platform)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow
              label="Password"
              mono
              value={
                isRevealed(activeViewing.id)
                  ? activeViewing.password
                  : maskPassword(activeViewing.password)
              }
              actions={
                activeViewing.password && (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleReveal(activeViewing.id)}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-violet-500/15"
                    >
                      {isRevealed(activeViewing.id) ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(activeViewing.password, 'Password', activeViewing.platform)
                      }
                      className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                    >
                      Copy
                    </button>
                  </>
                )
              }
            />
            <RecoveryContactsViewRows
              contacts={getEffectiveSocialRecoveryContacts(activeViewing)}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.platform)}
            />
            <CustomLinesViewRows
              lines={activeViewing.customLines}
              revealed={isRevealed(activeViewing.id)}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.platform)}
            />
            <DetailRow label="Created" mono value={formatDateTime(activeViewing.createdAt)} />
            <DetailRow label="Last Modified" mono value={formatDateTime(activeViewing.updatedAt)} />
            <div className="pt-3">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
              <p
                data-selectable="true"
                className="mt-1.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
              >
                {activeViewing.notes || '—'}
              </p>
            </div>
          </div>
        )}
      </RecordModal>

      <RecordModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingRecord ? 'Edit Social Account' : 'Add Social Account'}
        footer={
          <>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="social-record-form"
              className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              {editingRecord ? 'Save Changes' : 'Save'}
            </button>
          </>
        }
      >
        <form id="social-record-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWrapper label="Platform" htmlFor="socPlatform">
              <CategorySelectWithCustom
                id="socPlatform"
                ariaLabel="Social Platform"
                value={form.platform}
                presets={availablePlatforms}
                onChange={(val) => setForm({ ...form, platform: val })}
              />
            </FieldWrapper>

            <FieldWrapper label="Username / Handle" htmlFor="socUsername" error={errors.username}>
              <input
                id="socUsername"
                type="text"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="@username"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Profile URL" htmlFor="socUrl" error={errors.profileUrl}>
              <input
                id="socUrl"
                type="text"
                value={form.profileUrl}
                onChange={(e) => setForm({ ...form, profileUrl: e.target.value })}
                placeholder="https://example.com/user"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Primary Email" htmlFor="socEmail" error={errors.email}>
              <input
                id="socEmail"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="user@example.com"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <div className="sm:col-span-2">
              <FieldWrapper label="Password" htmlFor="socPassword" error={errors.password}>
                <div className="space-y-1.5">
                  <SecretInput
                    id="socPassword"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Password"
                  />
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, password: generateStrongPassword() })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 hover:text-violet-500 dark:text-violet-400"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Generate password</span>
                  </button>
                </div>
              </FieldWrapper>
            </div>
          </div>

          <RecoveryContactsEditor
            contacts={form.recoveryContacts}
            onChange={(recoveryContacts) => {
              setErrors((prev) => ({ ...prev, recovery: undefined }));
              setForm({ ...form, recoveryContacts });
            }}
            error={errors.recovery}
          />

          <CustomLinesEditor
            lines={form.customLines}
            onChange={(customLines) => setForm({ ...form, customLines })}
          />

          <FieldWrapper label="Notes" htmlFor="socNotes">
            <textarea
              id="socNotes"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Notes..."
              className={textareaBaseClass}
            />
          </FieldWrapper>
        </form>
      </RecordModal>

      <ConfirmDialog
        isOpen={Boolean(deletingRecord)}
        onClose={() => setDeletingRecord(null)}
        onConfirm={() => {
          if (deletingRecord) {
            onDelete(
              deletingRecord.id,
              `${deletingRecord.platform} (${deletingRecord.username || deletingRecord.email})`
            );
            onNotify('info', 'Social account deleted', `${deletingRecord.platform} removed.`);
          }
        }}
        title="Delete social account?"
        description={`This will permanently remove "${deletingRecord?.platform}" from your vault.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
