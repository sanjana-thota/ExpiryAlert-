import { useEffect, useRef } from 'react';
import { AlertCircle, Bell, CheckCheck, Clock, X } from 'lucide-react';
import type { AppNotification } from '../types';
import { formatDisplayDate, formatRemainingText } from '../utils/dates';

interface NotificationsPanelProps {
  isOpen: boolean;
  notifications: AppNotification[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDismiss: (id: string) => void;
  onSelectProduct: (productId: string) => void;
}

export function NotificationsPanel({
  isOpen,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onSelectProduct,
}: NotificationsPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (
        panelRef.current &&
        !panelRef.current.contains(target) &&
        !target.closest('[data-notifications-trigger="true"]')
      ) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const visible = notifications.filter((item) => !item.dismissed);
  const unreadCount = visible.filter((item) => !item.read).length;

  return (
    <div
      ref={panelRef}
      role="region"
      aria-label="Notifications"
      className="fixed inset-x-3 top-16 z-40 rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96"
    >
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Notifications</h2>
          {unreadCount > 0 ? (
            <span className="text-xs font-medium text-slate-500 tabular-nums">
              {unreadCount} unread
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
          <Bell className="mb-2 h-5 w-5 text-slate-300" aria-hidden="true" />
          <p className="text-sm font-medium text-slate-700">No active alerts</p>
          <p className="mt-0.5 text-xs text-slate-500">
            Items expiring within 7 days appear here.
          </p>
        </div>
      ) : (
        <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
          {visible.map((notif) => {
            const isExpired = notif.type === 'expired';
            const Icon = isExpired ? AlertCircle : Clock;
            return (
              <li
                key={notif.id}
                className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                  notif.read ? 'bg-white' : 'bg-slate-50/80'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isExpired
                      ? 'bg-red-50 text-red-600'
                      : 'bg-amber-50 text-amber-600'
                  }`}
                  aria-hidden="true"
                >
                  <Icon className="h-4 w-4" />
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (!notif.read) onMarkRead(notif.id);
                    onSelectProduct(notif.productId);
                    onClose();
                  }}
                  className="min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded"
                >
                  <p
                    className={`truncate text-sm text-slate-900 ${
                      notif.read ? 'font-medium' : 'font-semibold'
                    }`}
                  >
                    {notif.productName}
                  </p>
                  <p
                    className={`mt-0.5 text-xs font-medium tabular-nums ${
                      isExpired ? 'text-red-700' : 'text-amber-700'
                    }`}
                  >
                    {formatRemainingText(notif.daysRemaining)}
                    <span aria-hidden="true" className="mx-1.5 text-slate-300">
                      ·
                    </span>
                    <span className="font-normal text-slate-500">
                      {formatDisplayDate(notif.expiryDate)}
                    </span>
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onDismiss(notif.id)}
                  aria-label={`Dismiss alert for ${notif.productName}`}
                  title="Dismiss"
                  className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
