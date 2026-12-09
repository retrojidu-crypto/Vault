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
  PasswordCategory,
  PasswordRecord,
  RecoveryContact,
} from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatDateTime,
  formatPasswordRecordForCopy,
  generateId,
  generateStrongPassword,
  isValidEmail,
  isValidUrlInput,
  maskPassword,
  sanitizeExternalUrl,
} from '../../lib/utils';

interface PasswordsPageProps {
  records: PasswordRecord[];
  onCreate: (record: PasswordRecord, label: string) => void;
  onUpdate: (record: PasswordRecord, label: string) => void;
  onDelete: (id: string, label: string) => void;
  onTogglePin: (id: string, label: string) => void;
  onLogCopy: (label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  openCreateTrigger?: number;
}

const PASSWORD_CATEGORIES: PasswordCategory[] = [
  'Finance',
  'Work',
  'Shopping',
  'Developer',
  'Entertainment',
  'Utilities',
  'Other',
];

interface PasswordFormState {
  website: string;
  url: string;
  username: string;
  email: string;
  password: string;
  category: PasswordCategory;
  notes: string;
  recoveryContacts: RecoveryContact[];
  customLines: CustomCardLine[];
}

const EMPTY_FORM: PasswordFormState = {
  website: '',
  url: '',
  username: '',
  email: '',
  password: '',
  category: 'Work',
  notes: '',
  recoveryContacts: [],
  customLines: [],
};

export function PasswordsPage({
  records,
  onCreate,
  onUpdate,
  onDelete,
  onTogglePin,
  onLogCopy,
  onNotify,
  openCreateTrigger,
}: PasswordsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);

  const [viewingRecord, setViewingRecord] = useState<PasswordRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<PasswordRecord | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<PasswordFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<
    Partial<Record<keyof PasswordFormState | 'recovery', string>>
  >({});
  const [deletingRecord, setDeletingRecord] = useState<PasswordRecord | null>(null);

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

  const openEditModal = (record: PasswordRecord) => {
    setEditingRecord(record);
    setForm({
      website: record.website,
      url: record.url,
      username: record.username,
      email: record.email,
      password: record.password,
      category: record.category,
      notes: record.notes,
      recoveryContacts: record.recoveryContacts ? record.recoveryContacts.map((c) => ({ ...c })) : [],
      customLines: record.customLines ? record.customLines.map((l) => ({ ...l })) : [],
    });
    setErrors({});
    setViewingRecord(null);
    setIsFormOpen(true);
  };

