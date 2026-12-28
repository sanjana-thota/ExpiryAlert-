import {
  CATEGORIES,
  type AppNotification,
  type BackupPayload,
  type Category,
  type Product,
  type ProductWithStatus,
} from '../types';
import { diffCalendarDays, getExpiryStatus, isValidDateString } from './dates';

const PRODUCTS_STORAGE_KEY = 'expiryalert.products.v1';
const NOTIFICATIONS_STORAGE_KEY = 'expiryalert.notifications.v1';

const CATEGORY_SET = new Set<string>(CATEGORIES);

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeCategory(value: unknown): Category {
  if (typeof value === 'string' && CATEGORY_SET.has(value)) {
    return value as Category;
  }
  return 'Other';
}

function sanitizeOptionalText(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLength);
}

/**
 * Validates and sanitizes an unknown record into a Product, or returns null if invalid.
 */
export function sanitizeProduct(raw: unknown): Product | null {
  if (!isRecord(raw)) return null;

  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  const rawDate = typeof raw.expiryDate === 'string' ? raw.expiryDate.trim() : '';

  if (!rawName || !isValidDateString(rawDate)) {
    return null;
  }

  const nowIso = new Date().toISOString();
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id.trim().slice(0, 100)
      : createId();

  const category = normalizeCategory(raw.category);
  const quantity = sanitizeOptionalText(raw.quantity, 80);
  const notes = sanitizeOptionalText(raw.notes, 500);
  const used = raw.used === true;
  const usedAt =
    used && typeof raw.usedAt === 'string' && !Number.isNaN(new Date(raw.usedAt).getTime())
      ? raw.usedAt
      : used
        ? nowIso
        : undefined;

  const createdAt =
    typeof raw.createdAt === 'string' && !Number.isNaN(new Date(raw.createdAt).getTime())
      ? raw.createdAt
      : nowIso;
  const updatedAt =
    typeof raw.updatedAt === 'string' && !Number.isNaN(new Date(raw.updatedAt).getTime())
      ? raw.updatedAt
      : createdAt;

  return {
    id,
    name: rawName.slice(0, 120),
    category,
    expiryDate: rawDate,
    quantity,
    notes,
    used,
    usedAt,
    createdAt,
    updatedAt,
  };
}

export interface StorageLoadResult<T> {
  data: T;
  error: string | null;
}

export function loadProducts(): StorageLoadResult<Product[]> {
  try {
    const raw = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) {
      return { data: [], error: null };
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { data: [], error: 'Saved product data was unreadable and has been reset.' };
    }

    const seenIds = new Set<string>();
    const valid: Product[] = [];
    for (const item of parsed) {
      const sanitized = sanitizeProduct(item);
      if (!sanitized) continue;
      if (seenIds.has(sanitized.id)) {
        sanitized.id = createId();
      }
      seenIds.add(sanitized.id);
      valid.push(sanitized);
    }

    return { data: valid, error: null };
  } catch {
    return {
      data: [],
      error: 'Unable to read saved products from browser storage.',
    };
  }
}

export function saveProducts(products: Product[]): string | null {
  try {
    window.localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    return null;
  } catch {
    return 'Could not save changes to browser storage. Storage may be full or restricted.';
  }
}

function sanitizeNotification(raw: unknown): AppNotification | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.productId !== 'string' ||
    typeof raw.productName !== 'string' ||
    typeof raw.expiryDate !== 'string' ||
    (raw.type !== 'expired' && raw.type !== 'expiring_soon')
  ) {
    return null;
  }
  if (!isValidDateString(raw.expiryDate)) return null;

  return {
    id: raw.id,
    productId: raw.productId,
    productName: raw.productName,
    category: normalizeCategory(raw.category),
    expiryDate: raw.expiryDate,
    type: raw.type,
    daysRemaining: typeof raw.daysRemaining === 'number' ? raw.daysRemaining : 0,
    createdAt:
      typeof raw.createdAt === 'string' && !Number.isNaN(new Date(raw.createdAt).getTime())
        ? raw.createdAt
        : new Date().toISOString(),
    read: raw.read === true,
    dismissed: raw.dismissed === true,
  };
}

