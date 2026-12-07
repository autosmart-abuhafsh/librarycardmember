import React, { useMemo, useState } from 'react';
import { ArrowUpDown, BookOpen, Search } from 'lucide-react';
import type { CategoryItem, LibraryItem } from '../../types';
import { filterAndSortLibrary, type LibrarySortOption } from '../../utils/domain';
import { LibraryPreviewModal } from '../LibraryPreviewModal';
import { MemberLibraryCard } from './MemberLibraryCard';

export function MemberLibrary({
  library,
  categories,
}: {
  library: LibraryItem[];
  categories: CategoryItem[];
}) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<LibrarySortOption>('order');
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);

  const catMap = useMemo(() => {
    const map = new Map<string, CategoryItem>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const visibleItems = useMemo(
    () =>
      filterAndSortLibrary(library, {
        search,
        categoryId: selectedCategory,
        sortBy,
        onlyPublished: true,
      }),
    [library, search, selectedCategory, sortBy]
  );

  return (
    <div className="space-y-6">
      {/* Header & Search + Sort */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#35373B] dark:text-white">
              Perpustakaan URL &amp; Platform Resmi
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Klik Preview untuk membaca informasi kegunaan sebelum membuka platform tujuan.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari platform atau kegunaan..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <ArrowUpDown className="h-4 w-4 shrink-0 text-slate-400" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
                aria-label="Urutkan Library"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#35373B] focus:border-[#5DB9EA] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="order">Urutan Unggulan</option>
                <option value="newest">Terbaru</option>
                <option value="az">Alfabetis (A-Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Interactive Category Filter Tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              selectedCategory === 'all'
                ? 'bg-[#35373B] text-white dark:bg-[#5DB9EA] dark:text-slate-950'
                : 'bg-slate-100 text-slate-600 hover:bg-[#EAF6FD] hover:text-[#35373B] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
            }`}
          >
            Semua ({library.length})
          </button>
          {categories.map((cat) => {
            const count = library.filter((i) => i.categoryId === cat.id).length;
            if (count === 0) return null;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat.id
                    ? 'bg-[#5DB9EA] text-white dark:text-slate-950'
                    : 'bg-slate-100 text-slate-600 hover:bg-[#EAF6FD] hover:text-[#35373B] dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                }`}
              >
                {cat.categoryName} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal Rectangular Cards Grid */}
      {library.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-600" />
          <p className="mt-3 text-sm font-semibold text-[#35373B] dark:text-white">
            Belum ada Library yang tersedia. Silakan hubungi Admin Autosmart.
          </p>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-[#35373B] dark:text-white">
            Tidak ada platform yang cocok dengan pencarian Anda.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('all');
            }}
            className="mt-3 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-[#5DB9EA] hover:bg-[#EAF6FD] dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Tampilkan Semua Library
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibleItems.map((item) => (
            <MemberLibraryCard
              key={item.id}
              item={item}
              category={catMap.get(item.categoryId)}
              onPreview={setPreviewItem}
            />
          ))}
        </div>
      )}

      <LibraryPreviewModal
        item={previewItem}
        category={previewItem ? catMap.get(previewItem.categoryId) : undefined}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
