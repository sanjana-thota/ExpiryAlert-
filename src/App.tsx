import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Bell,
  Clock,
  CheckCircle2,
  Database,
  Package,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { BackupModal } from './components/BackupModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { NotificationsPanel } from './components/NotificationsPanel';
import { ProductCard } from './components/ProductCard';
import { ProductModal } from './components/ProductModal';
import { SummaryCards } from './components/SummaryCards';
import { ToastStack } from './components/Toast';
import {
  CATEGORIES,
  type AppNotification,
  type Category,
  type Product,
  type ProductFormValues,
  type ProductWithStatus,
  type SortOption,
  type StatusFilter,
  type ToastMessage,
  type ViewTab,
} from './types';
import { getTodayDateString } from './utils/dates';
import {
  createId,
  enrichProducts,
  loadNotifications,
  loadProducts,
  mergeProducts,
  saveNotifications,
  saveProducts,
  syncNotifications,
} from './utils/storage';

type CategoryFilter = 'All' | Category;

const CATEGORY_OPTIONS: readonly CategoryFilter[] = ['All', ...CATEGORIES];

function sortProducts(items: ProductWithStatus[], sortBy: SortOption): ProductWithStatus[] {
  const copy = [...items];
  switch (sortBy) {
    case 'nearest':
      return copy.sort((a, b) => {
        if (a.expiryDate !== b.expiryDate) {
          return a.expiryDate.localeCompare(b.expiryDate);
        }
        return a.name.localeCompare(b.name);
      });
    case 'farthest':
      return copy.sort((a, b) => {
        if (a.expiryDate !== b.expiryDate) {
          return b.expiryDate.localeCompare(a.expiryDate);
        }
        return a.name.localeCompare(b.name);
      });
    case 'name':
      return copy.sort((a, b) => {
        const nameCmp = a.name.localeCompare(b.name);
        if (nameCmp !== 0) return nameCmp;
        return a.expiryDate.localeCompare(b.expiryDate);
      });
  }
}

