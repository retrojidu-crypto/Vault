import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Pin,
  Trash2,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CustomSelect } from '../../components/CustomSelect';
import { DetailRow } from '../../components/FormPrimitives';
import {
  buildCustomCardRows,
  CustomLinesViewRows,
  RecoveryContactsViewRows,
} from '../../components/RecordExtrasEditor';
import { RecordModal } from '../../components/RecordModal';
import { VaultRecordCard, type VaultCardRow } from '../../components/VaultRecordCard';
import type {
  BankRecord,
  CollectionKey,
  CustomRecord,
  NoteRecord,
  PasswordRecord,
  SecretCodeRecord,
  SocialAccountRecord,
  VaultRoute,
  VaultStateSnapshot,
} from '../../lib/types';
import {
  cn,
  copyTextToClipboard,
  formatBankRecordForCopy,
  formatCustomRecordForCopy,
  formatDateTime,
  formatNoteRecordForCopy,
  formatPasswordRecordForCopy,
  formatSecretCodeRecordForCopy,
  formatSocialRecordForCopy,
  getEffectiveSocialRecoveryContacts,
  maskPassword,
  maskSecret,
  sanitizeExternalUrl,
} from '../../lib/utils';

interface PinnedPageProps {
  vault: VaultStateSnapshot;
  onNavigate: (route: VaultRoute) => void;
  onTogglePin: (collection: CollectionKey, id: string, label: string) => void;
  onDeleteRecord: (collection: CollectionKey, id: string, label: string) => void;
  onLogCopy: (collection: CollectionKey, label: string) => void;
  onNotify: (type: 'success' | 'info' | 'error', title: string, description?: string) => void;
}

type PinnedEntry =
  | {
      id: string;
      collection: 'banks';
      route: 'banks';
      categoryLabel: 'Bank Details';
      title: string;
      record: BankRecord;
      updatedAt: string;
    }
  | {
      id: string;
      collection: 'passwords';
      route: 'passwords';
      categoryLabel: 'Passwords';
      title: string;
      record: PasswordRecord;
      updatedAt: string;
    }
  | {
      id: string;
      collection: 'socialAccounts';
      route: 'social-accounts';
      categoryLabel: 'Social Accounts';
      title: string;
      record: SocialAccountRecord;
      updatedAt: string;
    }
  | {
      id: string;
      collection: 'secretCodes';
      route: 'secret-codes';
      categoryLabel: 'Secret Codes';
      title: string;
      record: SecretCodeRecord;
      updatedAt: string;
    }
  | {
      id: string;
      collection: 'notes';
      route: 'notes';
      categoryLabel: 'Private Notes';
      title: string;
      record: NoteRecord;
      updatedAt: string;
    }
  | {
      id: string;
      collection: 'customRecords';
      route: VaultRoute;
      categoryLabel: string;
      title: string;
      record: CustomRecord;
      updatedAt: string;
    };

