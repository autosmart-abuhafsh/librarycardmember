import React from 'react';
import { ExternalLink, Eye, Star } from 'lucide-react';
import type { CategoryItem, LibraryItem } from '../../types';
import { isValidHttpUrl } from '../../utils/domain';
import { IconGlyph } from '../IconGlyph';

export function MemberLibraryCard({
  item,
  category,
  onPreview,
}: {
  item: LibraryItem;
  category?: CategoryItem;
  onPreview: (item: LibraryItem) => void;
}) {
  const safeUrl = isValidHttpUrl(item.url) ? item.url : '#';

  return (
    <article
      data-testid="library-horizontal-card"
      className="group flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#5DB9EA] hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-[#5DB9EA] sm:flex-row sm:items-center sm:p-5"
    >
      {/* Left Icon / Thumbnail + Middle Content */}
      <div className="flex min-w-0 flex-1 items-start gap-4">
        {item.thumbnailURL ? (
          <img
            src={item.thumbnailURL}
            alt={item.title}
            referrerPolicy="no-referrer"
            className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 bg-[#EAF6FD]/40 object-cover dark:border-slate-700"
          />
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#5DB9EA]/25 bg-[#EAF6FD] text-[#5DB9EA] transition-colors group-hover:bg-[#5DB9EA] group-hover:text-white dark:bg-sky-950/60">
            <IconGlyph name={item.icon || category?.icon} className="h-7 w-7" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-[#5DB9EA]">
              {category?.categoryName ?? 'Umum'}
            </span>
            {item.badge && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-[#35373B] dark:text-slate-200">{item.badge}</span>
              </>
            )}
            {item.isFeatured && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                  Unggulan
                </span>
              </>
            )}
          </div>

          <h3 className="mt-1 truncate font-display text-base font-bold text-[#35373B] dark:text-white">
            {item.title}
          </h3>

          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300 sm:text-sm">
            {item.shortDescription}
          </p>
        </div>
      </div>

      {/* Right / Bottom Action Buttons */}
      <div className="flex shrink-0 items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 sm:flex-col sm:items-stretch sm:border-t-0 sm:pt-0">
        <button
          type="button"
          onClick={() => onPreview(item)}
          className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#35373B] transition-colors hover:border-[#5DB9EA] hover:bg-[#EAF6FD]/60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Eye className="h-3.5 w-3.5 text-[#5DB9EA]" />
          Preview
        </button>

        {safeUrl !== '#' && (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#ED1F25] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
          >
            Buka Link
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </article>
  );
}
