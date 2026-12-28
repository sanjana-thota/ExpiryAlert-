import { useEffect, useRef, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  CATEGORIES,
  type Category,
  type Product,
  type ProductFormValues,
} from '../types';
import { isValidDateString } from '../utils/dates';

interface ProductModalProps {
  isOpen: boolean;
  editingProduct: Product | null;
  onSave: (values: ProductFormValues, editingId?: string) => boolean;
  onClose: () => void;
}

interface FormErrors {
  name?: string;
  expiryDate?: string;
  quantity?: string;
  notes?: string;
}

const DEFAULT_VALUES: ProductFormValues = {
  name: '',
  category: 'Groceries',
  expiryDate: '',
  quantity: '',
  notes: '',
};

export function ProductModal({
  isOpen,
  editingProduct,
  onSave,
  onClose,
}: ProductModalProps) {
  const [values, setValues] = useState<ProductFormValues>(DEFAULT_VALUES);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submittingRef = useRef(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    submittingRef.current = false;
    setIsSubmitting(false);
    setErrors({});

    if (editingProduct) {
      setValues({
        name: editingProduct.name,
        category: editingProduct.category,
        expiryDate: editingProduct.expiryDate,
        quantity: editingProduct.quantity ?? '',
        notes: editingProduct.notes ?? '',
      });
    } else {
      setValues(DEFAULT_VALUES);
    }

    const frame = window.requestAnimationFrame(() => {
      nameInputRef.current?.focus();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, editingProduct]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const validate = (form: ProductFormValues): FormErrors => {
    const nextErrors: FormErrors = {};
    const trimmedName = form.name.trim();

    if (!trimmedName) {
      nextErrors.name = 'Product name is required.';
    } else if (trimmedName.length > 120) {
      nextErrors.name = 'Product name must be 120 characters or fewer.';
    }

    const trimmedDate = form.expiryDate.trim();
    if (!trimmedDate) {
      nextErrors.expiryDate = 'Expiry date is required.';
    } else if (!isValidDateString(trimmedDate)) {
      nextErrors.expiryDate = 'Enter a valid calendar date.';
    }

    if (form.quantity.trim().length > 80) {
      nextErrors.quantity = 'Quantity must be 80 characters or fewer.';
    }

    if (form.notes.trim().length > 500) {
      nextErrors.notes = 'Notes must be 500 characters or fewer.';
    }

    return nextErrors;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    // Prevent accidental duplicate submissions
    if (submittingRef.current) return;

    const validationErrors = validate(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    const saved = onSave(
      {
        name: values.name.trim(),
        category: values.category,
        expiryDate: values.expiryDate.trim(),
        quantity: values.quantity.trim(),
        notes: values.notes.trim(),
      },
      editingProduct?.id
    );

    if (saved) {
      onClose();
    } else {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id="product-modal-title" className="text-base font-semibold text-slate-900">
            {editingProduct ? 'Edit Product' : 'Add Product'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-5">
          <div>
            <label
              htmlFor="product-name"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Product name <span className="text-red-600">*</span>
            </label>
            <input
              ref={nameInputRef}
              id="product-name"
              type="text"
              value={values.name}
              maxLength={120}
              placeholder="e.g. Whole Milk"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'product-name-error' : undefined}
              onChange={(event) => {
                setValues((prev) => ({ ...prev, name: event.target.value }));
                if (errors.name) {
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }
              }}
              className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                errors.name
                  ? 'border-red-400 focus:outline-red-600'
                  : 'border-slate-300 focus:border-slate-900 focus:outline-slate-900'
              }`}
            />
            {errors.name ? (
              <p id="product-name-error" className="mt-1 text-xs font-medium text-red-600">
                {errors.name}
              </p>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="product-category"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Category <span className="text-red-600">*</span>
              </label>
              <select
                id="product-category"
                value={values.category}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    category: event.target.value as Category,
                  }))
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-slate-900"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="product-expiry-date"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Expiry date <span className="text-red-600">*</span>
              </label>
              <input
                id="product-expiry-date"
                type="date"
                min="1900-01-01"
                max="2199-12-31"
                value={values.expiryDate}
                aria-invalid={Boolean(errors.expiryDate)}
                aria-describedby={errors.expiryDate ? 'product-expiry-error' : undefined}
                onChange={(event) => {
                  setValues((prev) => ({ ...prev, expiryDate: event.target.value }));
                  if (errors.expiryDate) {
                    setErrors((prev) => ({ ...prev, expiryDate: undefined }));
                  }
                }}
                className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:outline-2 focus:outline-offset-0 ${
                  errors.expiryDate
                    ? 'border-red-400 focus:outline-red-600'
                    : 'border-slate-300 focus:border-slate-900 focus:outline-slate-900'
                }`}
              />
              {errors.expiryDate ? (
                <p id="product-expiry-error" className="mt-1 text-xs font-medium text-red-600">
                  {errors.expiryDate}
                </p>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="product-quantity"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Quantity <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="product-quantity"
              type="text"
              value={values.quantity}
              maxLength={80}
              placeholder="e.g. 2 bottles, 1 pack"
              onChange={(event) => {
                setValues((prev) => ({ ...prev, quantity: event.target.value }));
                if (errors.quantity) {
                  setErrors((prev) => ({ ...prev, quantity: undefined }));
                }
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-slate-900"
            />
            {errors.quantity ? (
              <p className="mt-1 text-xs font-medium text-red-600">{errors.quantity}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="product-notes"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="product-notes"
              rows={2}
              value={values.notes}
              maxLength={500}
              placeholder="e.g. Keep refrigerated"
              onChange={(event) => {
                setValues((prev) => ({ ...prev, notes: event.target.value }));
                if (errors.notes) {
                  setErrors((prev) => ({ ...prev, notes: undefined }));
                }
              }}
              className="w-full resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-2 focus:outline-offset-0 focus:outline-slate-900"
            />
            {errors.notes ? (
              <p className="mt-1 text-xs font-medium text-red-600">{errors.notes}</p>
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[40px] rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:bg-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            >
              {isSubmitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
