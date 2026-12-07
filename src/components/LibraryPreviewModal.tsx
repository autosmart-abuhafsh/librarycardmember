import React, { useState } from 'react';
import { ExternalLink, Globe, Info, MonitorPlay, X } from 'lucide-react';
import type { CategoryItem, LibraryItem } from '../types';
import { formatDateId, isValidHttpUrl } from '../utils/domain';
import { IconGlyph } from './IconGlyph';

export function LibraryPreviewModal({
  item,
  category,
  onClose,
}: {
  item: LibraryItem | null;
  category?: CategoryItem;
  onClose: () => void;
}) {
  const [showLiveFrame, setShowLiveFrame] = useState(false);

  if (!item) return null;
  const safeUrl = isValidHttpUrl(item.url) ? item.url : '#';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="library-preview-title"
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/55 p-4 backdrop-blur-xs dark:bg-black/75"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#EAF6FD]/40 px-6 py-4 dark:border-slate-800 dark:bg-sky-950/30">
          <div className="flex min-w-0 items-center gap-3.5">
            {item.thumbnailURL ? (
              <img
                src={item.thumbnailURL}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-cover dark:border-slate-700"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#5DB9EA]/30 bg-white text-[#5DB9EA] dark:bg-slate-800">
                <IconGlyph name={item.icon || category?.icon} className="h-6 w-6" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{category?.categoryName ?? 'Umum'}</span>
                {item.badge && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#5DB9EA]">{item.badge}</span>
                  </>
                )}
              </div>
              <h3
                id="library-preview-title"
                className="truncate font-display text-lg font-bold text-[#35373B] dark:text-white"
              >
                {item.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#35373B] dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div>
            <h4 className="text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Fungsi & Kegunaan Platform
            </h4>
            <p className="mt-2 text-sm leading-relaxed text-[#35373B] dark:text-slate-200">
              {item.fullDescription || item.shortDescription}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">URL Tujuan Resmi</p>
            <div className="mt-1.5 flex items-center gap-2">
              <Globe className="h-4 w-4 shrink-0 text-[#5DB9EA]" />
              <span className="font-mono-tabular truncate text-xs font-medium text-[#35373B] dark:text-slate-200">
                {item.url}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Diperbarui: <span className="font-mono-tabular">{formatDateId(item.updatedAt)}</span>
            </p>
          </div>

          {/* Optional live iframe preview */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowLiveFrame((prev) => !prev)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#35373B] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <MonitorPlay className="h-4 w-4 text-[#5DB9EA]" />
                {showLiveFrame ? 'Sembunyikan Pratinjau Situs' : 'Coba Pratinjau Situs di Dalam Portal'}
              </button>
            </div>

            {showLiveFrame && (
              <div className="space-y-2">
                <div className="flex items-start gap-2 rounded-lg border border-[#5DB9EA]/30 bg-[#EAF6FD]/60 p-3 text-xs text-slate-700 dark:bg-sky-950/40 dark:text-slate-200">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#5DB9EA]" />
                  <span>
                    Beberapa platform eksternal membatasi tampilan iframe demi keamanan. Jika layar tampak kosong, klik tombol <strong>Buka Platform</strong> di bawah.
                  </span>
                </div>
                <div className="h-72 w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800">
                  <iframe
                    src={safeUrl}
                    title={`Pratinjau ${item.title}`}
                    sandbox="allow-scripts allow-same-origin allow-forms"
                    className="h-full w-full bg-white"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-white px-6 py-4 dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-[#35373B] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Tutup
          </button>

          {safeUrl !== '#' && (
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-[#ED1F25] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-700"
            >
              Buka Platform
              <ExternalLink className="h-4 w-4" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
