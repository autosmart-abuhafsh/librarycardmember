import React, { useEffect, useState } from 'react';
import {
  Download,
  FileImage,
  FileText,
  Loader2,
  Printer,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { AppSettings, MemberCardConfig, UserProfile } from '../types';
import {
  buildQrVerificationPayload,
  calculateA4CardGrid,
  CR80_MM,
  formatDateId,
  getMemberCardReadiness,
  OFFICIAL_LOGO_PATH,
} from '../utils/domain';
import {
  downloadMemberCardJpg,
  downloadMemberCardPdfSingle,
  downloadMemberCardPng,
  downloadMemberCardsPdfA4,
} from '../services/cardExport';
import { useToast } from './ToastContext';

export function MemberCardVisual({
  user,
  card,
  settings,
  className = '',
}: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
  className?: string;
}) {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user.photoURL]);

  useEffect(() => {
    if (!card.showQR) {
      setQrUrl('');
      return;
    }
    const payload = buildQrVerificationPayload({
      memberId: user.memberId,
      fullName: user.fullName,
      memberCategory: user.memberCategory,
      status: card.cardStatus || user.status,
      expiryDate: card.expiryDate || user.expiryDate,
    });
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: { dark: '#35373B', light: '#FFFFFF' },
    })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [
    card.showQR,
    card.cardStatus,
    card.expiryDate,
    user.memberId,
    user.fullName,
    user.memberCategory,
    user.status,
    user.expiryDate,
  ]);

  const isCharcoal = card.templateId === 'executive-charcoal';
  const isMinimal = card.templateId === 'minimal-white';
  const effectiveStatus = (card.cardStatus || user.status).toUpperCase();
  const statusBg =
    effectiveStatus === 'ACTIVE'
      ? 'bg-emerald-600 text-white'
      : effectiveStatus === 'SUSPENDED'
      ? 'bg-[#ED1F25] text-white'
      : 'bg-slate-500 text-white';

  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      data-testid="member-card-preview"
      className={`relative aspect-[85.6/54] w-full overflow-hidden rounded-2xl border shadow-md select-none ${
        isCharcoal
          ? 'border-slate-700 bg-gradient-to-br from-[#2B2D31] to-[#3D4148] text-white'
          : isMinimal
          ? 'border-slate-200 bg-white text-[#35373B]'
          : 'border-[#5DB9EA]/40 bg-gradient-to-br from-white via-[#F2FAFE] to-[#DFF2FC] text-[#35373B]'
      } ${className}`}
    >
      {/* Globe-inspired geometric SVG ornament */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 260"
        className="pointer-events-none absolute -right-12 top-0 h-full w-3/4 opacity-20"
      >
        <circle cx="290" cy="130" r="85" fill="none" stroke="#5DB9EA" strokeWidth="1.2" />
        <circle cx="290" cy="130" r="118" fill="none" stroke="#5DB9EA" strokeWidth="1.2" />
        <circle cx="290" cy="130" r="150" fill="none" stroke="#5DB9EA" strokeWidth="1.2" />
        <ellipse cx="290" cy="130" rx="68" ry="145" fill="none" stroke="#5DB9EA" strokeWidth="1.2" />
      </svg>

      {/* Top accent strip */}
      <div className="flex h-2 w-full">
        <div className="w-[25%] bg-[#ED1F25]" />
        <div className="w-[8%] bg-[#FFF400]" />
        <div className="flex-1 bg-[#5DB9EA]" />
      </div>

      {/* Card Body */}
      <div className="relative flex h-[calc(100%-0.5rem)] flex-col justify-between">
        {/* Top Row: Official Logo + Brand + Status */}
        <div className="flex items-start justify-between gap-3 px-[4.4%] pt-[2.8%]">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex aspect-square h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#5DB9EA]/30 bg-white p-1 sm:h-14 sm:w-14">
              <img
                src={settings.logoURL || OFFICIAL_LOGO_PATH}
                alt="Logo Resmi Autosmart"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = OFFICIAL_LOGO_PATH;
                }}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-[11px] font-bold tracking-tight sm:text-sm">
                {settings.brandName || 'AUTOSMART EDUCATION SERVICE'}
              </p>
              <p className="font-display text-[10px] font-extrabold tracking-wide text-[#5DB9EA] sm:text-xs">
                MEMBER CARD
              </p>
              <p
                className={`truncate text-[8px] sm:text-[9px] ${
                  isCharcoal ? 'text-white/65' : 'text-slate-500'
                }`}
              >
                {settings.registrationNote}
              </p>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-md px-2 py-1 font-display text-[9px] font-bold tracking-wider sm:px-2.5 sm:text-[10px] ${statusBg}`}
          >
            {effectiveStatus}
          </span>
        </div>

        {/* Hairline Divider */}
        <div
          className={`mx-[4.4%] h-px ${
            isCharcoal ? 'bg-white/15' : 'bg-[#35373B]/10'
          }`}
        />

        {/* Middle Row: Photo + Member Info + QR */}
        <div className="flex flex-1 items-center gap-2.5 px-[4.4%] py-[1.8%] sm:gap-4 sm:py-[2%]">
          {card.showPhoto && (
            <div
              className={`flex aspect-[4/5] h-[68%] shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 border-[#5DB9EA] sm:h-[78%] sm:rounded-xl ${
                isCharcoal ? 'bg-[#222428]' : 'bg-[#EAF6FD]'
              }`}
            >
              {user.photoURL && !imgError ? (
                <img
                  src={user.photoURL}
                  alt={user.fullName}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span
                  className={`font-display text-sm font-bold sm:text-2xl ${
                    isCharcoal ? 'text-[#5DB9EA]' : 'text-[#35373B]'
                  }`}
                >
                  {initials || 'AS'}
                </span>
              )}
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-1 sm:space-y-2">
            <div>
              <p
                className={`text-[7px] font-semibold tracking-wider uppercase sm:text-[9px] ${
                  isCharcoal ? 'text-white/60' : 'text-slate-500'
                }`}
              >
                Nama Lengkap
              </p>
              <p className="truncate font-display text-xs font-bold sm:text-lg">
                {user.fullName}
              </p>
            </div>

            <div>
              <p
                className={`text-[7px] font-semibold tracking-wider uppercase sm:text-[9px] ${
                  isCharcoal ? 'text-white/60' : 'text-slate-500'
                }`}
              >
                ID Member
              </p>
              <p className="font-mono-tabular truncate text-[11px] font-bold text-[#5DB9EA] sm:text-base">
                {user.memberId}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-0.5 sm:gap-2">
              <div className="min-w-0">
                <p
                  className={`whitespace-nowrap text-[6.5px] font-semibold uppercase sm:text-[8px] ${
                    isCharcoal ? 'text-white/60' : 'text-slate-500'
                  }`}
                >
                  Kategori
                </p>
                <p className="truncate text-[8.5px] font-semibold sm:text-xs">
                  {user.memberCategory || 'Reguler'}
                </p>
              </div>
              <div className="min-w-0">
                <p
                  className={`whitespace-nowrap text-[6.5px] font-semibold uppercase sm:text-[8px] ${
                    isCharcoal ? 'text-white/60' : 'text-slate-500'
                  }`}
                >
                  Bergabung
                </p>
                <p className="font-mono-tabular truncate text-[8.5px] font-semibold sm:text-xs">
                  {formatDateId(user.joinDate)}
                </p>
              </div>
              <div className="min-w-0">
                <p
                  className={`whitespace-nowrap text-[6.5px] font-semibold uppercase sm:text-[8px] ${
                    isCharcoal ? 'text-white/60' : 'text-slate-500'
                  }`}
                >
                  Berlaku
                </p>
                <p className="font-mono-tabular truncate text-[8.5px] font-semibold sm:text-xs">
                  {card.expiryDate || user.expiryDate
                    ? formatDateId(card.expiryDate || user.expiryDate)
                    : 'Seumur Hidup'}
                </p>
              </div>
            </div>
          </div>

          {card.showQR && (
            <div className="flex shrink-0 flex-col items-center rounded-lg border border-slate-200/80 bg-white p-1 text-center shadow-xs sm:p-1.5">
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt="QR Verifikasi Member"
                  className="h-11 w-11 sm:h-20 sm:w-20"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center bg-slate-100 text-[9px] text-slate-400 sm:h-20 sm:w-20">
                  QR
                </div>
              )}
              <span className="mt-0.5 font-mono-tabular text-[6px] font-semibold text-slate-500 sm:text-[8px]">
                VERIFIKASI
              </span>
            </div>
          )}
        </div>

        {/* Footer Strip */}
        <div
          className={`flex items-center justify-between gap-2 px-[4.4%] py-[2%] text-[9px] sm:text-[11px] ${
            isCharcoal ? 'bg-[#222428] text-white' : 'bg-[#35373B] text-white'
          }`}
        >
          <span className="truncate font-medium">
            {card.customNote || 'Kartu identitas resmi anggota portal digital Autosmart Member Hub'}
          </span>
          <span className="font-mono-tabular shrink-0 font-bold text-[#FFF400]">
            AUTOSMART HUB
          </span>
        </div>
      </div>
    </div>
  );
}

export function MemberCardToolbox({
  user,
  card,
  settings,
  batchItems,
}: {
  user: UserProfile;
  card: MemberCardConfig;
  settings: AppSettings;
  batchItems?: { user: UserProfile; card: MemberCardConfig }[];
}) {
  const { showToast } = useToast();
  const [busyFormat, setBusyFormat] = useState<string | null>(null);
  const [showPrintPanel, setShowPrintPanel] = useState(false);
  const [marginMm, setMarginMm] = useState(12);
  const [gapMm, setGapMm] = useState(8);
  const [copiesCount, setCopiesCount] = useState(4);

  const readiness = getMemberCardReadiness(user);
  const grid = calculateA4CardGrid(marginMm, gapMm);

  const runExport = async (format: string, fn: () => Promise<void>) => {
    setBusyFormat(format);
    try {
      await fn();
      showToast('Ekspor Berhasil', `Member Card format ${format} siap diunduh.`);
    } catch (err) {
      showToast('Ekspor Gagal', err instanceof Error ? err.message : 'Gagal membuat file.', 'error');
    } finally {
      setBusyFormat(null);
    }
  };

  if (!readiness.ready) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-100">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-semibold">Data Member Card Belum Lengkap</p>
            <p className="mt-1 text-xs leading-relaxed">
              Lengkapi data berikut melalui Admin sebelum mencetak kartu: {readiness.missingFields.join(', ')}.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={busyFormat !== null}
          onClick={() => runExport('PDF CR80', () => downloadMemberCardPdfSingle({ user, card, settings }))}
          className="inline-flex items-center gap-2 rounded-lg bg-[#ED1F25] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
        >
          {busyFormat === 'PDF CR80' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
          Download PDF
        </button>

        <button
          type="button"
          disabled={busyFormat !== null}
          onClick={() => runExport('PNG 300 DPI', () => downloadMemberCardPng({ user, card, settings }))}
          className="inline-flex items-center gap-2 rounded-lg bg-[#5DB9EA] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-60"
        >
          {busyFormat === 'PNG 300 DPI' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Download PNG
        </button>

        <button
          type="button"
          disabled={busyFormat !== null}
          onClick={() => runExport('JPG 300 DPI', () => downloadMemberCardJpg({ user, card, settings }))}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-[#35373B] transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          {busyFormat === 'JPG 300 DPI' ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileImage className="h-4 w-4 text-[#5DB9EA]" />}
          Download JPG
        </button>

        <button
          type="button"
          onClick={() => setShowPrintPanel((prev) => !prev)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-[#EAF6FD]/70 px-4 py-2.5 text-xs font-semibold text-[#35373B] transition-colors hover:bg-[#EAF6FD] dark:border-slate-700 dark:bg-sky-950/60 dark:text-slate-100 dark:hover:bg-sky-900/60"
        >
          <Printer className="h-4 w-4 text-[#35373B] dark:text-[#5DB9EA]" />
          Opsi Cetak &amp; Layout A4
        </button>
      </div>

      <p className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
        Standar Ukuran CR80 ({CR80_MM.width} × {CR80_MM.height} mm) · Resolusi Ekspor 300 DPI (1011 × 638 px)
      </p>

      {showPrintPanel && (
        <div className="rounded-xl border border-slate-200 bg-[#EAF6FD]/40 p-4 dark:border-slate-800 dark:bg-slate-950/60">
          <div className="mb-3 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#5DB9EA]" />
            <h4 className="text-sm font-bold text-[#35373B] dark:text-white">
              Pengaturan Cetak Kartu &amp; Layout A4
            </h4>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Margin Kertas A4 (mm)
              </label>
              <input
                type="number"
                min={5}
                max={25}
                value={marginMm}
                onChange={(e) => setMarginMm(Number(e.target.value) || 10)}
                className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Jarak Potong Antar Kartu (mm)
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={gapMm}
                onChange={(e) => setGapMm(Number(e.target.value) || 6)}
                className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            {(!batchItems || batchItems.length <= 1) && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Jumlah Kartu di Lembar A4
                </label>
                <input
                  type="number"
                  min={1}
                  max={grid.cardsPerPage * 2}
                  value={copiesCount}
                  onChange={(e) => setCopiesCount(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
            )}
          </div>

          <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
            Kapasitas lembar A4 saat ini:{' '}
            <strong className="font-mono-tabular">
              {grid.columns} × {grid.rows} = {grid.cardsPerPage} kartu/halaman
            </strong>{' '}
            dengan garis potong presisi CR80.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#35373B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
            >
              <Printer className="h-4 w-4" />
              Cetak Langsung (1 Kartu)
            </button>

            <button
              type="button"
              disabled={busyFormat !== null}
              onClick={() =>
                runExport('PDF A4 Multi-Kartu', () =>
                  downloadMemberCardsPdfA4({
                    items: batchItems && batchItems.length > 0 ? batchItems : [{ user, card }],
                    settings,
                    marginMm,
                    gapMm,
                    copiesPerSingleCard: copiesCount,
                  })
                )
              }
              className="inline-flex items-center gap-2 rounded-lg border border-[#5DB9EA] bg-white px-4 py-2 text-xs font-semibold text-[#35373B] hover:bg-[#EAF6FD] dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-sky-950"
            >
              {busyFormat === 'PDF A4 Multi-Kartu' ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileText className="h-4 w-4 text-[#5DB9EA]" />
              )}
              {batchItems && batchItems.length > 1
                ? `Unduh PDF A4 (${batchItems.length} Member)`
                : `Unduh PDF Layout A4 (${copiesCount} Salinan)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
