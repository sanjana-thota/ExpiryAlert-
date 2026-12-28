export const CATEGORIES = [
  'Groceries',
  'Medicines',
  'Cosmetics',
  'Dairy',
  'Other',
] as const;

export type Category = (typeof CATEGORIES)[number];

export type ExpiryStatus = 'expired' | 'expiring_soon' | 'safe';

export type SortOption = 'nearest' | 'farthest' | 'name';

export type ViewTab = 'active' | 'used';

export type StatusFilter = 'all' | ExpiryStatus;

export interface Product {
  id: string;
  name: string;
  category: Category;
  expiryDate: string; // Local calendar date string: YYYY-MM-DD
  quantity?: string;
  notes?: string;
  used: boolean;
  usedAt?: string; // ISO timestamp when marked as used
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
}

export interface ProductWithStatus extends Product {
  daysRemaining: number;
  status: ExpiryStatus;
}

export interface ProductFormValues {
  name: string;
  category: Category;
  expiryDate: string;
  quantity: string;
  notes: string;
}

export interface AppNotification {
  id: string; // Deduplication key: `${productId}:${status}:${expiryDate}`
  productId: string;
  productName: string;
  category: Category;
  expiryDate: string;
  type: 'expired' | 'expiring_soon';
  daysRemaining: number;
  createdAt: string;
  read: boolean;
  dismissed: boolean;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'neutral' | 'success' | 'warning' | 'danger';
}

export interface BackupPayload {
  app: 'ExpiryAlert';
  version: 1;
  exportedAt: string;
  products: Product[];
}