  const isRevealed = (id: string) => revealAll || Boolean(revealedIds[id]);
  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (value: string, fieldName: string, site: string) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${fieldName} is blank.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(`${site} (${fieldName})`);
      onNotify('success', `${fieldName} copied`, `${site} copied.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy.');
    }
  };

  const handleCopyAll = async (record: PasswordRecord) => {
    const ok = await copyTextToClipboard(formatPasswordRecordForCopy(record));
    if (ok) {
      onLogCopy(`${record.website} (All Details)`);
      onNotify('success', 'All details copied', `${record.website} copied as formatted text.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy details.');
    }
  };

  const validate = (): boolean => {
    const nextErrors: Partial<Record<keyof PasswordFormState | 'recovery', string>> = {};
    if (form.url.trim() && !isValidUrlInput(form.url)) {
      nextErrors.url = 'Enter a valid http:// or https:// URL.';
    }
    if (form.email.trim() && !isValidEmail(form.email)) {
      nextErrors.email = 'Enter a valid email address.';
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
    const normalizedUrl = form.url.trim()
      ? sanitizeExternalUrl(form.url) ?? form.url.trim()
      : '';
    const resolvedWebsite =
      form.website.trim() || form.username.trim() || form.email.trim() || 'Untitled Login';
    const resolvedCategory = form.category.trim() || 'Other';
    const cleanContacts = sanitizeRecoveryContacts(form.recoveryContacts);
    const cleanLines = sanitizeCustomLines(form.customLines);

    if (editingRecord) {
      const updated: PasswordRecord = {
        ...editingRecord,
        website: resolvedWebsite,
        url: normalizedUrl,
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password.trim(),
        category: resolvedCategory,
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        updatedAt: now,
      };
      onUpdate(updated, updated.website);
      onNotify('success', 'Password updated', `${updated.website} saved.`);
    } else {
      const created: PasswordRecord = {
        id: generateId('pwd'),
        website: resolvedWebsite,
        url: normalizedUrl,
        username: form.username.trim(),
        email: form.email.trim(),
        password: form.password.trim(),
        category: resolvedCategory,
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onCreate(created, created.website);
      onNotify('success', 'Password saved', `${created.website} added.`);
    }
    setIsFormOpen(false);
  };

  const availableCategories = useMemo(() => {
    const custom = records.map((r) => r.category).filter(Boolean);
    return Array.from(new Set([...PASSWORD_CATEGORIES, ...custom]));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!query) return true;
        return [
          item.website,
          item.url,
          item.username,
          item.email,
          item.category,
          item.notes,
          ...(item.recoveryContacts ?? []).map((c) => `${c.label ?? ''} ${c.value}`),
          ...(item.customLines ?? []).map((l) => `${l.label} ${l.value}`),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'website-asc') return a.website.localeCompare(b.website);
        if (sortBy === 'category-asc') return a.category.localeCompare(b.category);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [records, searchQuery, categoryFilter, sortBy]);

  const activeViewing = viewingRecord
    ? records.find((r) => r.id === viewingRecord.id) ?? viewingRecord
    : null;

  const hasFilters = Boolean(searchQuery) || categoryFilter !== 'all';

  return (
    <div className="space-y-4">
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search website, username, email, notes..."
        filterLabel="Category"
        filterValue={categoryFilter}
        onFilterChange={setCategoryFilter}
        filterOptions={[
          { label: 'All Categories', value: 'all' },
          ...availableCategories.map((c) => ({ label: c, value: c })),
        ]}
        sortValue={sortBy}
        onSortChange={setSortBy}
        sortOptions={[
          { label: 'Recently Modified', value: 'newest' },
          { label: 'Website (A–Z)', value: 'website-asc' },
          { label: 'Category', value: 'category-asc' },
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
            {hasFilters ? 'No matching passwords' : 'No passwords saved'}
          </h3>
          <div className="mt-5">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategoryFilter('all');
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
                <span>Add Password</span>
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
                title={item.website}
                pinned={Boolean(item.pinned)}
                revealed={revealed}
                onView={() => setViewingRecord(item)}
                onTogglePin={() => onTogglePin(item.id, item.website)}
                onToggleReveal={() => toggleReveal(item.id)}
                onCopyAll={() => void handleCopyAll(item)}
                onEdit={() => openEditModal(item)}
                onDelete={() => setDeletingRecord(item)}
                onCopyRow={(val, label) => void handleCopy(val, label, item.website)}
                rows={[
                  {
                    key: 'username',
                    value: item.username || '—',
                    copyValue: item.username,
                    copyLabel: 'Username',
                  },
                  {
                    key: 'email',
                    value: item.email || '—',
                    copyValue: item.email,
                    copyLabel: 'Email',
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
        title={activeViewing?.website ?? 'Password Detail'}
        subtitle={activeViewing?.category}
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
                onClick={() => onTogglePin(activeViewing.id, activeViewing.website)}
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
              {sanitizeExternalUrl(activeViewing.url) && (
                <a
                  href={sanitizeExternalUrl(activeViewing.url)!}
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
            <DetailRow label="Website" value={activeViewing.website} />
            <DetailRow
              label="URL"
              mono
              value={activeViewing.url}
              actions={
                activeViewing.url && (
                  <button
                    type="button"
                    onClick={() => handleCopy(activeViewing.url, 'URL', activeViewing.website)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow label="Category" value={activeViewing.category} />
            <DetailRow
              label="Username"
              value={activeViewing.username}
              actions={
                activeViewing.username && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(activeViewing.username, 'Username', activeViewing.website)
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
                    onClick={() => handleCopy(activeViewing.email, 'Email', activeViewing.website)}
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
                        handleCopy(activeViewing.password, 'Password', activeViewing.website)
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
              contacts={activeViewing.recoveryContacts}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.website)}
            />
            <CustomLinesViewRows
              lines={activeViewing.customLines}
              revealed={isRevealed(activeViewing.id)}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.website)}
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
        title={editingRecord ? 'Edit Password' : 'Add Password'}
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
              form="password-record-form"
              className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              {editingRecord ? 'Save Changes' : 'Save'}
            </button>
          </>
        }
      >
        <form id="password-record-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWrapper label="Website Name" htmlFor="pwdWebsite" error={errors.website}>
              <input
                id="pwdWebsite"
                type="text"
                value={form.website}
                onChange={(e) => setForm({ ...form, website: e.target.value })}
                placeholder="Cloud Portal"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Category" htmlFor="pwdCategory">
              <CategorySelectWithCustom
                id="pwdCategory"
                ariaLabel="Password Category"
                value={form.category}
                presets={availableCategories}
                onChange={(val) => setForm({ ...form, category: val })}
              />
            </FieldWrapper>

            <FieldWrapper label="Website URL" htmlFor="pwdUrl" error={errors.url}>
              <input
                id="pwdUrl"
                type="text"
                value={form.url}
                onChange={(e) => setForm({ ...form, url: e.target.value })}
                placeholder="https://example.com"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Username" htmlFor="pwdUsername" error={errors.username}>
              <input
                id="pwdUsername"
                type="text"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                placeholder="username"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Email" htmlFor="pwdEmail" error={errors.email}>
              <input
                id="pwdEmail"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="user@example.com"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Password" htmlFor="pwdValue" error={errors.password}>
              <div className="space-y-1.5">
                <SecretInput
                  id="pwdValue"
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

          <FieldWrapper label="Notes" htmlFor="pwdNotes">
            <textarea
              id="pwdNotes"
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
            onDelete(deletingRecord.id, deletingRecord.website);
            onNotify('info', 'Password deleted', `${deletingRecord.website} removed.`);
          }
        }}
        title="Delete password?"
        description={`This will permanently remove "${deletingRecord?.website}" from your vault.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
