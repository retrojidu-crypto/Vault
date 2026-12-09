import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Edit2,
  Eye,
  EyeOff,
  FolderOpen,
  Pencil,
  Pin,
  Plus,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CustomCategoryModal } from '../../components/CustomCategoryModal';
import {
  DetailRow,
  FieldWrapper,
  inputBaseClass,
  textareaBaseClass,
} from '../../components/FormPrimitives';
import {
  buildCustomCardRows,
  CustomLinesEditor,
  CustomLinesViewRows,
  RecoveryContactsEditor,
  RecoveryContactsViewRows,
  sanitizeCustomLines,
  sanitizeRecoveryContacts,
} from '../../components/RecordExtrasEditor';
import { RecordModal } from '../../components/RecordModal';
import { SearchBar } from '../../components/SearchBar';
import { VaultRecordCard, type VaultCardRow } from '../../components/VaultRecordCard';
import type {
  CustomCardLine,
  CustomCategory,
  CustomCategoryIcon,
  CustomRecord,
  RecoveryContact,
} from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatCustomRecordForCopy,
  formatDateTime,
  generateId,
  isValidEmail,
} from '../../lib/utils';

interface CustomCategoryPageProps {
  category: CustomCategory;
  records: CustomRecord[];
  onCreate: (record: CustomRecord, label: string) => void;
  onUpdate: (record: CustomRecord, label: string) => void;
  onDelete: (id: string, label: string) => void;
  onTogglePin: (id: string, label: string) => void;
  onRenameCategory: (categoryId: string, name: string, icon: CustomCategoryIcon) => void;
  onDeleteCategory: (categoryId: string, name: string) => void;
  onLogCopy: (label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  openCreateTrigger?: number;
}

interface CustomFormState {
  title: string;
  notes: string;
  recoveryContacts: RecoveryContact[];
  customLines: CustomCardLine[];
}

function makeEmptyForm(): CustomFormState {
  return {
    title: '',
    notes: '',
    recoveryContacts: [],
    customLines: [
      {
        id: generateId('line'),
        label: '',
        value: '',
        showCopy: true,
        maskValue: false,
      },
    ],
  };
}

export function CustomCategoryPage({
  category,
  records,
  onCreate,
  onUpdate,
  onDelete,
  onTogglePin,
  onRenameCategory,
  onDeleteCategory,
  onLogCopy,
  onNotify,
  openCreateTrigger,
}: CustomCategoryPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);

  const [viewingRecord, setViewingRecord] = useState<CustomRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<CustomRecord | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<CustomFormState>(() => makeEmptyForm());
  const [recoveryError, setRecoveryError] = useState<string | undefined>(undefined);
  const [deletingRecord, setDeletingRecord] = useState<CustomRecord | null>(null);

  const [editCatOpen, setEditCatOpen] = useState(false);
  const [deleteCatOpen, setDeleteCatOpen] = useState(false);

