import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { ProductWithStatus } from '../types';
import {
  formatDisplayDate,
  formatRemainingText,
  formatUsedDate,
  getStatusLabel,
} from '../utils/dates';

interface ProductCardProps {
  product: ProductWithStatus;
  highlighted?: boolean;
  onEdit: (product: ProductWithStatus) => void;
  onDelete: (product: ProductWithStatus) => void;
  onToggleUsed: (product: ProductWithStatus) => void;
}

const STATUS_STYLE = {
  expired: {
    text: 'text-red-700',
    icon: AlertCircle,
    cardHighlight: 'border-red-300 bg-red-50/30',
  },
  expiring_soon: {
    text: 'text-amber-700',
    icon: Clock,
    cardHighlight: 'border-amber-300 bg-amber-50/30',
  },
  safe: {
    text: 'text-emerald-700',
    icon: CheckCircle2,
    cardHighlight: 'border-emerald-300 bg-emerald-50/30',
  },
} as const;

export function ProductCard({
  product,
  highlighted = false,
  onEdit,
  onDelete,
  onToggleUsed,
}: ProductCardProps) {
  const statusConfig = STATUS_STYLE[product.status];
  const StatusIcon = statusConfig.icon;
  const formattedDate = formatDisplayDate(product.expiryDate);
  const remainingText = formatRemainingText(product.daysRemaining);
  const statusLabel = product.used ? 'Used' : getStatusLabel(product.status);
  const usedDateText = product.used ? formatUsedDate(product.usedAt) : '';

  return (
    <article
      id={`product-${product.id}`}
      className={`flex flex-col gap-3 rounded-xl border bg-white p-4 transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
        highlighted
          ? statusConfig.cardHighlight
          : 'border-slate-200 hover:border-slate-300'
      } ${product.used ? 'opacity-80' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <h3
            className={`min-w-0 break-words text-base font-semibold text-slate-900 ${
              product.used ? 'line-through decoration-slate-400' : ''
            }`}
          >
            {product.name}
          </h3>
          <span className="text-xs text-slate-500">
            {product.category}
            {product.quantity ? (
              <>
                <span aria-hidden="true" className="mx-1.5 text-slate-300">
                  ·
                </span>
                <span className="tabular-nums">{product.quantity}</span>
              </>
            ) : null}
          </span>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
          {product.used ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              {usedDateText ? `Used on ${usedDateText}` : 'Used'}
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${statusConfig.text}`}
            >
              <StatusIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{statusLabel}</span>
            </span>
          )}

          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>

          <span className="text-slate-600 tabular-nums">
            {product.used ? `Exp: ${formattedDate}` : formattedDate}
          </span>

          {!product.used && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className={`font-medium tabular-nums ${statusConfig.text}`}>
                {remainingText}
              </span>
            </>
          )}
        </div>

        {product.notes ? (
          <p className="mt-1.5 line-clamp-2 text-xs text-slate-500">{product.notes}</p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
        {product.used ? (
          <button
            type="button"
            onClick={() => onToggleUsed(product)}
            aria-label={`Restore ${product.name}`}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onToggleUsed(product)}
            aria-label={`Mark ${product.name} as used`}
            title="Mark as used"
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Used</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onEdit(product)}
          aria-label={`Edit ${product.name}`}
          title="Edit"
          className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 shrink-0"
        >
          <Pencil className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onDelete(product)}
          aria-label={`Delete ${product.name}`}
          title="Delete"
          className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 shrink-0"
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
