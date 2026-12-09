import React, { useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Mail,
  Phone,
  Plus,
  Trash2,
} from 'lucide-react';
import { CustomSelect } from './CustomSelect';
import { DetailRow, inputBaseClass } from './FormPrimitives';
import type { VaultCardRow } from './VaultRecordCard';
import type { CustomCardLine, RecoveryContact } from '../lib/types';
import { cn, generateId, maskSecret } from '../lib/utils';

interface RecoveryContactsEditorProps {
  contacts: RecoveryContact[];
  onChange: (next: RecoveryContact[]) => void;
  error?: string;
}

export function RecoveryContactsEditor({
  contacts,
  onChange,
  error,
}: RecoveryContactsEditorProps) {
  const addContact = (type: 'email' | 'phone') => {
    onChange([
      ...contacts,
      {
        id: generateId('rc'),
        type,
        label: '',
        value: '',
      },
    ]);
  };

  const updateContact = (id: string, patch: Partial<RecoveryContact>) => {
    onChange(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeContact = (id: string) => {
    onChange(contacts.filter((c) => c.id !== id));
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-3.5 dark:border-violet-500/20 dark:bg-[#0E0A1C]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Recovery Emails &amp; Numbers
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => addContact('email')}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-violet-500/25 dark:bg-[#17122B] dark:text-zinc-200 dark:hover:bg-violet-500/20"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>+ Email</span>
          </button>
          <button
            type="button"
            onClick={() => addContact('phone')}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-violet-500/25 dark:bg-[#17122B] dark:text-zinc-200 dark:hover:bg-violet-500/20"
          >
            <Phone className="h-3.5 w-3.5" />
            <span>+ Number</span>
          </button>
        </div>
      </div>

      {contacts.length > 0 && (
        <div className="space-y-2">
          {contacts.map((contact) => (
            <div
              key={contact.id}
              className="grid grid-cols-1 gap-2 rounded-xl border border-zinc-200/80 bg-white p-2.5 sm:grid-cols-[96px_1fr_1.3fr_auto] sm:items-center dark:border-violet-500/15 dark:bg-[#151028]"
            >
              <button
                type="button"
                onClick={() =>
                  updateContact(contact.id, {
                    type: contact.type === 'email' ? 'phone' : 'email',
                  })
                }
                aria-label="Toggle email or phone"
                className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-violet-500/20 dark:bg-[#1D1736] dark:text-zinc-200"
              >
                {contact.type === 'email' ? (
                  <>
                    <Mail className="h-3.5 w-3.5 text-violet-500" />
                    <span>Email</span>
                  </>
                ) : (
                  <>
                    <Phone className="h-3.5 w-3.5 text-violet-500" />
                    <span>Phone</span>
                  </>
                )}
              </button>

              <input
                type="text"
                value={contact.label ?? ''}
                onChange={(e) => updateContact(contact.id, { label: e.target.value })}
                placeholder="Label (optional)"
                aria-label="Recovery contact label"
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#0D0A19] dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />

              <input
                type={contact.type === 'email' ? 'email' : 'tel'}
                value={contact.value}
                onChange={(e) => updateContact(contact.id, { value: e.target.value })}
                placeholder={
                  contact.type === 'email' ? 'recovery@example.com' : '+1 555 010 1001'
                }
                aria-label={contact.type === 'email' ? 'Recovery email' : 'Recovery phone'}
                className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#0D0A19] dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />

              <button
                type="button"
                onClick={() => removeContact(contact.id)}
                aria-label="Remove recovery contact"
                className="flex h-10 w-full items-center justify-center rounded-lg border border-red-200/70 text-red-500 hover:bg-red-50 sm:w-10 dark:border-red-500/25 dark:text-red-400 dark:hover:bg-red-500/15"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}

interface CustomLinesEditorProps {
  lines: CustomCardLine[];
  onChange: (next: CustomCardLine[]) => void;
}

export function CustomLinesEditor({ lines, onChange }: CustomLinesEditorProps) {
  const addLine = () => {
    onChange([
      ...lines,
      {
        id: generateId('line'),
        label: '',
        value: '',
        showCopy: true,
        maskValue: false,
      },
    ]);
  };

  const updateLine = (id: string, patch: Partial<CustomCardLine>) => {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const removeLine = (id: string) => {
    onChange(lines.filter((line) => line.id !== id));
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-3.5 dark:border-violet-500/20 dark:bg-[#0E0A1C]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
          Card Preview Lines
        </span>
        <button
          type="button"
          onClick={addLine}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 whitespace-nowrap dark:border-violet-500/25 dark:bg-[#17122B] dark:text-zinc-200 dark:hover:bg-violet-500/20"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add New Line</span>
        </button>
      </div>

      {lines.length > 0 && (
        <div className="space-y-2.5">
          {lines.map((line) => (
            <div
              key={line.id}
              className="space-y-2 rounded-xl border border-zinc-200/80 bg-white p-2.5 dark:border-violet-500/15 dark:bg-[#151028]"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={line.label}
                  onChange={(e) => updateLine(line.id, { label: e.target.value })}
                  placeholder="Label (e.g. PIN, Code)"
                  aria-label="Custom line label"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#0D0A19] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
                <input
                  type="text"
                  value={line.value}
                  onChange={(e) => updateLine(line.id, { value: e.target.value })}
                  placeholder="Preview line value"
                  aria-label="Custom line value"
                  className="h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#0D0A19] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={line.showCopy}
                    onClick={() => updateLine(line.id, { showCopy: !line.showCopy })}
                    className="inline-flex min-h-[32px] items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200"
                  >
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded border transition-colors',
                        line.showCopy
                          ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-400 dark:bg-violet-500'
                          : 'border-zinc-300 bg-white dark:border-violet-500/35 dark:bg-[#0D0A19]'
                      )}
                    >
                      {line.showCopy && <Check className="h-3 w-3" />}
                    </span>
                    <span>Show copy on line</span>
                  </button>

                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={Boolean(line.maskValue)}
                    onClick={() => updateLine(line.id, { maskValue: !line.maskValue })}
                    className="inline-flex min-h-[32px] items-center gap-1.5 text-xs text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  >
                    {line.maskValue ? (
                      <EyeOff className="h-3.5 w-3.5 text-violet-500" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    <span>{line.maskValue ? 'Masked' : 'Visible'}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeLine(line.id)}
                  aria-label="Remove custom line"
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface CategorySelectWithCustomProps {
  id: string;
  ariaLabel: string;
  value: string;
  presets: string[];
  onChange: (value: string) => void;
}

export function CategorySelectWithCustom({
  id,
  ariaLabel,
  value,
  presets,
  onChange,
}: CategorySelectWithCustomProps) {
  const [customMode, setCustomMode] = useState(false);

  const uniqueOptions = Array.from(
    new Set([...presets, ...(value && !presets.includes(value) ? [value] : [])])
  );

  if (customMode) {
    return (
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Type custom category"
          className={inputBaseClass}
        />
        <button
          type="button"
          onClick={() => setCustomMode(false)}
          className="inline-flex h-11 shrink-0 items-center rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/25 dark:bg-[#17122B] dark:text-zinc-200"
        >
          List
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <CustomSelect
          id={id}
          ariaLabel={ariaLabel}
          value={value}
          onChange={(val) => {
            if (val === '__custom__') {
              onChange('');
              setCustomMode(true);
            } else {
              onChange(val);
            }
          }}
          options={[
            ...uniqueOptions.map((item) => ({ label: item, value: item })),
            { label: '+ Custom...', value: '__custom__' },
          ]}
        />
      </div>
    </div>
  );
}

export function buildCustomCardRows(
  customLines: CustomCardLine[] | undefined,
  revealed: boolean
): VaultCardRow[] {
  if (!customLines || customLines.length === 0) return [];
  return customLines
    .filter((line) => line.value.trim() || line.label.trim())
    .map((line) => {
      const displayVal =
        line.maskValue && !revealed && line.value
          ? maskSecret(line.value, 3)
          : line.label && line.value
            ? `${line.label}: ${line.value}`
            : line.value || line.label;

      return {
        key: `custom-${line.id}`,
        value: displayVal,
        copyValue: line.value || line.label,
        copyLabel: line.label || 'Custom Field',
        showCopy: line.showCopy !== false,
        mono: Boolean(line.maskValue),
      };
    });
}

export function sanitizeRecoveryContacts(contacts: RecoveryContact[]): RecoveryContact[] {
  return contacts
    .map((c) => ({
      ...c,
      label: c.label?.trim() || undefined,
      value: c.value.trim(),
    }))
    .filter((c) => c.value.length > 0);
}

export function sanitizeCustomLines(lines: CustomCardLine[]): CustomCardLine[] {
  return lines
    .map((line) => ({
      ...line,
      label: line.label.trim(),
      value: line.value.trim(),
    }))
    .filter((line) => line.label.length > 0 || line.value.length > 0);
}

export function RecoveryContactsViewRows({
  contacts,
  onCopy,
}: {
  contacts?: RecoveryContact[];
  onCopy: (value: string, label: string) => void;
}) {
  if (!contacts || contacts.length === 0) return null;
  const nonEmpty = contacts.filter((c) => c.value.trim().length > 0);
  if (nonEmpty.length === 0) return null;

  return (
    <>
      {nonEmpty.map((contact, idx) => {
        const base = contact.type === 'email' ? 'Recovery Email' : 'Recovery Phone';
        const rowLabel = contact.label?.trim()
          ? `${base} (${contact.label.trim()})`
          : nonEmpty.length > 1
            ? `${base} #${idx + 1}`
            : base;

        return (
          <DetailRow
            key={contact.id}
            label={rowLabel}
            mono={contact.type === 'phone'}
            value={contact.value}
            actions={
              <button
                type="button"
                onClick={() => onCopy(contact.value, rowLabel)}
                className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
              >
                Copy
              </button>
            }
          />
        );
      })}
    </>
  );
}

export function CustomLinesViewRows({
  lines,
  revealed,
  onCopy,
}: {
  lines?: CustomCardLine[];
  revealed: boolean;
  onCopy: (value: string, label: string) => void;
}) {
  if (!lines || lines.length === 0) return null;
  const nonEmpty = lines.filter((l) => l.value.trim() || l.label.trim());
  if (nonEmpty.length === 0) return null;

  return (
    <>
      {nonEmpty.map((line, idx) => {
        const label = line.label.trim() || `Custom Line #${idx + 1}`;
        const displayValue =
          line.maskValue && !revealed && line.value
            ? maskSecret(line.value, 3)
            : line.value;

        return (
          <DetailRow
            key={line.id}
            label={label}
            mono={Boolean(line.maskValue)}
            value={displayValue}
            actions={
              line.value &&
              line.showCopy !== false && (
                <button
                  type="button"
                  onClick={() => onCopy(line.value, label)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-violet-500/15"
                >
                  Copy
                </button>
              )
            }
          />
        );
      })}
    </>
  );
}
