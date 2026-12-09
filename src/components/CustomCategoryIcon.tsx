import React from 'react';
import {
  CreditCard,
  FileText,
  Folder,
  Globe,
  KeyRound,
  LockKeyhole,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import type { CustomCategoryIcon } from '../lib/types';

export const CUSTOM_CATEGORY_ICON_OPTIONS: Array<{
  id: CustomCategoryIcon;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'folder', label: 'Folder', icon: Folder },
  { id: 'key', label: 'Keys', icon: KeyRound },
  { id: 'shield', label: 'Security', icon: ShieldCheck },
  { id: 'credit-card', label: 'Cards', icon: CreditCard },
  { id: 'globe', label: 'Web', icon: Globe },
  { id: 'file-text', label: 'Docs', icon: FileText },
  { id: 'smartphone', label: 'Devices', icon: Smartphone },
  { id: 'lock', label: 'Vault', icon: LockKeyhole },
];

export function renderCustomCategoryIcon(
  iconName: CustomCategoryIcon | undefined,
  className = 'h-6 w-6'
): React.ReactNode {
  const match = CUSTOM_CATEGORY_ICON_OPTIONS.find((item) => item.id === iconName);
  const IconComponent = match?.icon ?? Folder;
  return <IconComponent className={className} />;
}
