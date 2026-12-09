import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Edit2, Eye, EyeOff, FolderOpen, Pin, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CustomSelect } from '../../components/CustomSelect';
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
  BankAccountType,
  BankRecord,
  CardType,
  CustomCardLine,
  RecoveryContact,
} from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatBankRecordForCopy,
  formatDateTime,
  generateId,
  isValidEmail,
  maskSecret,
} from '../../lib/utils';

interface BanksPageProps {
  records: BankRecord[];
  onCreate: (record: BankRecord, label: string) => void;
  onUpdate: (record: BankRecord, label: string) => void;
  onDelete: (id: string, label: string) => void;
  onTogglePin: (id: string, label: string) => void;
  onLogCopy: (label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
  openCreateTrigger?: number;
}

const ACCOUNT_TYPES: BankAccountType[] = [
  'Checking',
  'Savings',
  'Business',
  'Credit',
  'Investment',
];

const CARD_TYPES: CardType[] = ['Debit', 'Credit', 'Virtual', 'None'];

interface BankFormState {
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
  recoveryContacts: RecoveryContact[];
  customLines: CustomCardLine[];
}

const EMPTY_FORM: BankFormState = {
  bankName: '',
  accountHolder: '',
  accountNumber: '',
  accountType: 'Checking',
  branch: '',
  routingNumber: '',
  cardNickname: '',
  cardType: 'Debit',
  expiry: '',
  notes: '',
  recoveryContacts: [],
  customLines: [],
};

export function BanksPage({
  records,
  onCreate,
  onUpdate,
  onDelete,
  onTogglePin,
  onLogCopy,
  onNotify,
  openCreateTrigger,
}: BanksPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [revealAll, setRevealAll] = useState(false);

  const [viewingRecord, setViewingRecord] = useState<BankRecord | null>(null);
  const [editingRecord, setEditingRecord] = useState<BankRecord | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<BankFormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof BankFormState | 'recovery', string>>>(
    {}
  );
  const [deletingRecord, setDeletingRecord] = useState<BankRecord | null>(null);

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

  const openEditModal = (record: BankRecord) => {
    setEditingRecord(record);
    setForm({
      bankName: record.bankName,
      accountHolder: record.accountHolder,
      accountNumber: record.accountNumber,
      accountType: record.accountType,
      branch: record.branch,
      routingNumber: record.routingNumber,
      cardNickname: record.cardNickname,
      cardType: record.cardType,
      expiry: record.expiry,
      notes: record.notes,
      recoveryContacts: record.recoveryContacts ? record.recoveryContacts.map((c) => ({ ...c })) : [],
      customLines: record.customLines ? record.customLines.map((l) => ({ ...l })) : [],
    });
    setErrors({});
    setViewingRecord(null);
    setIsFormOpen(true);
  };

  const isRowRevealed = (id: string) => revealAll || Boolean(revealedIds[id]);
  const toggleRowReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (value: string, fieldLabel: string, bankName: string) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${fieldLabel} is empty.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(`${bankName} (${fieldLabel})`);
      onNotify('success', `${fieldLabel} copied`, 'Copied to clipboard.');
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy to clipboard.');
    }
  };

  const handleCopyAll = async (record: BankRecord) => {
    const ok = await copyTextToClipboard(formatBankRecordForCopy(record));
    if (ok) {
      onLogCopy(`${record.bankName} (All Details)`);
      onNotify('success', 'All details copied', `${record.bankName} copied as formatted text.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy details.');
    }
  };

  const validateForm = (): boolean => {
    const nextErrors: Partial<Record<keyof BankFormState | 'recovery', string>> = {};
    if (form.expiry.trim() && !/^(0[1-9]|1[0-2])\/\d{2}$/.test(form.expiry.trim())) {
      nextErrors.expiry = 'Use MM/YY format (e.g. 08/29).';
    }
    const badEmail = form.recoveryContacts.find(
      (c) => c.type === 'email' && c.value.trim() && !isValidEmail(c.value)
    );
    if (badEmail) {
      nextErrors.recovery = `Invalid recovery email: ${badEmail.value}`;
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const now = new Date().toISOString();
    const resolvedName = form.bankName.trim() || form.cardNickname.trim() || 'Untitled Bank';
    const resolvedType = form.accountType.trim() || 'Checking';
    const cleanContacts = sanitizeRecoveryContacts(form.recoveryContacts);
    const cleanLines = sanitizeCustomLines(form.customLines);

    if (editingRecord) {
      const updated: BankRecord = {
        ...editingRecord,
        bankName: resolvedName,
        accountHolder: form.accountHolder.trim(),
        accountNumber: form.accountNumber.trim(),
        accountType: resolvedType,
        branch: form.branch.trim(),
        routingNumber: form.routingNumber.trim(),
        cardNickname: form.cardNickname.trim(),
        cardType: form.cardType,
        expiry: form.expiry.trim(),
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        updatedAt: now,
      };
      onUpdate(updated, updated.bankName);
      onNotify('success', 'Bank record updated', `${updated.bankName} saved.`);
    } else {
      const created: BankRecord = {
        id: generateId('bank'),
        bankName: resolvedName,
        accountHolder: form.accountHolder.trim(),
        accountNumber: form.accountNumber.trim(),
        accountType: resolvedType,
        branch: form.branch.trim(),
        routingNumber: form.routingNumber.trim(),
        cardNickname: form.cardNickname.trim(),
        cardType: form.cardType,
        expiry: form.expiry.trim(),
        notes: form.notes.trim(),
        recoveryContacts: cleanContacts,
        customLines: cleanLines,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      };
      onCreate(created, created.bankName);
      onNotify('success', 'Bank record added', `${created.bankName} saved.`);
    }
    setIsFormOpen(false);
  };

  const availableTypes = useMemo(() => {
    const custom = records.map((r) => r.accountType).filter(Boolean);
    return Array.from(new Set([...ACCOUNT_TYPES, ...custom]));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return records
      .filter((item) => {
        if (typeFilter !== 'all' && item.accountType !== typeFilter) return false;
        if (!query) return true;
        return [
          item.bankName,
          item.accountHolder,
          item.accountNumber,
          item.accountType,
          item.branch,
          item.routingNumber,
          item.cardNickname,
          item.cardType,
          item.notes,
          ...(item.recoveryContacts ?? []).map((c) => `${c.label ?? ''} ${c.value}`),
          ...(item.customLines ?? []).map((l) => `${l.label} ${l.value}`),
        ]
          .join(' ')
          .toLowerCase()
          .includes(query);
      })
      .sort((a, b) => {
        if (sortBy === 'name-asc') return a.bankName.localeCompare(b.bankName);
        if (sortBy === 'type-asc') return a.accountType.localeCompare(b.accountType);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }, [records, searchQuery, typeFilter, sortBy]);

  const activeViewing = viewingRecord
    ? records.find((r) => r.id === viewingRecord.id) ?? viewingRecord
    : null;

  const hasFilters = Boolean(searchQuery) || typeFilter !== 'all';

  return (
    <div className="space-y-4">
      <SearchBar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search bank, holder, account, branch..."
        filterLabel="Type"
        filterValue={typeFilter}
        onFilterChange={setTypeFilter}
        filterOptions={[
          { label: 'All Types', value: 'all' },
          ...availableTypes.map((t) => ({ label: t, value: t })),
        ]}
        sortValue={sortBy}
        onSortChange={setSortBy}
        sortOptions={[
          { label: 'Recently Modified', value: 'newest' },
          { label: 'Bank Name (A–Z)', value: 'name-asc' },
          { label: 'Account Type', value: 'type-asc' },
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
            {hasFilters ? 'No matching bank records' : 'No bank details stored'}
          </h3>
          <div className="mt-5">
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setTypeFilter('all');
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
                <span>Add Bank Detail</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filteredRecords.map((item) => {
            const revealed = isRowRevealed(item.id);
            return (
              <VaultRecordCard
                key={item.id}
                title={item.bankName}
                pinned={Boolean(item.pinned)}
                revealed={revealed}
                onView={() => setViewingRecord(item)}
                onTogglePin={() => onTogglePin(item.id, item.bankName)}
                onToggleReveal={() => toggleRowReveal(item.id)}
                onCopyAll={() => void handleCopyAll(item)}
                onEdit={() => openEditModal(item)}
                onDelete={() => setDeletingRecord(item)}
                onCopyRow={(val, label) => void handleCopy(val, label, item.bankName)}
                rows={[
                  {
                    key: 'holder',
                    value: item.accountHolder || item.accountType,
                    copyValue: item.accountHolder,
                    copyLabel: 'Account Holder',
                  },
                  {
                    key: 'account',
                    value: revealed ? item.accountNumber : maskSecret(item.accountNumber, 4),
                    copyValue: item.accountNumber,
                    copyLabel: 'Account Number',
                    mono: true,
                    muted: true,
                  },
                  {
                    key: 'routing',
                    value: revealed ? item.routingNumber : maskSecret(item.routingNumber, 4),
                    copyValue: item.routingNumber,
                    copyLabel: 'Routing Number',
                    mono: true,
                    muted: true,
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
        title={activeViewing?.bankName ?? 'Bank Details'}
        subtitle={activeViewing?.accountType}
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
                onClick={() => onTogglePin(activeViewing.id, activeViewing.bankName)}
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
            <DetailRow
              label="Bank Name"
              value={activeViewing.bankName}
              actions={
                activeViewing.bankName && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(activeViewing.bankName, 'Bank Name', activeViewing.bankName)
                    }
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow
              label="Account Holder"
              value={activeViewing.accountHolder}
              actions={
                activeViewing.accountHolder && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        activeViewing.accountHolder,
                        'Account Holder',
                        activeViewing.bankName
                      )
                    }
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow label="Account Type" value={activeViewing.accountType} />
            <DetailRow
              label="Account Number"
              mono
              value={
                isRowRevealed(activeViewing.id)
                  ? activeViewing.accountNumber
                  : maskSecret(activeViewing.accountNumber, 4)
              }
              actions={
                activeViewing.accountNumber && (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleRowReveal(activeViewing.id)}
                      className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-violet-500/15"
                    >
                      {isRowRevealed(activeViewing.id) ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          activeViewing.accountNumber,
                          'Account Number',
                          activeViewing.bankName
                        )
                      }
                      className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                    >
                      Copy
                    </button>
                  </>
                )
              }
            />
            <DetailRow
              label="Routing Number"
              mono
              value={
                isRowRevealed(activeViewing.id)
                  ? activeViewing.routingNumber
                  : maskSecret(activeViewing.routingNumber, 4)
              }
              actions={
                activeViewing.routingNumber && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(
                        activeViewing.routingNumber,
                        'Routing Number',
                        activeViewing.bankName
                      )
                    }
                    className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                  >
                    Copy
                  </button>
                )
              }
            />
            <DetailRow label="Branch" value={activeViewing.branch} />
            <DetailRow label="Card Nickname" value={activeViewing.cardNickname} />
            <DetailRow label="Card Type" value={activeViewing.cardType} />
            <DetailRow label="Card Expiry" mono value={activeViewing.expiry} />
            <RecoveryContactsViewRows
              contacts={activeViewing.recoveryContacts}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.bankName)}
            />
            <CustomLinesViewRows
              lines={activeViewing.customLines}
              revealed={isRowRevealed(activeViewing.id)}
              onCopy={(val, label) => void handleCopy(val, label, activeViewing.bankName)}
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
        title={editingRecord ? 'Edit Bank Detail' : 'Add Bank Detail'}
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
              form="bank-record-form"
              className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
            >
              {editingRecord ? 'Save Changes' : 'Save'}
            </button>
          </>
        }
      >
        <form id="bank-record-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FieldWrapper label="Bank Name" htmlFor="bankName" error={errors.bankName}>
              <input
                id="bankName"
                type="text"
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                placeholder="Northbridge Bank"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Account Holder" htmlFor="accountHolder" error={errors.accountHolder}>
              <input
                id="accountHolder"
                type="text"
                value={form.accountHolder}
                onChange={(e) => setForm({ ...form, accountHolder: e.target.value })}
                placeholder="Alex Morgan"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Account Number" htmlFor="accountNumber" error={errors.accountNumber}>
              <SecretInput
                id="accountNumber"
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                placeholder="Account number"
              />
            </FieldWrapper>

            <FieldWrapper label="Routing Number" htmlFor="routingNumber" error={errors.routingNumber}>
              <input
                id="routingNumber"
                type="text"
                value={form.routingNumber}
                onChange={(e) => setForm({ ...form, routingNumber: e.target.value })}
                placeholder="000010001"
                className={cn(inputBaseClass, 'font-mono')}
              />
            </FieldWrapper>

            <FieldWrapper label="Account Type" htmlFor="accountType">
              <CategorySelectWithCustom
                id="accountType"
                ariaLabel="Account Type"
                value={form.accountType}
                presets={availableTypes}
                onChange={(val) => setForm({ ...form, accountType: val })}
              />
            </FieldWrapper>

            <FieldWrapper label="Branch" htmlFor="branch">
              <input
                id="branch"
                type="text"
                value={form.branch}
                onChange={(e) => setForm({ ...form, branch: e.target.value })}
                placeholder="Downtown Branch"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <FieldWrapper label="Card Nickname" htmlFor="cardNickname">
              <input
                id="cardNickname"
                type="text"
                value={form.cardNickname}
                onChange={(e) => setForm({ ...form, cardNickname: e.target.value })}
                placeholder="Everyday Card"
                className={inputBaseClass}
              />
            </FieldWrapper>

            <div className="grid grid-cols-2 gap-3">
              <FieldWrapper label="Card Type" htmlFor="cardType">
                <CustomSelect
                  id="cardType"
                  ariaLabel="Card Type"
                  value={form.cardType}
                  onChange={(val) => setForm({ ...form, cardType: val as CardType })}
                  options={CARD_TYPES.map((ct) => ({ label: ct, value: ct }))}
                />
              </FieldWrapper>

              <FieldWrapper label="Expiry (MM/YY)" htmlFor="expiry" error={errors.expiry}>
                <input
                  id="expiry"
                  type="text"
                  value={form.expiry}
                  onChange={(e) => setForm({ ...form, expiry: e.target.value })}
                  placeholder="08/29"
                  className={cn(inputBaseClass, 'font-mono')}
                />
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

          <FieldWrapper label="Notes" htmlFor="bankNotes">
            <textarea
              id="bankNotes"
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
            onDelete(deletingRecord.id, deletingRecord.bankName);
            onNotify('info', 'Bank record deleted', `${deletingRecord.bankName} removed.`);
          }
        }}
        title="Delete bank detail?"
        description={`This will permanently remove "${deletingRecord?.bankName}" from your vault.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
