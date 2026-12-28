import { AlertCircle, Clock, Package } from 'lucide-react';
import type { StatusFilter } from '../types';

interface SummaryCardsProps {
  totalCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  activeFilter: StatusFilter;
  onSelectFilter: (filter: StatusFilter) => void;
}

export function SummaryCards({
  totalCount,
  expiringSoonCount,
  expiredCount,
  activeFilter,
  onSelectFilter,
}: SummaryCardsProps) {
  const cards: Array<{
    key: StatusFilter;
    label: string;
    count: number;
    icon: typeof Package;
    accentText: string;
    iconBg: string;
    activeRing: string;
  }> = [
    {
      key: 'all',
      label: 'Total Products',
      count: totalCount,
      icon: Package,
      accentText: 'text-slate-900',
      iconBg: 'bg-slate-100 text-slate-700',
      activeRing: 'border-slate-900 ring-1 ring-slate-900',
    },
    {
      key: 'expiring_soon',
      label: 'Expiring Soon',
      count: expiringSoonCount,
      icon: Clock,
      accentText: expiringSoonCount > 0 ? 'text-amber-700' : 'text-slate-900',
      iconBg: expiringSoonCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-500',
      activeRing: 'border-amber-600 ring-1 ring-amber-600',
    },
    {
      key: 'expired',
      label: 'Expired',
      count: expiredCount,
      icon: AlertCircle,
      accentText: expiredCount > 0 ? 'text-red-700' : 'text-slate-900',
      iconBg: expiredCount > 0 ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-500',
      activeRing: 'border-red-600 ring-1 ring-red-600',
    },
  ];

  return (
    <section
      aria-label="Summary"
      className="grid grid-cols-3 gap-3 sm:gap-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive = activeFilter === card.key && card.key !== 'all';
        const isAllSelected = card.key === 'all' && activeFilter === 'all';

        return (
          <button
            key={card.key}
            type="button"
            onClick={() =>
              onSelectFilter(activeFilter === card.key && card.key !== 'all' ? 'all' : card.key)
            }
            aria-pressed={isActive || isAllSelected}
            className={`group flex flex-col justify-between rounded-xl border bg-white p-3.5 text-left transition-colors sm:flex-row sm:items-center sm:p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 ${
              isActive
                ? card.activeRing
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-slate-500 sm:text-sm">
                {card.label}
              </p>
              <p
                className={`mt-1 text-2xl font-bold tracking-tight tabular-nums sm:text-3xl ${card.accentText}`}
              >
                {card.count}
              </p>
            </div>
            <div
              className={`mt-2 hidden h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:mt-0 sm:flex ${card.iconBg}`}
              aria-hidden="true"
            >
              <Icon className="h-5 w-5" />
            </div>
          </button>
        );
      })}
    </section>
  );
}
