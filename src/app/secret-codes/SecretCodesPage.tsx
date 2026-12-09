import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Edit2, Eye, EyeOff, FolderOpen, Pin, Plus, Trash2 } from 'lucide-react';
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
  SecretCodeCategory,
  SecretCodeRecord,
} from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatDateTime,
  formatSecretCodeRecordForCopy,
  generateId,
  isValidEmail,
  maskSecret,
} from '../../lib/utils';

interface SecretCodesPageProps {
  records: SecretCodeRecord[];
  onCreate: (record: SecretCodeRecord, label: string) => void;
  onUpdate: (record: SecretCodeRecord, label: string) => void;
  onDelete: (id: string, label: string) => void;
  onTogglePin: (id: string, label: string) => void;
  onLogCopy: (label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  openCreateTrigger?: number;
}

const CODE_CATEGORIES: SecretCodeCategory[] = [
  '2FA Backup',
  'Recovery Key',
  'PIN',
  'Access Token',
  'License Key',
  'Safe Combination',
];

interface SecretCodeFormState {
  title: string;
  value: string;
  category: SecretCodeCategory;
  service: string;
  description: string;
  notes: string;
  recoveryContacts: RecoveryContact[];
  customLines: CustomCardLine[];
}

const EMPTY_FORM: SecretCodeFormState = {
  title: '',
  value: '',
  category: '2FA Backup',
  service: '',
  description: '',
  notes: '',
  recoveryContacts: [],
  customLines: [],
};

export function SecretCodesPage({
  records,
  onCreate,
  onUpdate,
  onDelete,
  onTogglePin,
  onLogCopy,
  onNotify,
  openCreateTrigger,
}: SecretCodesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);

  const [viewingRecord, setViewingRecord] = useState<SecretCodeRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<SecretCodeRecord | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<SecretCodeFormState>(EMPTY_FORM);
  const [recoveryError, setRecoveryError] = useState<string | undefined>(undefined);
  const [deletingRecord, setDeletingRecord] = useState<SecretCodeRecord | null>(null);

