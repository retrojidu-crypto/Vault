import React, { useEffect, useState } from 'react';
import { CUSTOM_CATEGORY_ICON_OPTIONS } from './CustomCategoryIcon';
import { FieldWrapper, inputBaseClass } from './FormPrimitives';
import { RecordModal } from './RecordModal';
import type { CustomCategory, CustomCategoryIcon } from '../lib/types';
import { cn } from '../lib/utils';

interface CustomCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCategory?: CustomCategory | null;
  onSave: (name: string, icon: CustomCategoryIcon) => void;
}

export function CustomCategoryModal({
  isOpen,
  onClose,
  editingCategory,
  onSave,
}: CustomCategoryModalProps) {
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<CustomCategoryIcon>('folder');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(editingCategory?.name ?? '');
      setIcon(editingCategory?.icon ?? 'folder');
      setError(null);
    }
  }, [isOpen, editingCategory]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Enter a category name.');
      return;
    }
    onSave(trimmed, icon);
    onClose();
  };

  return (
    <RecordModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingCategory ? 'Edit Category' : 'Create Custom Category'}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 items-center rounded-xl border border-zinc-200 bg-white px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-violet-500/20 dark:bg-[#19142B] dark:text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="custom-category-form"
            className="inline-flex h-10 items-center rounded-xl bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-500"
          >
            {editingCategory ? 'Save' : 'Create Category'}
          </button>
        </>
      }
    >
      <form id="custom-category-form" onSubmit={handleSubmit} className="space-y-4">
        <FieldWrapper label="Category Name" htmlFor="customCatName" error={error ?? undefined}>
          <input
            id="customCatName"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Crypto Wallets, ID Cards, Wi-Fi"
            className={inputBaseClass}
          />
        </FieldWrapper>

        <div className="space-y-2">
          <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Category Icon
          </span>
          <div className="grid grid-cols-4 gap-2">
            {CUSTOM_CATEGORY_ICON_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = icon === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIcon(opt.id)}
                  className={cn(
                    'flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-medium transition-colors',
                    selected
                      ? 'border-violet-500 bg-violet-600/15 text-violet-700 dark:border-violet-400 dark:bg-violet-500/25 dark:text-violet-200'
                      : 'border-zinc-200 bg-white text-zinc-600 hover:border-violet-300 dark:border-violet-500/20 dark:bg-[#0E0A1C] dark:text-zinc-400 dark:hover:text-zinc-100'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="truncate text-[11px]">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </form>
    </RecordModal>
  );
}
