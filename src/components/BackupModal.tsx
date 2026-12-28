import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { AlertCircle, Download, Upload, X } from 'lucide-react';
import type { Product } from '../types';
import { getTodayDateString } from '../utils/dates';
import { buildBackupJson, parseBackupJson } from '../utils/storage';

interface BackupModalProps {
  isOpen: boolean;
  products: Product[];
  onImport: (imported: Product[], mode: 'merge' | 'replace') => void;
  onClose: () => void;
  onExportComplete: (count: number) => void;
}

interface PendingImport {
  fileName: string;
  products: Product[];
  skippedCount: number;
}

export function BackupModal({
  isOpen,
  products,
  onImport,
  onClose,
  onExportComplete,
}: BackupModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [isReading, setIsReading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setPending(null);
    setIsReading(false);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleExport = () => {
    try {
      const json = buildBackupJson(products);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `expiryalert-backup-${getTodayDateString()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onExportComplete(products.length);
    } catch {
      setError('Could not generate the backup file.');
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input value so selecting the same file again still triggers onChange
    event.target.value = '';
    if (!file) return;

    setError(null);
    setPending(null);
    setIsReading(true);

    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (result.error) {
        setError(result.error);
      } else {
        setPending({
          fileName: file.name,
          products: result.products,
          skippedCount: result.skippedCount,
        });
      }
    } catch {
      setError('Could not read the selected file.');
    } finally {
      setIsReading(false);
    }
  };

  const handleConfirmImport = (mode: 'merge' | 'replace') => {
    if (!pending) return;
    onImport(pending.products, mode);
    setPending(null);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 id="backup-modal-title" className="text-base font-semibold text-slate-900">
            Backup &amp; Restore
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

        <div className="divide-y divide-slate-100 px-5 py-2">
          <div className="py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Export JSON</h3>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {products.length} saved {products.length === 1 ? 'record' : 'records'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExport}
                disabled={products.length === 0}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:text-slate-400 disabled:hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Export
              </button>
            </div>
          </div>

          <div className="py-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Import JSON</h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Load records from a backup file
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
                aria-label="Choose JSON backup file"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isReading}
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:bg-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                {isReading ? 'Reading...' : 'Choose File'}
              </button>
            </div>

            {error ? (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            ) : null}

            {pending ? (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {pending.fileName}
                </p>
                <p className="mt-1 text-xs text-slate-600 tabular-nums">
                  {pending.products.length} valid{' '}
                  {pending.products.length === 1 ? 'product' : 'products'} found
                  {pending.skippedCount > 0
                    ? ` · ${pending.skippedCount} invalid skipped`
                    : ''}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmImport('merge')}
                    className="min-h-[38px] flex-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 whitespace-nowrap"
                  >
                    Merge with current
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport('replace')}
                    className="min-h-[38px] flex-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 whitespace-nowrap"
                  >
                    Replace all
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