  const openCreateModal = () => {
    setEditingRecord(null);
    setForm(makeEmptyForm());
    setRecoveryError(undefined);
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      openCreateModal();
    }
  }, [openCreateTrigger]);

  const openEditModal = (record: CustomRecord) => {
    setEditingRecord(record);
    setForm({
      title: record.title,
      notes: record.notes,
      recoveryContacts: record.recoveryContacts
        ? record.recoveryContacts.map((c) => ({ ...c }))
        : [],
      customLines:
        record.customLines && record.customLines.length > 0
          ? record.customLines.map((l) => ({ ...l }))
          : [],
    });
    setRecoveryError(undefined);
    setViewingRecord(null);
    setIsFormOpen(true);
  };

  const isRevealed = (id: string) => revealAll || Boolean(revealedIds[id]);
  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (value: string, label: string, title: string) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${label} is empty.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(`${title} (${label})`);
      onNotify('success', `${label} copied`, 'Copied to clipboard.');
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy value.');
    }
  };

  const handleCopyAll = async (record: CustomRecord) => {
    const ok = await copyTextToClipboard(formatCustomRecordForCopy(record, category.name));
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
    const cleanContacts = sanitizeRecoveryContacts(form.recoveryContacts);
    const cleanLines = sanitizeCustomLines(form.customLines);
    const resolvedTitle =
      form.title.trim() ||
      cleanLines[0]?.value ||
      cleanLines[0]?.label ||
      `Untitled ${category.name}`;

    if (editingRecord) {
      const updated: CustomRecord = {
        ...editingRecord,
        title: resolvedTitle,
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        updatedAt: now,
      };
      onUpdate(updated, updated.title);
      onNotify('success', 'Record updated', `${updated.title} saved.`);
    } else {
      const created: CustomRecord = {
        id: generateId('crec'),
        categoryId: category.id,
        title: resolvedTitle,
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onCreate(created, created.title);
      onNotify('success', 'Record added', `${created.title} saved.`);
    }
    setIsFormOpen(false);
  };

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((item) => {
        if (!q) return true;
        return [
          item.title,
          item.notes,
          ...(item.recoveryContacts ?? []).map((c) => `${c.label ?? ''} ${c.value}`),
          ...(item.customLines ?? []).map((l) => `${l.label} ${l.value}`),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (sortBy === 'title-asc') return a.title.localeCompare(b.title);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [records, searchQuery, sortBy]);

  const activeViewing = viewingRecord
    ? records.find((r) => r.id === viewingRecord.id) ?? viewingRecord
    : null;

  return (
    <div className="space-y-4">
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={`Search ${category.name}...`}
        sortValue={sortBy}
        onSortChange={setSortBy}
        sortOptions={[
          { label: 'Recently Modified', value: 'newest' },
          { label: 'Title (A–Z)', value: 'title-asc' },
        ]}
        rightSlot={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRevealAll((prev) => !prev)}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap dark:border-violet-500/25 dark:bg-[#141024] dark:text-zinc-200 dark:hover:bg-violet-500/15"
            >
              {revealAll ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{revealAll ? 'Hide All' : 'Show All'}</span>
            </button>
            <button
              type="button"
              onClick={() => setEditCatOpen(true)}
              aria-label="Edit category"
              title="Rename category"
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap dark:border-violet-500/25 dark:bg-[#141024] dark:text-zinc-200 dark:hover:bg-violet-500/15"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Rename</span>
            </button>
            <button
              type="button"
              onClick={() => setDeleteCatOpen(true)}
              aria-label="Delete category"
              title="Delete category"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:bg-[#141024] dark:text-red-400 dark:hover:bg-red-500/15"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        }
      />

      {filteredRecords.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-violet-500/20 dark:bg-[#130F23]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-violet-500/25 dark:bg-[#1C1633] dark:text-violet-300">
            <FolderOpen className="h-5 w-5" />
          </div>
          <h3 className="font-display mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {searchQuery ? 'No matching records' : `No ${category.name} records yet`}
          </h3>
          <div className="mt-5">
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#1A1430] dark:text-zinc-200"
              >
                Clear Search
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
              >
                <Plus className="h-4 w-4" />
                <span>Add Entry</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredRecords.map((item) => {
            const revealed = isRevealed(item.id);
            const customRows = buildCustomCardRows(item.customLines, revealed);
            const contactRows: VaultCardRow[] =
              customRows.length === 0
                ? (item.recoveryContacts ?? []).slice(0, 2).map((c) => ({
                    key: c.id,
                    value: c.value,
                    copyValue: c.value,
                    copyLabel: c.label || (c.type === 'email' ? 'Recovery Email' : 'Recovery Phone'),
                    muted: true,
                  }))
                : [];
            const fallbackNoteRow: VaultCardRow[] =
              customRows.length === 0 && contactRows.length === 0 && item.notes
                ? [{ key: 'notes', value: item.notes, muted: true, showCopy: false }]
                : [];

            return (
              <VaultRecordCard
                key={item.id}
                title={item.title}
                pinned={Boolean(item.pinned)}
                revealed={revealed}
                showRevealToggle={(item.customLines ?? []).some((l) => l.maskValue)}
                onView={() => setViewingRecord(item)}
                onTogglePin={() => onTogglePin(item.id, item.title)}
                onToggleReveal={() => toggleReveal(item.id)}
                onCopyAll={() => void handleCopyAll(item)}
                onEdit={() => openEditModal(item)}
                onDelete={() => setDeletingRecord(item)}
                onCopyRow={(val, label) => void handleCopy(val, label, item.title)}
                rows={[...customRows, ...contactRows, ...fallbackNoteRow]}
              />
            );
          })}
        </div>
      )}

      {/* View Mode Modal */}
      <RecordModal
        isOpen={Boolean(activeViewing)}
        onClose={() => setViewingRecord(null)}
        title={activeViewing?.title ?? category.name}
        subtitle={category.name}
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
            <CustomLinesViewRows
              lines={activeViewing.customLines}
              revealed={isRevealed(activeViewing.id)}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.title)}
            />
            <RecoveryContactsViewRows
              contacts={activeViewing.recoveryContacts}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.title)}
            />
            <DetailRow label="Created" mono value={formatDateTime(activeViewing.createdAt)} />
            <DetailRow label="Last Modified" mono value={formatDateTime(activeViewing.updatedAt)} />
            <div className="pt-3">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
              <p
                data-selectable="true"
                className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
              >
                {activeViewing.notes || '—'}
              </p>
            </div>
          </div>
        )}
      </RecordModal>

      {/* Add / Edit Modal */}
      <RecordModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingRecord ? `Edit ${category.name} Entry` : `Add ${category.name} Entry`}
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
              form="custom-record-form"
              className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              {editingRecord ? 'Save Changes' : 'Save'}
            </button>
          </>
        }
      >
        <form id="custom-record-form" onSubmit={handleSubmit} className="space-y-4">
          <FieldWrapper label="Title" htmlFor="customRecTitle">
            <input
              id="customRecTitle"
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={`Entry name in ${category.name}`}
              className={inputBaseClass}
            />
          </FieldWrapper>

          <CustomLinesEditor
            lines={form.customLines}
            onChange={(customLines) => setForm({ ...form, customLines })}
          />

          <RecoveryContactsEditor
            contacts={form.recoveryContacts}
            onChange={(recoveryContacts) => {
              setRecoveryError(undefined);
              setForm({ ...form, recoveryContacts });
            }}
            error={recoveryError}
          />

          <FieldWrapper label="Notes" htmlFor="customRecNotes">
            <textarea
              id="customRecNotes"
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Notes..."
              className={textareaBaseClass}
            />
          </FieldWrapper>
        </form>
      </RecordModal>

      <CustomCategoryModal
        isOpen={editCatOpen}
        onClose={() => setEditCatOpen(false)}
        editingCategory={category}
        onSave={(name, icon) => {
          onRenameCategory(category.id, name, icon);
          onNotify('success', 'Category updated', name);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingRecord)}
        onClose={() => setDeletingRecord(null)}
        onConfirm={() => {
          if (deletingRecord) {
            onDelete(deletingRecord.id, deletingRecord.title);
            onNotify('info', 'Record deleted', `${deletingRecord.title} removed.`);
          }
        }}
        title="Delete record?"
        description={`This will permanently remove "${deletingRecord?.title}" from ${category.name}.`}
        confirmLabel="Delete"
      />

      <ConfirmDialog
        isOpen={deleteCatOpen}
        onClose={() => setDeleteCatOpen(false)}
        onConfirm={() => {
          onDeleteCategory(category.id, category.name);
        }}
        title={`Delete "${category.name}"?`}
        description="This deletes this custom category and all entries inside it."
        confirmLabel="Delete Category"
      />
    </div>
  );
}
