import React, { useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  CheckCircle2,
  FolderKanban,
  PauseCircle,
  Users,
} from 'lucide-react';
import type { ActivityLog, AdminStats, LibraryItem, UserProfile } from '../../types';
import { api } from '../../services/api';
import { formatDateId, formatDateTimeId } from '../../utils/domain';

function MiniBarChart({
  title,
  subtitle,
  data,
  labelKey,
  color,
}: {
  title: string;
  subtitle: string;
  data: { count: number; [k: string]: string | number }[];
  labelKey: string;
  color: string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => d.count));

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4">
        <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">{title}</h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      </div>
      <div className="flex h-36 items-end justify-between gap-2 pt-2">
        {data.map((point, idx) => {
          const pct = Math.max(8, Math.round((point.count / maxVal) * 100));
          return (
            <div key={idx} className="flex flex-1 flex-col items-center gap-1.5">
              <span className="font-mono-tabular text-[11px] font-semibold text-[#35373B] dark:text-slate-200">
                {point.count}
              </span>
              <div className="flex h-24 w-full items-end justify-center rounded-md bg-slate-50 p-1 dark:bg-slate-800/80">
                <div
                  style={{ height: `${pct}%`, backgroundColor: color }}
                  className="w-full max-w-[26px] rounded-sm transition-all duration-300"
                />
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {String(point[labelKey])}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AdminOverview({
  onNavigate,
}: {
  onNavigate: (tab: 'members' | 'library' | 'activities') => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [recentMembers, setRecentMembers] = useState<UserProfile[]>([]);
  const [recentLibrary, setRecentLibrary] = useState<LibraryItem[]>([]);
  const [recentActivities, setRecentActivities] = useState<ActivityLog[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getAdminOverview()
      .then((res) => {
        if (!active) return;
        setStats(res.stats);
        setRecentMembers(res.recentMembers);
        setRecentLibrary(res.recentLibrary);
        setRecentActivities(res.recentActivities);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="rounded-xl border border-[#ED1F25]/30 bg-[#ED1F25]/5 p-5 text-sm text-[#ED1F25] dark:bg-red-950/40 dark:text-red-300">
        {error || 'Data statistik tidak tersedia.'}
      </div>
    );
  }

  const kpis = [
    { label: 'Total Member', value: stats.totalMembers, icon: Users, accent: 'text-[#5DB9EA]', bg: 'bg-[#EAF6FD] dark:bg-sky-950/60' },
    { label: 'Member Aktif', value: stats.activeMembers, icon: CheckCircle2, accent: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/60' },
    { label: 'Member Nonaktif / Suspend', value: stats.inactiveMembers, icon: PauseCircle, accent: 'text-[#ED1F25] dark:text-red-400', bg: 'bg-red-50 dark:bg-red-950/60' },
    { label: 'Total Library URL', value: stats.totalLibrary, icon: FolderKanban, accent: 'text-[#5DB9EA]', bg: 'bg-[#EAF6FD] dark:bg-sky-950/60' },
    { label: 'Library Terbit', value: stats.publishedLibrary, icon: BookOpen, accent: 'text-[#35373B] dark:text-slate-200', bg: 'bg-slate-100 dark:bg-slate-800' },
    { label: 'Aktivitas Tercatat', value: stats.recentActivitiesCount, icon: Activity, accent: 'text-[#5DB9EA]', bg: 'bg-[#EAF6FD] dark:bg-sky-950/60' },
  ];

  return (
    <div className="space-y-6">
      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-[#5DB9EA]/50 dark:border-slate-800 dark:bg-slate-900"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
                <p className="font-mono-tabular mt-1.5 text-2xl font-bold text-[#35373B] dark:text-white">
                  {item.value}
                </p>
              </div>
              <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.bg} ${item.accent}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* 3 Simple Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MiniBarChart
          title="Pertumbuhan Jumlah Member"
          subtitle="Akumulasi member 6 bulan terakhir"
          data={stats.memberGrowth}
          labelKey="month"
          color="#5DB9EA"
        />
        <MiniBarChart
          title="Aktivitas Login Member"
          subtitle="Sesi masuk 7 hari terakhir"
          data={stats.loginActivity}
          labelKey="day"
          color="#64748B"
        />
        <MiniBarChart
          title="Penambahan URL Library"
          subtitle="Platform ditambahkan per bulan"
          data={stats.libraryGrowth}
          labelKey="month"
          color="#ED1F25"
        />
      </div>

      {/* Recent Members + Recent Library + Activities */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Recent Members Table */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
                Member Terbaru
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Daftar member terakhir yang didaftarkan Admin
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('members')}
              className="text-xs font-semibold text-[#5DB9EA] hover:underline"
            >
              Kelola Member
            </button>
          </div>
          {recentMembers.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada member terdaftar. Tambahkan member pertama melalui menu Manajemen Member.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3">ID Member</th>
                    <th className="px-4 py-3">Nama Lengkap</th>
                    <th className="px-4 py-3">Kategori</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentMembers.map((m) => (
                    <tr key={m.uid} className="hover:bg-[#EAF6FD]/35 dark:hover:bg-slate-800/50">
                      <td className="font-mono-tabular px-5 py-3 text-xs font-semibold text-[#35373B] dark:text-white">
                        {m.memberId}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#35373B] dark:text-slate-100">{m.fullName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">@{m.username}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {m.memberCategory}
                      </td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span
                          className={
                            m.status === 'Active'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : m.status === 'Suspended'
                                ? 'text-[#ED1F25] dark:text-red-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {m.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Activities */}
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <div>
              <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
                Aktivitas Terakhir
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Riwayat aktivitas portal terbaru
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('activities')}
              className="text-xs font-semibold text-[#5DB9EA] hover:underline"
            >
              Lihat Semua
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recentActivities.slice(0, 6).map((act) => (
              <div key={act.id} className="px-5 py-3.5">
                <p className="text-xs font-medium leading-relaxed text-[#35373B] dark:text-slate-200">
                  {act.description}
                </p>
                <p className="font-mono-tabular mt-1 text-[11px] text-slate-400 dark:text-slate-500">
                  {act.userName} · {formatDateTimeId(act.timestamp)}
                </p>
              </div>
            ))}
            {recentActivities.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Belum ada aktivitas tercatat.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Latest Library URLs */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
              Library URL Terbaru
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tautan terbaru yang tersimpan di perpustakaan portal
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="text-xs font-semibold text-[#5DB9EA] hover:underline"
          >
            Kelola Library
          </button>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {recentLibrary.slice(0, 3).map((lib) => (
            <div key={lib.id} className="rounded-lg border border-slate-200 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-[#35373B] dark:text-white">
                  {lib.title}
                </p>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {lib.isPublished ? 'Terbit' : 'Draft'}
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                {lib.shortDescription}
              </p>
              <p className="font-mono-tabular mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                Ditambahkan {formatDateId(lib.createdAt)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
