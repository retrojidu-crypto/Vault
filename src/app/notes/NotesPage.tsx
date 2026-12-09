import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Edit2, FolderOpen, Pin, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  DetailRow,
  FieldWrapper,
  inputBaseClass,
  textareaBaseClass,
} from '../../components/FormPrimitives';
import {
  buildCustomCardRows,
  CategorySelectWithCustom,
  CustomLinesEditor,
  CustomLinesViewRows,
  sanitizeCustomLines,
} from '../../components/RecordExtrasEditor';
import { RecordModal } from '../../components/RecordModal';
import { SearchBar } from '../../components/SearchBar';
import { VaultRecordCard } from '../../components/VaultRecordCard';
import type { CustomCardLine, NoteCategory, NoteRecord } from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatDateTime,
  formatNoteRecordForCopy,
  generateId,
  maskSecret,
} from '../../lib/utils';

interface NotesPageProps {
  records: NoteRecord[];
  onCreate: (record: NoteRecord, label: string) => void;
  onUpdate: (record: NoteRecord, label: string) => void;
  onDelete: (id: string, label: string) => void;
  onTogglePin: (id: string, label: string) => void;
  onLogCopy: (label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  openCreateTrigger?: number;
}

const NOTE_CATEGORIES: NoteCategory[] = [
  'Personal',
  'Finance',
  'Security',
  'Work',
  'Travel',
  'Legal',
];

interface NoteFormState {
  title: string;
  description: string;
  category: NoteCategory;
  tagsInput: string;
  customLines: CustomCardLine[];
}

const EMPTY_FORM: NoteFormState = {
  title: '',
  description: '',
  category: 'Personal',
  tagsInput: '',
  customLines: [],
};

export function NotesPage({
  records,
  onCreate,
  onUpdate,
  onDelete,
  onTogglePin,
  onLogCopy,
  onNotify,
  openCreateTrigger,
}: NotesPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [sortBy, setSortBy] = useState('updated-desc');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  const [viewingNote, setViewingNote] = useState<NoteRecord | null>(null);
  const [editingNote, setEditingNote] = useState<NoteRecord | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<NoteFormState>(EMPTY_FORM);
  const [deletingNote, setDeletingNote] = useState<NoteRecord | null>(null);

  const openCreateModal = () => {
    setEditingNote(null);
    setForm(EMPTY_FORM);
    setIsFormOpen(true);
  };

  useEffect(() => {
    if (openCreateTrigger && openCreateTrigger > 0) {
      openCreateModal();
    }
  }, [openCreateTrigger]);

  const openEditModal = (note: NoteRecord) => {
    setEditingNote(note);
    setForm({
      title: note.title,
      description: note.description,
      category: note.category,
      tagsInput: note.tags.join(', '),
      customLines: note.customLines ? note.customLines.map((l) => ({ ...l })) : [],
    });
    setViewingNote(null);
    setIsFormOpen(true);
  };

  const handleCopyField = async (value: string, label: string, title: string) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${label} is empty.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(`${title} (${label})`);
      onNotify('success', `${label} copied`, 'Copied to clipboard.');
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy note.');
    }
  };

  const handleCopyAll = async (note: NoteRecord) => {
    const ok = await copyTextToClipboard(formatNoteRecordForCopy(note));
    if (ok) {
      onLogCopy(`${note.title} (All Details)`);
      onNotify('success', 'All details copied', `${note.title} copied as formatted text.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy note.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const tags = form.tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const now = new Date().toISOString();
    const resolvedTitle = form.title.trim() || 'Untitled Note';
    const resolvedCategory = form.category.trim() || 'Personal';
    const cleanLines = sanitizeCustomLines(form.customLines);

    if (editingNote) {
      const updated: NoteRecord = {
        ...editingNote,
        title: resolvedTitle,
        description: form.description.trim(),
        category: resolvedCategory,
        tags,
        customLines: cleanLines,
        updatedAt: now,
      };
      onUpdate(updated, updated.title);
      onNotify('success', 'Note updated', `${updated.title} saved.`);
    } else {
      const created: NoteRecord = {
        id: generateId('note'),
        title: resolvedTitle,
        description: form.description.trim(),
        category: resolvedCategory,
        tags,
        customLines: cleanLines,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onCreate(created, created.title);
      onNotify('success', 'Note created', `${created.title} saved.`);
    }
    setIsFormOpen(false);
  };

  const availableCategories = useMemo(
    () =>
      Array.from(
        new Set([...NOTE_CATEGORIES, ...records.map((r) => r.category).filter(Boolean)])
      ),
    [records]
  );

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records
      .filter((item) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (!query) return true;
        return [
          item.title,
          item.description,
          item.category,
          item.tags.join(' '),
          ...(item.customLines ?? []).map((l) => `${l.label} ${l.value}`),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'created-desc') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        if (sortBy === 'oldest') {
          return new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        }
        if (sortBy === 'title-asc') {
          return a.title.localeCompare(b.title);
        }
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [records, searchQuery, categoryFilter, sortBy]);

  const activeViewing = viewingNote
    ? records.find((r) => r.id === viewingNote.id) ?? viewingNote
    : null;

  const hasFilters = Boolean(searchQuery) || categoryFilter !== 'all';

  return (
    <div className="space-y-4">
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search note titles, content, tags..."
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
          { label: 'Last Modified', value: 'updated-desc' },
          { label: 'Recently Created', value: 'created-desc' },
          { label: 'Oldest First', value: 'oldest' },
          { label: 'Title (A–Z)', value: 'title-asc' },
        ]}
      />

      {filteredNotes.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-violet-500/20 dark:bg-[#130F23]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-violet-500/25 dark:bg-[#1C1633] dark:text-violet-300">
            <FolderOpen className="h-5 w-5" />
          </div>
          <h3 className="font-display mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {hasFilters ? 'No matching notes' : 'No private notes yet'}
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
                <span>Add Private Note</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredNotes.map((note) => {
            const revealed = Boolean(revealedIds[note.id]);
            return (
              <VaultRecordCard
                key={note.id}
                title={note.title}
                pinned={Boolean(note.pinned)}
                revealed={revealed}
                onView={() => setViewingNote(note)}
                onTogglePin={() => onTogglePin(note.id, note.title)}
                onToggleReveal={() =>
                  setRevealedIds((prev) => ({ ...prev, [note.id]: !prev[note.id] }))
                }
                onCopyAll={() => void handleCopyAll(note)}
                onEdit={() => openEditModal(note)}
                onDelete={() => setDeletingNote(note)}
                onCopyRow={(val, label) => void handleCopyField(val, label, note.title)}
                rows={[
                  {
                    key: 'category',
                    value: note.category,
                  },
                  {
                    key: 'tags',
                    value: note.tags.length > 0 ? note.tags.join(', ') : 'No tags',
                    muted: true,
                  },
                  {
                    key: 'content',
                    value: revealed
                      ? note.description || '—'
                      : note.description
                        ? maskSecret(note.description, 4)
                        : '—',
                    copyValue: note.description,
                    copyLabel: 'Note Content',
                    muted: true,
                  },
                  ...buildCustomCardRows(note.customLines, revealed),
                ]}
              />
            );
          })}
        </div>
      )}

      <RecordModal
        isOpen={Boolean(activeViewing)}
        onClose={() => setViewingNote(null)}
        title={activeViewing?.title ?? 'Private Note'}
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
                  setViewingNote(null);
                  setDeletingNote(target);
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
          <div className="space-y-4">
            <div>
              <DetailRow label="Category" value={activeViewing.category} />
              <DetailRow
                label="Tags"
                value={activeViewing.tags.length > 0 ? activeViewing.tags.join(', ') : '—'}
              />
              <CustomLinesViewRows
                lines={activeViewing.customLines}
                revealed={Boolean(revealedIds[activeViewing.id])}
                onCopy={(val, label) => void handleCopyField(val, label, activeViewing.title)}
              />
              <DetailRow label="Created" mono value={formatDateTime(activeViewing.createdAt)} />
              <DetailRow
                label="Last Modified"
                mono
                value={formatDateTime(activeViewing.updatedAt)}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Content
                </span>
                {activeViewing.description && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyField(activeViewing.description, 'Content', activeViewing.title)
                    }
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )}
              </div>
              <div
                data-selectable="true"
                className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 text-sm leading-relaxed whitespace-pre-wrap text-zinc-800 dark:border-violet-500/20 dark:bg-[#0D0A1A] dark:text-zinc-200"
              >
                {activeViewing.description || '—'}
              </div>
            </div>
          </div>
        )}
      </RecordModal>

      <RecordModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        title={editingNote ? 'Edit Private Note' : 'Add Private Note'}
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
              form="note-record-form"
              className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              {editingNote ? 'Save Changes' : 'Save'}
            </button>
          </>
        }
      >
        <form id="note-record-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWrapper label="Note Title" htmlFor="noteTitle">
              <input
                id="noteTitle"
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Note title"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Category" htmlFor="noteCategory">
              <CategorySelectWithCustom
                id="noteCategory"
                ariaLabel="Note Category"
                value={form.category}
                presets={availableCategories}
                onChange={(val) => setForm({ ...form, category: val })}
              />
            </FieldWrapper>
          </div>

          <FieldWrapper label="Tags (comma-separated)" htmlFor="noteTags">
            <input
              id="noteTags"
              type="text"
              value={form.tagsInput}
              onChange={(e) => setForm({ ...form, tagsInput: e.target.value })}
              placeholder="tag1, tag2"
              className={inputBaseClass}
            />
          </FieldWrapper>

          <CustomLinesEditor
            lines={form.customLines}
            onChange={(customLines) => setForm({ ...form, customLines })}
          />

          <FieldWrapper label="Note Content" htmlFor="noteDescription">
            <textarea
              id="noteDescription"
              rows={6}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Write your note..."
              className={textareaBaseClass}
            />
          </FieldWrapper>
        </form>
      </RecordModal>

      <ConfirmDialog
        isOpen={Boolean(deletingNote)}
        onClose={() => setDeletingNote(null)}
        onConfirm={() => {
          if (deletingNote) {
            onDelete(deletingNote.id, deletingNote.title);
            onNotify('info', 'Note deleted', `${deletingNote.title} removed.`);
          }
        }}
        title="Delete note?"
        description={`This will permanently remove "${deletingNote?.title}" from your vault.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
