import React from 'react';
import { CreditCard, ShieldCheck } from 'lucide-react';
import type { AppSettings, MemberCardConfig, UserProfile } from '../../types';
import { formatDateId } from '../../utils/domain';
import { MemberCardToolbox, MemberCardVisual } from '../MemberCardPreview';

export function MemberCardPage({
  user,
  card,
  settings,
}: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
}) {
  return (
    <div className="space-y-6">
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-[#5DB9EA]" />
              <h2 className="font-display text-xl font-extrabold tracking-tight text-[#35373B]">
                MY AUTOSMART MEMBER CARD
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Kartu identitas keanggotaan resmi berstandar ukuran CR80 (85,6 × 54 mm) yang siap disimpan atau dicetak.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Terverifikasi Database
          </div>
        </div>
      </div>

      {/* Live Preview & Export */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
        <div className="mx-auto max-w-2xl space-y-6">
          <MemberCardVisual user={user} card={card} settings={settings} />

          <div className="no-print border-t border-slate-100 pt-6">
            <MemberCardToolbox user={user} card={card} settings={settings} />
          </div>
        </div>
      </div>

      {/* Card Identity Summary */}
      <div className="no-print grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs text-slate-500">Nama Terdaftar</p>
          <p className="mt-1 text-sm font-bold text-[#35373B]">{user.fullName}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">ID Member</p>
          <p className="font-mono-tabular mt-1 text-sm font-bold text-[#5DB9EA]">{user.memberId}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Tanggal Bergabung</p>
          <p className="font-mono-tabular mt-1 text-sm font-semibold text-[#35373B]">
            {formatDateId(user.joinDate)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Masa Berlaku</p>
          <p className="font-mono-tabular mt-1 text-sm font-semibold text-[#35373B]">
            {card.expiryDate || user.expiryDate
              ? formatDateId(card.expiryDate || user.expiryDate)
              : 'Seumur Hidup'}
          </p>
        </div>
      </div>
    </div>
  );
}
