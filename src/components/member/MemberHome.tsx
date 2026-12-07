import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  CreditCard,
  ShieldCheck,
  User,
} from 'lucide-react';
import type {
  ActivityLog,
  AppSettings,
  CategoryItem,
  LibraryItem,
  UserProfile,
} from '../../types';
import { formatDateId, formatDateTimeId } from '../../utils/domain';
import { LibraryPreviewModal } from '../LibraryPreviewModal';
import { MemberLibraryCard } from './MemberLibraryCard';

export function MemberHome({
  user,
  settings,
  library,
  categories,
  activities,
  onNavigate,
}: {
  user: UserProfile;
  settings: AppSettings;
  library: LibraryItem[];
  categories: CategoryItem[];
  activities: ActivityLog[];
  onNavigate: (tab: 'library' | 'card' | 'profile') => void;
}) {
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);

  const catMap = useMemo(() => {
    const map = new Map<string, CategoryItem>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const highlighted = useMemo(() => {
    const featured = library.filter((l) => l.isFeatured);
    return (featured.length > 0 ? featured : library).slice(0, 4);
  }, [library]);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-[#5DB9EA]/30 bg-gradient-to-br from-white via-[#EAF6FD]/70 to-[#EAF6FD] p-6 dark:border-sky-900/60 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/50 sm:p-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-bold tracking-wide text-[#5DB9EA] uppercase">
              Assalamu&apos;alaikum, {user.fullName}
            </p>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-[#35373B] dark:text-white sm:text-3xl">
              Selamat Datang di {settings.appName || 'Autosmart Member Hub'}
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {settings.portalDescription}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('library')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#ED1F25] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-red-700"
            >
              Jelajahi Library
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('card')}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-3 text-xs font-semibold text-[#35373B] transition-colors hover:border-[#5DB9EA] dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:hover:border-[#5DB9EA]"
            >
              <CreditCard className="h-4 w-4 text-[#5DB9EA]" />
              Member Card Saya
            </button>
          </div>
        </div>
      </section>

      {/* 3 Member Summary Stats */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Status Keanggotaan</p>
            <p className="mt-1 font-display text-xl font-bold text-emerald-700 dark:text-emerald-400">
              {user.status}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Kategori: {user.memberCategory}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
            <ShieldCheck className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Library URL Tersedia</p>
            <p className="font-mono-tabular mt-1 text-xl font-bold text-[#35373B] dark:text-white">
              {library.length} Platform
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {categories.length} kategori aktif
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#EAF6FD] text-[#5DB9EA] dark:bg-sky-950/60">
            <BookOpen className="h-5 w-5" />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Identitas Akun</p>
            <p className="font-mono-tabular mt-1 text-lg font-bold text-[#35373B] dark:text-white">
              {user.memberId}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Berlaku s/d {formatDateId(user.expiryDate)}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-[#35373B] dark:bg-slate-800 dark:text-slate-200">
            <User className="h-5 w-5" />
          </div>
        </div>
      </section>

      {/* Featured Library Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-[#35373B] dark:text-white">
              Library Unggulan &amp; Terbaru
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Akses cepat sumber belajar dan platform resmi Autosmart
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-xs font-semibold text-[#5DB9EA] hover:underline"
          >
            Lihat Semua Library
          </button>
        </div>

        {highlighted.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Belum ada Library yang tersedia. Silakan hubungi Admin Autosmart.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {highlighted.map((item) => (
              <MemberLibraryCard
                key={item.id}
                item={item}
                category={catMap.get(item.categoryId)}
                onPreview={setPreviewItem}
              />
            ))}
          </div>
        )}
      </section>

      {/* Member Info & Updates */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#5DB9EA]" />
          <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
            Informasi &amp; Aktivitas Terbaru
          </h3>
        </div>
        {activities.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">Belum ada pembaruan terbaru.</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {activities.slice(0, 5).map((act) => (
              <div key={act.id} className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center">
                <p className="text-xs text-[#35373B] dark:text-slate-200">{act.description}</p>
                <span className="font-mono-tabular shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
                  {formatDateTimeId(act.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <LibraryPreviewModal
        item={previewItem}
        category={previewItem ? catMap.get(previewItem.categoryId) : undefined}
        onClose={() => setPreviewItem(null)}
      />
    </div>
  );
}