export default function App() {
  const initialLoad = useMemo(() => loadProducts(), []);
  const [products, setProducts] = useState<Product[]>(initialLoad.data);
  const [storageError, setStorageError] = useState<string | null>(initialLoad.error);
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadNotifications()
  );
  const [todayKey, setTodayKey] = useState<string>(() => getTodayDateString());

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('nearest');
  const [viewTab, setViewTab] = useState<ViewTab>('active');

  // Modals & popovers
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const highlightTimerRef = useRef<number | null>(null);
  const hasMountedRef = useRef(false);
  const productsRef = useRef<Product[]>(products);
  productsRef.current = products;

  const pushToast = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'neutral', durationMs = 3800) => {
      const id = createId();
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);

      const timerId = window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
        toastTimersRef.current.delete(id);
      }, durationMs);

      toastTimersRef.current.set(id, timerId);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Cleanup active timers on unmount
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Persist products to LocalStorage synchronously before updating state
  const commitProducts = useCallback(
    (updater: (prev: Product[]) => Product[]): boolean => {
      const next = updater(productsRef.current);
      const writeError = saveProducts(next);
      productsRef.current = next;
      setProducts(next);
      setStorageError(writeError);
      if (writeError) {
        pushToast(writeError, 'danger', 5000);
        return false;
      }
      return true;
    },
    [pushToast]
  );

  // Automatically detect local calendar date rollover (e.g. past midnight or tab wake-up)
  useEffect(() => {
    const checkDate = () => {
      const current = getTodayDateString();
      setTodayKey((prev) => (prev === current ? prev : current));
    };

    const intervalId = window.setInterval(checkDate, 60_000);
    window.addEventListener('focus', checkDate);
    document.addEventListener('visibilitychange', checkDate);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkDate);
      document.removeEventListener('visibilitychange', checkDate);
    };
  }, []);

  // Cross-tab LocalStorage sync
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key === 'expiryalert.products.v1') {
        const loaded = loadProducts();
        setProducts(loaded.data);
        setStorageError(loaded.error);
      } else if (event.key === 'expiryalert.notifications.v1') {
        setNotifications(loadNotifications());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Enrich all products with live daysRemaining & status based on todayKey
  const enrichedProducts = useMemo(
    () => enrichProducts(products, todayKey),
    [products, todayKey]
  );

  const activeProducts = useMemo(
    () => enrichedProducts.filter((item) => !item.used),
    [enrichedProducts]
  );

  const usedProducts = useMemo(
    () => enrichedProducts.filter((item) => item.used),
    [enrichedProducts]
  );

  // Sync in-app notifications with real saved active products (deduplicated)
  useEffect(() => {
    const result = syncNotifications(notifications, activeProducts);
    if (result.changed) {
      setNotifications(result.notifications);
      saveNotifications(result.notifications);
    }

    // Only show toast alert for newly triggered notifications after initial render
    // or when genuinely new alerts appear (not already stored in LocalStorage).
    if (result.newlyCreated.length > 0) {
      if (result.newlyCreated.length === 1) {
        const alert = result.newlyCreated[0];
        if (alert.type === 'expired') {
          pushToast(`${alert.productName} has expired.`, 'danger', 4500);
        } else {
          pushToast(`${alert.productName} expires soon.`, 'warning', 4500);
        }
      } else if (!hasMountedRef.current) {
        const expiredNew = result.newlyCreated.filter((n) => n.type === 'expired').length;
        const soonNew = result.newlyCreated.length - expiredNew;
        const parts: string[] = [];
        if (expiredNew > 0) parts.push(`${expiredNew} expired`);
        if (soonNew > 0) parts.push(`${soonNew} expiring soon`);
        pushToast(`Alerts: ${parts.join(', ')}.`, expiredNew > 0 ? 'danger' : 'warning', 5000);
      }
    }

    hasMountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProducts]);

  // Dashboard counts (always reflect active saved products)
  const counts = useMemo(() => {
    let expired = 0;
    let expiringSoon = 0;
    for (const item of activeProducts) {
      if (item.status === 'expired') expired += 1;
      else if (item.status === 'expiring_soon') expiringSoon += 1;
    }
    return {
      total: activeProducts.length,
      expiringSoon,
      expired,
    };
  }, [activeProducts]);

  const unreadNotificationCount = useMemo(
    () => notifications.filter((item) => !item.dismissed && !item.read).length,
    [notifications]
  );

  // Filtered & sorted list for current tab
  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const base = viewTab === 'active' ? activeProducts : usedProducts;

    const matched = base.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) {
        return false;
      }
      if (viewTab === 'active' && statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (query && !item.name.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });

    if (viewTab === 'used') {
      // Most recently used first, falling back to sort option
      if (sortBy === 'name') {
        return sortProducts(matched, 'name');
      }
      return [...matched].sort((a, b) => {
        const aTime = a.usedAt ?? a.updatedAt;
        const bTime = b.usedAt ?? b.updatedAt;
        return bTime.localeCompare(aTime);
      });
    }

    return sortProducts(matched, sortBy);
  }, [activeProducts, usedProducts, viewTab, categoryFilter, statusFilter, searchQuery, sortBy]);

  // Grouped active sections: Expired, Expiring Soon, Safe
  const groupedActive = useMemo(() => {
    const expired: ProductWithStatus[] = [];
    const expiringSoon: ProductWithStatus[] = [];
    const safe: ProductWithStatus[] = [];

    for (const item of filteredProducts) {
      if (item.status === 'expired') expired.push(item);
      else if (item.status === 'expiring_soon') expiringSoon.push(item);
      else safe.push(item);
    }

    return { expired, expiringSoon, safe };
  }, [filteredProducts]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    categoryFilter !== 'All' ||
    (viewTab === 'active' && statusFilter !== 'all');

  const clearFilters = () => {
    setSearchQuery('');
    setCategoryFilter('All');
    setStatusFilter('all');
  };

  // Handlers
  const handleOpenAddModal = () => {
    setEditingProduct(null);
    setIsProductModalOpen(true);
  };

  const handleOpenEditModal = (product: ProductWithStatus) => {
    setEditingProduct(product);
    setIsProductModalOpen(true);
  };

  const handleSaveProduct = (values: ProductFormValues, editingId?: string): boolean => {
    const nowIso = new Date().toISOString();

    if (editingId) {
      const ok = commitProducts((prev) =>
        prev.map((item) =>
          item.id === editingId
            ? {
                ...item,
                name: values.name,
                category: values.category,
                expiryDate: values.expiryDate,
                quantity: values.quantity || undefined,
                notes: values.notes || undefined,
                updatedAt: nowIso,
              }
            : item
        )
      );
      if (ok) {
        pushToast(`Updated ${values.name}.`, 'success');
      }
      return ok;
    }

    const newProduct: Product = {
      id: createId(),
      name: values.name,
      category: values.category,
      expiryDate: values.expiryDate,
      quantity: values.quantity || undefined,
      notes: values.notes || undefined,
      used: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const ok = commitProducts((prev) => [...prev, newProduct]);
    if (ok) {
      setViewTab('active');
      if (statusFilter !== 'all') setStatusFilter('all');
      if (categoryFilter !== 'All' && categoryFilter !== newProduct.category) {
        setCategoryFilter('All');
      }
      pushToast(`Added ${newProduct.name}.`, 'success');
    }
    return ok;
  };

  const handleConfirmDelete = (product: Product) => {
    const ok = commitProducts((prev) => prev.filter((item) => item.id !== product.id));
    setDeleteTarget(null);
    if (ok) {
      pushToast(`Deleted ${product.name}.`, 'neutral');
    }
  };

  const handleToggleUsed = (product: ProductWithStatus) => {
    const nowIso = new Date().toISOString();
    const markingUsed = !product.used;

    const ok = commitProducts((prev) =>
      prev.map((item) =>
        item.id === product.id
          ? {
              ...item,
              used: markingUsed,
              usedAt: markingUsed ? nowIso : undefined,
              updatedAt: nowIso,
            }
          : item
      )
    );

    if (ok) {
      pushToast(
        markingUsed ? `Marked ${product.name} as used.` : `Restored ${product.name}.`,
        'success'
      );
    }
  };

  // Notification handlers
  const updateNotifications = (updater: (prev: AppNotification[]) => AppNotification[]) => {
    setNotifications((prev) => {
      const next = updater(prev);
      saveNotifications(next);
      return next;
    });
  };

  const handleMarkNotificationRead = (id: string) => {
    updateNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, read: true } : item))
    );
  };

  const handleMarkAllNotificationsRead = () => {
    updateNotifications((prev) =>
      prev.map((item) => (item.dismissed ? item : { ...item, read: true }))
    );
  };

  const handleDismissNotification = (id: string) => {
    updateNotifications((prev) =>
      prev.map((item) => (item.id === id ? { ...item, dismissed: true, read: true } : item))
    );
  };

  const handleSelectProductFromNotification = (productId: string) => {
    setViewTab('active');
    setSearchQuery('');
    setCategoryFilter('All');
    setStatusFilter('all');

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const element = document.getElementById(`product-${productId}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          setHighlightedId(productId);
          if (highlightTimerRef.current !== null) {
            window.clearTimeout(highlightTimerRef.current);
          }
          highlightTimerRef.current = window.setTimeout(() => {
            setHighlightedId(null);
          }, 2200);
        }
      }, 60);
    });
  };

  // Backup import handler
  const handleImportProducts = (imported: Product[], mode: 'merge' | 'replace') => {
    if (mode === 'replace') {
      const ok = commitProducts(() => imported);
      if (ok) {
        clearFilters();
        setViewTab('active');
        pushToast(
          `Restored ${imported.length} ${imported.length === 1 ? 'product' : 'products'}.`,
          'success'
        );
      }
      return;
    }

    let addedCount = 0;
    let skippedDuplicates = 0;
    const ok = commitProducts((prev) => {
      const res = mergeProducts(prev, imported);
      addedCount = res.addedCount;
      skippedDuplicates = res.skippedDuplicates;
      return res.merged;
    });

    if (ok) {
      if (addedCount === 0 && skippedDuplicates > 0) {
        pushToast('All imported products already exist.', 'neutral');
      } else {
        const dupSuffix =
          skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicate skipped)` : '';
        pushToast(
          `Imported ${addedCount} ${addedCount === 1 ? 'product' : 'products'}${dupSuffix}.`,
          'success'
        );
      }
    }
  };

  const handleExportComplete = (count: number) => {
    pushToast(`Exported ${count} ${count === 1 ? 'product' : 'products'}.`, 'success');
  };

  const handleSelectSummaryFilter = (nextFilter: StatusFilter) => {
    setViewTab('active');
    setStatusFilter(nextFilter);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setViewTab('active');
              clearFilters();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded"
          >
            ExpiryAlert
          </button>

          <div className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsBackupOpen(true)}
              aria-label="Backup and restore"
              title="Backup"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 sm:px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
            >
              <Database className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            <button
              type="button"
              data-notifications-trigger="true"
              onClick={() => setIsNotificationsOpen((prev) => !prev)}
              aria-label={
                unreadNotificationCount > 0
                  ? `Notifications, ${unreadNotificationCount} unread`
                  : 'Notifications'
              }
              aria-expanded={isNotificationsOpen}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 shrink-0"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotificationCount > 0 ? (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-semibold leading-none text-white tabular-nums"
                >
                  {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                </span>
              ) : null}
            </button>

            <NotificationsPanel
              isOpen={isNotificationsOpen}
              notifications={notifications}
              onClose={() => setIsNotificationsOpen(false)}
              onMarkRead={handleMarkNotificationRead}
              onMarkAllRead={handleMarkAllNotificationsRead}
              onDismiss={handleDismissNotification}
              onSelectProduct={handleSelectProductFromNotification}
            />

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 sm:px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Add Product</span>
              <span className="sm:hidden">Add</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Storage warning banner if LocalStorage fails */}
        {storageError ? (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{storageError}</span>
            </div>
            <button
              type="button"
              onClick={() => setStorageError(null)}
              aria-label="Dismiss error"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 hover:bg-red-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {/* Dashboard Summary: Strictly 3 cards */}
        <SummaryCards
          totalCount={counts.total}
          expiringSoonCount={counts.expiringSoon}
          expiredCount={counts.expired}
          activeFilter={viewTab === 'active' ? statusFilter : 'all'}
          onSelectFilter={handleSelectSummaryFilter}
        />

        {/* Search, Category Filter & Sort Toolbar */}
        <section aria-label="Filters" className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search products"
                aria-label="Search products by name"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-10 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-slate-900"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center gap-2">
              {/* Mobile category dropdown */}
              <div className="flex-1 sm:hidden">
                <label htmlFor="category-select-mobile" className="sr-only">
                  Category
                </label>
                <select
                  id="category-select-mobile"
                  value={categoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value as CategoryFilter)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 focus:border-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-slate-900"
                >
                  {CATEGORY_OPTIONS.map((category) => (
                    <option key={category} value={category}>
                      {category === 'All' ? 'All categories' : category}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative flex-1 sm:flex-none">
                <ArrowUpDown
                  className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <label htmlFor="sort-select" className="sr-only">
                  Sort products
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value as SortOption)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-8 pl-9 text-sm font-medium text-slate-700 focus:border-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-slate-900 sm:w-auto"
                >
                  <option value="nearest">Nearest expiry</option>
                  <option value="farthest">Farthest expiry</option>
                  <option value="name">Name A–Z</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Desktop category segmented controls */}
            <div
              role="group"
              aria-label="Filter by category"
              className="hidden items-center gap-1 rounded-lg bg-slate-200/70 p-1 sm:flex"
            >
              {CATEGORY_OPTIONS.map((category) => {
                const isSelected = categoryFilter === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => setCategoryFilter(category)}
                    aria-pressed={isSelected}
                    className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
                      isSelected
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {category}
                  </button>
                );
              })}
            </div>

            {/* Active / Used toggle */}
            {usedProducts.length > 0 || viewTab === 'used' ? (
              <div
                role="tablist"
                aria-label="Product list view"
                className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewTab === 'active'}
                  onClick={() => setViewTab('active')}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 tabular-nums ${
                    viewTab === 'active'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Active ({activeProducts.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewTab === 'used'}
                  onClick={() => setViewTab('used')}
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 tabular-nums ${
                    viewTab === 'used'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Used ({usedProducts.length})
                </button>
              </div>
            ) : null}

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-200/60 hover:text-slate-900 whitespace-nowrap"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear filters
              </button>
            ) : null}
          </div>
        </section>

        {/* Product List */}
        {products.length === 0 ? (
          <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <Package className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-slate-900">No products yet</h2>
            <p className="mt-1 text-sm text-slate-500">
              Add an item to track its expiry date.
            </p>
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="mt-5 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Product
            </button>
          </section>
        ) : filteredProducts.length === 0 ? (
          <section className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
            <Search className="mb-2.5 h-5 w-5 text-slate-300" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              {viewTab === 'used' ? 'No used products' : 'No matching products'}
            </h2>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                Clear filters
              </button>
            ) : null}
          </section>
        ) : viewTab === 'used' ? (
          <section aria-label="Used products" className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <span>Used Products</span>
              <span className="font-normal text-slate-400 tabular-nums">
                {filteredProducts.length}
              </span>
            </h2>
            <div className="space-y-2.5">
              {filteredProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onEdit={handleOpenEditModal}
                  onDelete={setDeleteTarget}
                  onToggleUsed={handleToggleUsed}
                />
              ))}
            </div>
          </section>
        ) : (
          <div className="space-y-7">
            {groupedActive.expired.length > 0 ? (
              <section aria-label="Expired products" className="space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Expired</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-medium text-slate-500 tabular-nums">
                    {groupedActive.expired.length}
                  </span>
                </h2>
                <div className="space-y-2.5">
                  {groupedActive.expired.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      highlighted={highlightedId === product.id}
                      onEdit={handleOpenEditModal}
                      onDelete={setDeleteTarget}
                      onToggleUsed={handleToggleUsed}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {groupedActive.expiringSoon.length > 0 ? (
              <section aria-label="Expiring soon products" className="space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-700">
                  <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Expiring Soon</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-medium text-slate-500 tabular-nums">
                    {groupedActive.expiringSoon.length}
                  </span>
                </h2>
                <div className="space-y-2.5">
                  {groupedActive.expiringSoon.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      highlighted={highlightedId === product.id}
                      onEdit={handleOpenEditModal}
                      onDelete={setDeleteTarget}
                      onToggleUsed={handleToggleUsed}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {groupedActive.safe.length > 0 ? (
              <section aria-label="Safe products" className="space-y-3">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Safe</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-medium text-slate-500 tabular-nums">
                    {groupedActive.safe.length}
                  </span>
                </h2>
                <div className="space-y-2.5">
                  {groupedActive.safe.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      highlighted={highlightedId === product.id}
                      onEdit={handleOpenEditModal}
                      onDelete={setDeleteTarget}
                      onToggleUsed={handleToggleUsed}
                    />
                  ))}
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>

      {/* Add / Edit Modal */}
      <ProductModal
        isOpen={isProductModalOpen}
        editingProduct={editingProduct}
        onSave={handleSaveProduct}
        onClose={() => {
          setIsProductModalOpen(false);
          setEditingProduct(null);
        }}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        product={deleteTarget}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* JSON Backup Export / Import Modal */}
      <BackupModal
        isOpen={isBackupOpen}
        products={products}
        onImport={handleImportProducts}
        onClose={() => setIsBackupOpen(false)}
        onExportComplete={handleExportComplete}
      />

      {/* Toast Feedback */}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