export function loadNotifications(): AppNotification[] {
  try {
    const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const result: AppNotification[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const sanitized = sanitizeNotification(item);
      if (sanitized && !seen.has(sanitized.id)) {
        seen.add(sanitized.id);
        result.push(sanitized);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function saveNotifications(notifications: AppNotification[]): void {
  try {
    window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(notifications));
  } catch {
    // Non-fatal: UI still functions with in-memory notifications
  }
}

/**
 * Computes ProductWithStatus array for a given local calendar date string.
 */
export function enrichProducts(products: Product[], todayKey: string): ProductWithStatus[] {
  return products.map((product) => {
    const daysRemaining = diffCalendarDays(todayKey, product.expiryDate);
    const status = getExpiryStatus(daysRemaining);
    return {
      ...product,
      daysRemaining,
      status,
    };
  });
}

export interface SyncNotificationsResult {
  notifications: AppNotification[];
  newlyCreated: AppNotification[];
  changed: boolean;
}

/**
 * Reconciles notifications against actual saved active products.
 * - Uses deduplication key `${productId}:${status}:${expiryDate}` so reloading or
 *   reopening never creates duplicate notifications or repeats dismissed ones.
 * - Updates live metadata (productName, daysRemaining) for active notifications.
 * - Removes notifications for deleted products, used products, or products whose
 *   current status/expiryDate no longer matches (e.g. edited to a later safe date).
 */
export function syncNotifications(
  existing: AppNotification[],
  activeProducts: ProductWithStatus[]
): SyncNotificationsResult {
  const existingById = new Map<string, AppNotification>();
  for (const notif of existing) {
    existingById.set(notif.id, notif);
  }

  const next: AppNotification[] = [];
  const newlyCreated: AppNotification[] = [];
  const keptIds = new Set<string>();
  const nowIso = new Date().toISOString();
  let changed = false;

  for (const product of activeProducts) {
    if (product.used) continue;
    if (product.status !== 'expired' && product.status !== 'expiring_soon') continue;

    const id = `${product.id}:${product.status}:${product.expiryDate}`;
    keptIds.add(id);

    const prev = existingById.get(id);
    if (prev) {
      const needsUpdate =
        prev.productName !== product.name ||
        prev.category !== product.category ||
        prev.daysRemaining !== product.daysRemaining;

      if (needsUpdate) {
        changed = true;
        next.push({
          ...prev,
          productName: product.name,
          category: product.category,
          daysRemaining: product.daysRemaining,
        });
      } else {
        next.push(prev);
      }
    } else {
      changed = true;
      const created: AppNotification = {
        id,
        productId: product.id,
        productName: product.name,
        category: product.category,
        expiryDate: product.expiryDate,
        type: product.status,
        daysRemaining: product.daysRemaining,
        createdAt: nowIso,
        read: false,
        dismissed: false,
      };
      next.push(created);
      newlyCreated.push(created);
    }
  }

  if (existing.length !== next.length) {
    changed = true;
  } else {
    for (const prev of existing) {
      if (!keptIds.has(prev.id)) {
        changed = true;
        break;
      }
    }
  }

  // Sort expired alerts first, then nearest expiry date
  next.sort((a, b) => {
    if (a.type !== b.type) {
      return a.type === 'expired' ? -1 : 1;
    }
    return a.daysRemaining - b.daysRemaining;
  });

  return { notifications: next, newlyCreated, changed };
}

/**
 * Serializes products into a downloadable JSON backup payload.
 */
export function buildBackupJson(products: Product[]): string {
  const payload: BackupPayload = {
    app: 'ExpiryAlert',
    version: 1,
    exportedAt: new Date().toISOString(),
    products,
  };
  return JSON.stringify(payload, null, 2);
}

export interface BackupParseResult {
  products: Product[];
  skippedCount: number;
  error: string | null;
}

/**
 * Parses and strictly validates an imported JSON backup file.
 * Accepts either the ExpiryAlert wrapper object or a raw array of product objects.
 */
export function parseBackupJson(rawText: string): BackupParseResult {
  if (!rawText || !rawText.trim()) {
    return { products: [], skippedCount: 0, error: 'The selected file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      products: [],
      skippedCount: 0,
      error: 'Invalid JSON file. Please select a valid ExpiryAlert backup.',
    };
  }

  let rawItems: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    rawItems = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.products)) {
    rawItems = parsed.products;
  }

  if (!rawItems) {
    return {
      products: [],
      skippedCount: 0,
      error: 'Backup format not recognized. Expected a list of products.',
    };
  }

  const products: Product[] = [];
  const seenIds = new Set<string>();
  let skippedCount = 0;

  for (const item of rawItems) {
    const sanitized = sanitizeProduct(item);
    if (!sanitized) {
      skippedCount += 1;
      continue;
    }
    if (seenIds.has(sanitized.id)) {
      sanitized.id = createId();
    }
    seenIds.add(sanitized.id);
    products.push(sanitized);
  }

  if (products.length === 0) {
    return {
      products: [],
      skippedCount,
      error:
        skippedCount > 0
          ? `No valid products found (${skippedCount} invalid entries skipped).`
          : 'This backup contains no products.',
    };
  }

  return { products, skippedCount, error: null };
}

/**
 * Merges imported products into existing products without overwriting existing IDs
 * or creating exact duplicates (same normalized name + category + expiry date + used state).
 */
export function mergeProducts(existing: Product[], imported: Product[]): {
  merged: Product[];
  addedCount: number;
  skippedDuplicates: number;
} {
  const existingIds = new Set(existing.map((p) => p.id));
  const signatureSet = new Set(
    existing.map((p) => `${p.name.trim().toLowerCase()}|${p.category}|${p.expiryDate}|${p.used}`)
  );

  const merged = [...existing];
  let addedCount = 0;
  let skippedDuplicates = 0;

  for (const item of imported) {
    const sig = `${item.name.trim().toLowerCase()}|${item.category}|${item.expiryDate}|${item.used}`;
    if (signatureSet.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }

    const nextItem: Product = existingIds.has(item.id)
      ? { ...item, id: createId() }
      : item;

    existingIds.add(nextItem.id);
    signatureSet.add(sig);
    merged.push(nextItem);
    addedCount += 1;
  }

  return { merged, addedCount, skippedDuplicates };
}