export function PinnedPage({
  vault,
  onNavigate,
  onTogglePin,
  onDeleteRecord,
  onLogCopy,
  onNotify,
}: PinnedPageProps) {
  const [filterCollection, setFilterCollection] = useState('all');
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [viewingRef, setViewingRef] = useState<{ collection: CollectionKey; id: string } | null>(null);
  const [deletingItem, setDeletingItem] = useState<PinnedEntry | null>(null);

  const customCategories = vault.customCategories ?? [];
  const customRecords = vault.customRecords ?? [];

  const pinnedItems = useMemo<PinnedEntry[]>(() => {
    const categoryNameById = new Map(customCategories.map((c) => [c.id, c.name]));

    const items: PinnedEntry[] = [
      ...vault.banks
        .filter((b) => b.pinned)
        .map((b) => ({
          id: b.id,
          collection: 'banks' as const,
          route: 'banks' as const,
          categoryLabel: 'Bank Details' as const,
          title: b.bankName || 'Untitled Bank',
          record: b,
          updatedAt: b.updatedAt,
        })),
      ...vault.passwords
        .filter((p) => p.pinned)
        .map((p) => ({
          id: p.id,
          collection: 'passwords' as const,
          route: 'passwords' as const,
          categoryLabel: 'Passwords' as const,
          title: p.website || 'Untitled Login',
          record: p,
          updatedAt: p.updatedAt,
        })),
      ...vault.socialAccounts
        .filter((s) => s.pinned)
        .map((s) => ({
          id: s.id,
          collection: 'socialAccounts' as const,
          route: 'social-accounts' as const,
          categoryLabel: 'Social Accounts' as const,
          title: s.platform || 'Social Account',
          record: s,
          updatedAt: s.updatedAt,
        })),
      ...vault.secretCodes
        .filter((c) => c.pinned)
        .map((c) => ({
          id: c.id,
          collection: 'secretCodes' as const,
          route: 'secret-codes' as const,
          categoryLabel: 'Secret Codes' as const,
          title: c.title || 'Untitled Code',
          record: c,
          updatedAt: c.updatedAt,
        })),
      ...vault.notes
        .filter((n) => n.pinned)
        .map((n) => ({
          id: n.id,
          collection: 'notes' as const,
          route: 'notes' as const,
          categoryLabel: 'Private Notes' as const,
          title: n.title || 'Untitled Note',
          record: n,
          updatedAt: n.updatedAt,
        })),
      ...customRecords
        .filter((cr) => cr.pinned)
        .map((cr) => {
          const catName = categoryNameById.get(cr.categoryId) ?? 'Custom Category';
          return {
            id: cr.id,
            collection: 'customRecords' as const,
            route: `custom:${cr.categoryId}` as VaultRoute,
            categoryLabel: catName,
            title: cr.title || `Untitled ${catName}`,
            record: cr,
            updatedAt: cr.updatedAt,
          };
        }),
    ];

    return items.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }, [vault, customCategories, customRecords]);

  const filtered = useMemo(() => {
    if (filterCollection === 'all') return pinnedItems;
    return pinnedItems.filter((item) => item.collection === filterCollection);
  }, [pinnedItems, filterCollection]);

  const activeViewing = viewingRef
    ? pinnedItems.find(
        (item) => item.collection === viewingRef.collection && item.id === viewingRef.id
      ) ?? null
    : null;

  const handleCopyField = async (
    collection: CollectionKey,
    title: string,
    value: string,
    label: string
  ) => {
    if (!value) {
      onNotify('info', 'Nothing to copy', `${label} is empty.`);
      return;
    }
    const ok = await copyTextToClipboard(value);
    if (ok) {
      onLogCopy(collection, `${title} (${label})`);
      onNotify('success', `${label} copied`, 'Copied to clipboard.');
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy value.');
    }
  };

  const handleCopyAll = async (item: PinnedEntry) => {
    let formatted = '';
    switch (item.collection) {
      case 'banks':
        formatted = formatBankRecordForCopy(item.record);
        break;
      case 'passwords':
        formatted = formatPasswordRecordForCopy(item.record);
        break;
      case 'socialAccounts':
        formatted = formatSocialRecordForCopy(item.record);
        break;
      case 'secretCodes':
        formatted = formatSecretCodeRecordForCopy(item.record);
        break;
      case 'notes':
        formatted = formatNoteRecordForCopy(item.record);
        break;
      case 'customRecords':
        formatted = formatCustomRecordForCopy(item.record, item.categoryLabel);
        break;
    }
    const ok = await copyTextToClipboard(formatted);
    if (ok) {
      onLogCopy(item.collection, `${item.title} (All Details)`);
      onNotify('success', 'All details copied', `${item.title} copied as formatted text.`);
    } else {
      onNotify('error', 'Clipboard unavailable', 'Could not copy details.');
    }
  };

  const buildCardRows = (item: PinnedEntry, revealed: boolean): VaultCardRow[] => {
    switch (item.collection) {
      case 'banks':
        return [
          {
            key: 'holder',
            value: item.record.accountHolder || item.record.accountType,
            copyValue: item.record.accountHolder,
            copyLabel: 'Account Holder',
          },
          {
            key: 'account',
            value: revealed
              ? item.record.accountNumber
              : maskSecret(item.record.accountNumber, 4),
            copyValue: item.record.accountNumber,
            copyLabel: 'Account Number',
            mono: true,
            muted: true,
          },
          {
            key: 'routing',
            value: revealed
              ? item.record.routingNumber
              : maskSecret(item.record.routingNumber, 4),
            copyValue: item.record.routingNumber,
            copyLabel: 'Routing Number',
            mono: true,
            muted: true,
          },
          ...buildCustomCardRows(item.record.customLines, revealed),
        ];
      case 'passwords':
        return [
          {
            key: 'username',
            value: item.record.username || item.record.email || item.record.category,
            copyValue: item.record.username,
            copyLabel: 'Username',
          },
          {
            key: 'email',
            value: item.record.email || item.record.url || '—',
            copyValue: item.record.email,
            copyLabel: 'Email',
            muted: true,
          },
          {
            key: 'password',
            value: revealed ? item.record.password : maskPassword(item.record.password),
            copyValue: item.record.password,
            copyLabel: 'Password',
            mono: true,
          },
          ...buildCustomCardRows(item.record.customLines, revealed),
        ];
      case 'socialAccounts': {
        const contacts = getEffectiveSocialRecoveryContacts(item.record);
        const secondaryContact = contacts[0]?.value || item.record.email || item.record.phone || '—';
        const secondaryLabel =
          contacts[0]?.label ||
          (contacts[0]?.type === 'phone' ? 'Recovery Phone' : item.record.email ? 'Email' : 'Recovery');
        return [
          {
            key: 'username',
            value: item.record.username || '—',
            copyValue: item.record.username,
            copyLabel: 'Username',
          },
          {
            key: 'email',
            value: item.record.email || secondaryContact,
            copyValue: item.record.email || contacts[0]?.value,
            copyLabel: item.record.email ? 'Email' : secondaryLabel,
            muted: true,
          },
          {
            key: 'password',
            value: revealed ? item.record.password : maskPassword(item.record.password),
            copyValue: item.record.password,
            copyLabel: 'Password',
            mono: true,
          },
          ...buildCustomCardRows(item.record.customLines, revealed),
        ];
      }
      case 'secretCodes':
        return [
          {
            key: 'service',
            value: item.record.service || item.record.category,
            copyValue: item.record.service,
            copyLabel: 'Service',
          },
          {
            key: 'category',
            value: item.record.description || item.record.category,
            copyValue: item.record.description,
            copyLabel: 'Description',
            muted: true,
          },
          {
            key: 'value',
            value: revealed ? item.record.value : maskSecret(item.record.value, 4),
            copyValue: item.record.value,
            copyLabel: 'Secret Value',
            mono: true,
          },
          ...buildCustomCardRows(item.record.customLines, revealed),
        ];
      case 'notes':
        return [
          {
            key: 'category',
            value: item.record.category,
            copyValue: item.record.category,
            copyLabel: 'Category',
          },
          {
            key: 'preview',
            value: item.record.description || '—',
            copyValue: item.record.description,
            copyLabel: 'Note Content',
            muted: true,
          },
          {
            key: 'tags',
            value: item.record.tags.length > 0 ? item.record.tags.join(', ') : 'Private Note',
            copyValue: item.record.tags.join(', '),
            copyLabel: 'Tags',
            muted: true,
          },
          ...buildCustomCardRows(item.record.customLines, revealed),
        ];
      case 'customRecords': {
        const customRows = buildCustomCardRows(item.record.customLines, revealed);
        if (customRows.length > 0) return customRows;
        const contactRows: VaultCardRow[] = (item.record.recoveryContacts ?? [])
          .slice(0, 2)
          .map((c) => ({
            key: c.id,
            value: c.value,
            copyValue: c.value,
            copyLabel: c.label || (c.type === 'email' ? 'Recovery Email' : 'Recovery Phone'),
            muted: true,
          }));
        if (contactRows.length > 0) return contactRows;
        return item.record.notes
          ? [{ key: 'notes', value: item.record.notes, muted: true, showCopy: false }]
          : [];
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <CustomSelect
          ariaLabel="Filter pinned by category"
          value={filterCollection}
          onChange={setFilterCollection}
          className="w-full sm:w-52"
          options={[
            { label: 'All Pinned Items', value: 'all' },
            { label: 'Bank Details', value: 'banks' },
            { label: 'Passwords', value: 'passwords' },
            { label: 'Social Accounts', value: 'socialAccounts' },
            { label: 'Secret Codes', value: 'secretCodes' },
            { label: 'Private Notes', value: 'notes' },
            ...(customCategories.length > 0
              ? [{ label: 'Custom Categories', value: 'customRecords' }]
              : []),
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-zinc-200 bg-white px-6 py-14 text-center dark:border-violet-500/20 dark:bg-[#130F23]">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/15 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300">
            <Pin className="h-5 w-5" />
          </div>
          <h3 className="font-display mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
            No pinned details
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="mt-5 inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
          >
            Browse Categories
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {filtered.map((item) => {
            const key = `${item.collection}-${item.id}`;
            const revealed = Boolean(revealedKeys[key]);

            return (
              <VaultRecordCard
                key={key}
                title={item.title}
                pinned
                revealed={revealed}
                showRevealToggle={
                  item.collection !== 'notes' ||
                  (item.record.customLines ?? []).some((l) => l.maskValue)
                }
                onView={() => setViewingRef({ collection: item.collection, id: item.id })}
                onTogglePin={() => onTogglePin(item.collection, item.id, item.title)}
                onToggleReveal={() =>
                  setRevealedKeys((prev) => ({ ...prev, [key]: !prev[key] }))
                }
                onCopyAll={() => void handleCopyAll(item)}
                onDelete={() => setDeletingItem(item)}
                onCopyRow={(val, label) =>
                  void handleCopyField(item.collection, item.title, val, label)
                }
                rows={buildCardRows(item, revealed)}
              />
            );
          })}
        </div>
      )}

      {/* Full View Mode Modal */}
      <RecordModal
        isOpen={Boolean(activeViewing)}
        onClose={() => setViewingRef(null)}
        title={activeViewing?.title ?? 'Pinned Record'}
        subtitle={activeViewing?.categoryLabel}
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
                onClick={() => {
                  onTogglePin(activeViewing.collection, activeViewing.id, activeViewing.title);
                  setViewingRef(null);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-600/15 px-4 text-sm font-medium text-violet-600 dark:text-violet-300"
              >
                <Pin className="h-4 w-4 fill-current" />
                <span>Unpin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = activeViewing;
                  setViewingRef(null);
                  setDeletingItem(target);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-red-200 px-4 text-sm font-medium text-red-600 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <Trash2 className="h-4 w-4" />
                <span>Delete</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetRoute = activeViewing.route;
                  setViewingRef(null);
                  onNavigate(targetRoute);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
              >
                <span>Open</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </>
          )
        }
      >
        {activeViewing && (() => {
          const viewKey = `${activeViewing.collection}-${activeViewing.id}`;
          const viewRevealed = Boolean(revealedKeys[viewKey]);
          const toggleViewReveal = () =>
            setRevealedKeys((prev) => ({ ...prev, [viewKey]: !prev[viewKey] }));
          const copyBtn = (label: string, val: string) =>
            val ? (
              <button
                type="button"
                onClick={() =>
                  void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                }
                className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
              >
                Copy
              </button>
            ) : null;

          if (activeViewing.collection === 'banks') {
            const b = activeViewing.record;
            return (
              <div>
                <DetailRow label="Bank Name" value={b.bankName} actions={copyBtn('Bank Name', b.bankName)} />
                <DetailRow
                  label="Account Holder"
                  value={b.accountHolder}
                  actions={copyBtn('Account Holder', b.accountHolder)}
                />
                <DetailRow label="Account Type" value={b.accountType} />
                <DetailRow
                  label="Account Number"
                  mono
                  value={viewRevealed ? b.accountNumber : maskSecret(b.accountNumber, 4)}
                  actions={
                    b.accountNumber && (
                      <>
                        <button
                          type="button"
                          onClick={toggleViewReveal}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-violet-500/15"
                        >
                          {viewRevealed ? 'Hide' : 'Show'}
                        </button>
                        {copyBtn('Account Number', b.accountNumber)}
                      </>
                    )
                  }
                />
                <DetailRow
                  label="Routing Number"
                  mono
                  value={viewRevealed ? b.routingNumber : maskSecret(b.routingNumber, 4)}
                  actions={copyBtn('Routing Number', b.routingNumber)}
                />
                <DetailRow label="Branch" value={b.branch} />
                <DetailRow label="Card Nickname" value={b.cardNickname} />
                <DetailRow label="Card Type" value={b.cardType} />
                <DetailRow label="Card Expiry" mono value={b.expiry} />
                <RecoveryContactsViewRows
                  contacts={b.recoveryContacts}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <CustomLinesViewRows
                  lines={b.customLines}
                  revealed={viewRevealed}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow label="Created" mono value={formatDateTime(b.createdAt)} />
                <DetailRow label="Last Modified" mono value={formatDateTime(b.updatedAt)} />
                <div className="pt-3">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
                  <p data-selectable="true" className="mt-1.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {b.notes || '—'}
                  </p>
                </div>
              </div>
            );
          }

          if (activeViewing.collection === 'passwords') {
            const p = activeViewing.record;
            const safeUrl = sanitizeExternalUrl(p.url);
            return (
              <div>
                <DetailRow label="Website" value={p.website} actions={copyBtn('Website', p.website)} />
                <DetailRow label="Category" value={p.category} />
                <DetailRow
                  label="URL"
                  value={safeUrl ?? p.url}
                  actions={copyBtn('URL', safeUrl ?? p.url)}
                />
                <DetailRow label="Username" value={p.username} actions={copyBtn('Username', p.username)} />
                <DetailRow label="Email" value={p.email} actions={copyBtn('Email', p.email)} />
                <DetailRow
                  label="Password"
                  mono
                  value={viewRevealed ? p.password : maskPassword(p.password)}
                  actions={
                    p.password && (
                      <>
                        <button
                          type="button"
                          onClick={toggleViewReveal}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-violet-500/15"
                        >
                          {viewRevealed ? 'Hide' : 'Show'}
                        </button>
                        {copyBtn('Password', p.password)}
                      </>
                    )
                  }
                />
                <RecoveryContactsViewRows
                  contacts={p.recoveryContacts}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <CustomLinesViewRows
                  lines={p.customLines}
                  revealed={viewRevealed}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow label="Created" mono value={formatDateTime(p.createdAt)} />
                <DetailRow label="Last Modified" mono value={formatDateTime(p.updatedAt)} />
                <div className="pt-3">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
                  <p data-selectable="true" className="mt-1.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {p.notes || '—'}
                  </p>
                </div>
              </div>
            );
          }

          if (activeViewing.collection === 'socialAccounts') {
            const s = activeViewing.record;
            const safeUrl = sanitizeExternalUrl(s.profileUrl);
            const effectiveContacts = getEffectiveSocialRecoveryContacts(s);
            return (
              <div>
                <DetailRow label="Platform" value={s.platform} />
                <DetailRow label="Username" value={s.username} actions={copyBtn('Username', s.username)} />
                <DetailRow label="Email" value={s.email} actions={copyBtn('Email', s.email)} />
                <DetailRow
                  label="Password"
                  mono
                  value={viewRevealed ? s.password : maskPassword(s.password)}
                  actions={
                    s.password && (
                      <>
                        <button
                          type="button"
                          onClick={toggleViewReveal}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-violet-500/15"
                        >
                          {viewRevealed ? 'Hide' : 'Show'}
                        </button>
                        {copyBtn('Password', s.password)}
                      </>
                    )
                  }
                />
                <RecoveryContactsViewRows
                  contacts={effectiveContacts}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow
                  label="Profile URL"
                  value={safeUrl ?? s.profileUrl}
                  actions={copyBtn('Profile URL', safeUrl ?? s.profileUrl)}
                />
                <CustomLinesViewRows
                  lines={s.customLines}
                  revealed={viewRevealed}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow label="Created" mono value={formatDateTime(s.createdAt)} />
                <DetailRow label="Last Modified" mono value={formatDateTime(s.updatedAt)} />
                <div className="pt-3">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
                  <p data-selectable="true" className="mt-1.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {s.notes || '—'}
                  </p>
                </div>
              </div>
            );
          }

          if (activeViewing.collection === 'secretCodes') {
            const c = activeViewing.record;
            return (
              <div>
                <DetailRow label="Title" value={c.title} />
                <DetailRow label="Category" value={c.category} />
                <DetailRow label="Service" value={c.service} actions={copyBtn('Service', c.service)} />
                <DetailRow
                  label="Secret Value"
                  mono
                  value={viewRevealed ? c.value : maskSecret(c.value, 4)}
                  actions={
                    c.value && (
                      <>
                        <button
                          type="button"
                          onClick={toggleViewReveal}
                          className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-violet-500/15"
                        >
                          {viewRevealed ? 'Hide' : 'Show'}
                        </button>
                        {copyBtn('Secret Value', c.value)}
                      </>
                    )
                  }
                />
                <DetailRow label="Description" value={c.description} />
                <RecoveryContactsViewRows
                  contacts={c.recoveryContacts}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <CustomLinesViewRows
                  lines={c.customLines}
                  revealed={viewRevealed}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow label="Created" mono value={formatDateTime(c.createdAt)} />
                <DetailRow label="Last Modified" mono value={formatDateTime(c.updatedAt)} />
                <div className="pt-3">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
                  <p data-selectable="true" className="mt-1.5 text-sm leading-relaxed text-zinc-800 dark:text-zinc-200">
                    {c.notes || '—'}
                  </p>
                </div>
              </div>
            );
          }

          if (activeViewing.collection === 'customRecords') {
            const cr = activeViewing.record;
            return (
              <div>
                <DetailRow label="Title" value={cr.title} />
                <CustomLinesViewRows
                  lines={cr.customLines}
                  revealed={viewRevealed}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <RecoveryContactsViewRows
                  contacts={cr.recoveryContacts}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow label="Created" mono value={formatDateTime(cr.createdAt)} />
                <DetailRow label="Last Modified" mono value={formatDateTime(cr.updatedAt)} />
                <div className="pt-3">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Notes</span>
                  <p
                    data-selectable="true"
                    className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
                  >
                    {cr.notes || '—'}
                  </p>
                </div>
              </div>
            );
          }

          const n = activeViewing.record;
          return (
            <div className="space-y-4">
              <div>
                <DetailRow label="Category" value={n.category} />
                <DetailRow label="Tags" value={n.tags.join(', ')} />
                <CustomLinesViewRows
                  lines={n.customLines}
                  revealed={viewRevealed}
                  onCopy={(val, label) =>
                    void handleCopyField(activeViewing.collection, activeViewing.title, val, label)
                  }
                />
                <DetailRow label="Created" mono value={formatDateTime(n.createdAt)} />
                <DetailRow label="Last Modified" mono value={formatDateTime(n.updatedAt)} />
              </div>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-violet-500/20 dark:bg-[#0D0A1A]">
                <p
                  data-selectable="true"
                  className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800 dark:text-zinc-200"
                >
                  {n.description || '—'}
                </p>
              </div>
            </div>
          );
        })()}
      </RecordModal>

      <ConfirmDialog
        isOpen={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={() => {
          if (deletingItem) {
            onDeleteRecord(deletingItem.collection, deletingItem.id, deletingItem.title);
            onNotify('info', 'Record deleted', `${deletingItem.title} removed.`);
          }
        }}
        title="Delete record?"
        description={`This will permanently remove "${deletingItem?.title}" from your vault.`}
        confirmLabel="Delete"
      />
    </div>
  );
}