  const openCreateModal = () => {
    setEditingRecord(null);
    setForm(EMPTY_FORM);
    setRecoveryError(undefined);
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      openCreateModal();
    }
  }, [openCreateTrigger]);

  const openEditModal = (record: SecretCodeRecord) => {
    setEditingRecord(record);
    setForm({
      title: record.title,
      value: record.value,
      category: record.category,
      service: record.service,
      description: record.description,
      notes: record.notes,
      recoveryContacts: record.recoveryContacts
        ? record.recoveryContacts.map((c) => ({ ...c }))
        : [],
      customLines: record.customLines ? record.customLines.map((l) => ({ ...l })) : [],
    });
    setRecoveryError(undefined);
    setViewingRecord(null);
    setIsFormOpen(true);
  };

  const isRevealed = (id: string) => revealAll || Boolean(revealedIds[id]);
  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (value: string, fieldLabel: string, title: string) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${fieldLabel} is blank.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(`${title} (${fieldLabel})`);
      onNotify('success', `${fieldLabel} copied`, `${title} copied.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy code.');
    }
  };

  const handleCopyAll = async (record: SecretCodeRecord) => {
    const ok = await copyTextToClipboard(formatSecretCodeRecordForCopy(record));
    if (ok) {
      onLogCopy(`${record.title} (All Details)`);
      onNotify('success', 'All details copied', `${record.title} copied as formatted text.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy details.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const badEmail = form.recoveryContacts.find(
      (c) => c.type === 'email' && c.value.trim() && !isValidEmail(c.value)
    );
    if (badEmail) {
      setRecoveryError(`Invalid recovery email: ${badEmail.value}`);
      return;
    }
    setRecoveryError(undefined);

    const now = new Date().toISOString();
    const resolvedTitle = form.title.trim() || form.service.trim() || 'Untitled Secret Code';
    const resolvedCategory = form.category.trim() || '2FA Backup';
    const cleanContacts = sanitizeRecoveryContacts(form.recoveryContacts);
    const cleanLines = sanitizeCustomLines(form.customLines);

    if (editingRecord) {
      const updated: SecretCodeRecord = {
        ...editingRecord,
        title: resolvedTitle,
        value: form.value.trim(),
        category: resolvedCategory,
        service: form.service.trim(),
        description: form.description.trim(),
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        updatedAt: now,
      };
      onUpdate(updated, updated.title);
      onNotify('success', 'Secret code updated', `${updated.title} saved.`);
    } else {
      const created: SecretCodeRecord = {
        id: generateId('code'),
        title: resolvedTitle,
        value: form.value.trim(),
        category: resolvedCategory,
        service: form.service.trim(),
        description: form.description.trim(),
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onCreate(created, created.title);
      onNotify('success', 'Secret code added', `${created.title} saved.`);
    }
    setIsFormOpen(false);
  };

  const availableCategories = useMemo(
    () =>
      Array.from(
        new Set([...CODE_CATEGORIES, ...records.map((r) => r.category).filter(Boolean)])
      ),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!query) return true;
        return [
          item.title,
          item.value,
          item.category,
          item.service,
          item.description,
          item.notes,
          ...(item.recoveryContacts ?? []).map((c) => `${c.label ?? ''} ${c.value}`),
          ...(item.customLines ?? []).map((l) => `${l.label} ${l.value}`),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
        if (sortBy === 'service-asc') return a.service.localeCompare(b.service);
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
        searchPlaceholder="Search title, service, code, description..."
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
          { label: 'Title (A–Z)', value: 'title-asc' },
          { label: 'Service (A–Z)', value: 'service-asc' },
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
            {hasFilters ? 'No matching secret codes' : 'No secret codes stored'}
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
                <span>Add Secret Code</span>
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
                title={item.title}
                pinned={Boolean(item.pinned)}
                revealed={revealed}
                onView={() => setViewingRecord(item)}
                onTogglePin={() => onTogglePin(item.id, item.title)}
                onToggleReveal={() => toggleReveal(item.id)}
                onCopyAll={() => void handleCopyAll(item)}
                onEdit={() => openEditModal(item)}
                onDelete={() => setDeletingRecord(item)}
                onCopyRow={(val, label) => void handleCopy(val, label, item.title)}
                rows={[
                  {
                    key: 'service',
                    value: item.service || item.category,
                    copyValue: item.service,
                    copyLabel: 'Service',
                  },
                  {
                    key: 'category',
                    value: item.description || item.category,
                    muted: true,
                  },
                  {
                    key: 'value',
                    value: revealed ? item.value : maskSecret(item.value, 4),
                    copyValue: item.value,
                    copyLabel: 'Secret Value',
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
        title={activeViewing?.title ?? 'Secret Code'}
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
                onClick={() => onTogglePin(activeViewing.id, activeViewing.title)}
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
              <button
                type="button"
                onClick={() => {
                  const target = activeViewing;
                  setViewingRecord(null);
                  setDeletingRecord(target);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 px-4 text-sm font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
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
            <DetailRow label="Title" value={activeViewing.title} />
            <DetailRow label="Category" value={activeViewing.category} />
            <DetailRow
              label="Service"
              value={activeViewing.service}
              actions={
                activeViewing.service && (
                  <button
                    type="button"
                    onClick={() => handleCopy(activeViewing.service, 'Service', activeViewing.title)}
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow
              label="Code Value"
              mono
              value={
                isRevealed(activeViewing.id)
                  ? activeViewing.value
                  : maskSecret(activeViewing.value, 4)
              }
              actions={
                activeViewing.value && (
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
                      onClick={() => handleCopy(activeViewing.value, 'Code Value', activeViewing.title)}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                    >
                      Copy
                    </button>
                  </>
                )
              }
            />
            <DetailRow label="Description" value={activeViewing.description} />
            <RecoveryContactsViewRows
              contacts={activeViewing.recoveryContacts}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.title)}
            />
            <CustomLinesViewRows
              lines={activeViewing.customLines}
              revealed={isRevealed(activeViewing.id)}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.title)}
            />
            <DetailRow label="Created" mono value={formatDateTime(activeViewing.createdAt)} />
            <DetailRow label="Last Modified" mono value={formatDateTime(activeViewing.updatedAt)} />
            <div className="pt-3">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Notes
              </span>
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
        title={editingRecord ? 'Edit Secret Code' : 'Add Secret Code'}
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
              form="secret-code-form"
              className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              {editingRecord ? 'Save Changes' : 'Save'}
            </button>
          </>
        }
      >
        <form id="secret-code-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWrapper label="Title" htmlFor="codeTitle">
              <input
                id="codeTitle"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="2FA Backup Code"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Category" htmlFor="codeCategory">
              <CategorySelectWithCustom
                id="codeCategory"
                ariaLabel="Secret Code Category"
                value={form.category}
                presets={availableCategories}
                onChange={(val) => setForm({ ...form, category: val })}
              />
            </FieldWrapper>

            <FieldWrapper label="Service / System" htmlFor="codeService">
              <input
                id="codeService"
                type="text"
                value={form.service}
                onChange={(e) => setForm({ ...form, service: e.target.value })}
                placeholder="Mail Service"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Secret Value" htmlFor="codeValue">
              <SecretInput
                id="codeValue"
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
                placeholder="CODE-98765"
              />
            </FieldWrapper>
          </div>

          <FieldWrapper label="Description" htmlFor="codeDescription">
            <input
              id="codeDescription"
              type="text"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Emergency backup code"
              className={inputBaseClass}
            />
          </FieldWrapper>

          <RecoveryContactsEditor
            contacts={form.recoveryContacts}
            onChange={(recoveryContacts) => {
              setRecoveryError(undefined);
              setForm({ ...form, recoveryContacts });
            }}
            error={recoveryError}
          />

          <CustomLinesEditor
            lines={form.customLines}
            onChange={(customLines) => setForm({ ...form, customLines })}
          />

          <FieldWrapper label="Notes" htmlFor="codeNotes">
            <textarea
              id="codeNotes"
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
            onDelete(deletingRecord.id, deletingRecord.title);
            onNotify('info', 'Secret code deleted', `${deletingRecord.title} removed.`);
          }
        }}
        title="Delete secret code?"
        description={`This will permanently remove "${deletingRecord?.title}" from your vault.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
