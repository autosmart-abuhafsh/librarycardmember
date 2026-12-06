import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import type { ActivityLog } from '../../types';
import { api } from '../../services/api';
import { formatDateTimeId } from '../../utils/domain';

export function AdminActivities() {
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'member'>('all');

  useEffect(() => {
    setLoading(true);
    api
      .getAdminActivities()
      .then((res) => setActivities(res.activities))
      .finally(() => setLoading(false));
  }, []);

  const visible = activities.filter((a) => roleFilter === 'all' || a.role === roleFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-[#5DB9EA]" />
          <h3 className="font-display text-sm font-bold text-[#35373B]">
            Log Aktivitas Member & Sistem
          </h3>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          {(['all', 'admin', 'member'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRoleFilter(r)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                roleFilter === r ? 'bg-white text-[#35373B] shadow-xs' : 'text-slate-600'
              }`}
            >
              {r === 'all' ? 'Semua' : r}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada catatan aktivitas.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3">Waktu</th>
                  <th className="px-4 py-3">Pengguna</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((act) => (
                  <tr key={act.id} className="hover:bg-[#EAF6FD]/35">
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatDateTimeId(act.timestamp)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#35373B]">
                      {act.userName}{' '}
                      <span className="font-normal text-slate-500">({act.role})</span>
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-[11px] font-semibold text-[#5DB9EA]">
                      {act.activityType}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{act.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
