import React, { useEffect, useMemo, useState } from 'react';
import { CheckSquare, CreditCard, Save, Search } from 'lucide-react';
import type {
  AppSettings,
  CardTemplateId,
  MemberCardBundle,
  MemberStatus,
} from '../../types';
import { api } from '../../services/api';
import { MemberCardToolbox, MemberCardVisual } from '../MemberCardPreview';
import { useToast } from '../ToastContext';

export function AdminMemberCards({ settings }: { settings: AppSettings }) {
  const { showToast } = useToast();
  const [bundles, setBundles] = useState<MemberCardBundle[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Editable config state for active selected card
  const [templateId, setTemplateId] = useState<CardTemplateId>('classic-sky');
  const [showPhoto, setShowPhoto] = useState(true);
  const [showQR, setShowQR] = useState(true);
  const [cardStatus, setCardStatus] = useState<MemberStatus>('Active');
  const [memberCategory, setMemberCategory] = useState('Reguler');
  const [expiryDate, setExpiryDate] = useState('');
  const [customNote, setCustomNote] = useState('');

  useEffect(() => {
    setLoading(true);
    api
      .getAdminMemberCards()
      .then((res) => {
        setBundles(res.cards);
        if (res.cards.length > 0) {
          setSelectedUserId(res.cards[0].user.uid);
        }
      })
      .catch((err) => {
        showToast('Gagal memuat Member Card', err instanceof Error ? err.message : 'Error', 'error');
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedBundle = useMemo(
    () => bundles.find((b) => b.user.uid === selectedUserId) ?? null,
    [bundles, selectedUserId]
  );

  useEffect(() => {
    if (!selectedBundle) return;
    setTemplateId(selectedBundle.card.templateId);
    setShowPhoto(selectedBundle.card.showPhoto);
    setShowQR(selectedBundle.card.showQR);
    setCardStatus(selectedBundle.card.cardStatus);
    setMemberCategory(selectedBundle.user.memberCategory);
    setExpiryDate(selectedBundle.card.expiryDate || selectedBundle.user.expiryDate);
    setCustomNote(selectedBundle.card.customNote);
  }, [selectedBundle]);

  const filteredBundles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bundles;
    return bundles.filter((b) =>
      `${b.user.fullName} ${b.user.memberId} ${b.user.memberCategory}`.toLowerCase().includes(q)
    );
  }, [bundles, search]);

  const handleSaveCard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBundle) return;
    setSaving(true);
    try {
      const res = await api.updateAdminMemberCard(selectedBundle.user.uid, {
        templateId,
        showPhoto,
        showQR,
        cardStatus,
        memberCategory,
        expiryDate,
        customNote,
      });
      setBundles((prev) =>
        prev.map((b) => (b.user.uid === res.bundle.user.uid ? res.bundle : b))
      );
      showToast('Member Card Diperbarui', `Kartu ${res.bundle.user.memberId} berhasil disimpan.`);
    } catch (err) {
      showToast('Gagal Menyimpan', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleBatch = (uid: string) => {
    setBatchIds((prev) => (prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]));
  };

  const batchItems = useMemo(
    () => bundles.filter((b) => batchIds.includes(b.user.uid)),
    [bundles, batchIds]
  );

  if (loading) {
    return <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900" />;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left list of member cards */}
      <div className="no-print space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
            Daftar Member Card
          </h3>
          <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
            {bundles.length} kartu
          </span>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari member..."
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-[#35373B] focus:border-[#5DB9EA] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
          />
        </div>

        <div className="max-h-[480px] space-y-1.5 overflow-y-auto pr-1">
          {filteredBundles.map((b) => {
            const active = b.user.uid === selectedUserId;
            const inBatch = batchIds.includes(b.user.uid);
            return (
              <div
                key={b.user.uid}
                className={`flex items-center gap-2 rounded-lg border p-2.5 transition-colors ${
                  active
                    ? 'border-[#5DB9EA] bg-[#EAF6FD]/70 dark:bg-sky-950/60'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:bg-slate-800'
                }`}
              >
                <input
                  type="checkbox"
                  checked={inBatch}
                  onChange={() => toggleBatch(b.user.uid)}
                  aria-label={`Pilih ${b.user.fullName} untuk cetak massal A4`}
                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#5DB9EA]"
                />
                <button
                  type="button"
                  onClick={() => setSelectedUserId(b.user.uid)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-bold text-[#35373B] dark:text-white">
                    {b.user.fullName}
                  </p>
                  <p className="font-mono-tabular truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {b.user.memberId} · {b.user.memberCategory} · {b.user.status}
                  </p>
                </button>
              </div>
            );
          })}
        </div>

        {batchIds.length > 0 && (
          <div className="flex items-center justify-between rounded-lg bg-[#EAF6FD] px-3 py-2 text-xs text-[#35373B] dark:bg-sky-950/60 dark:text-slate-100">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <CheckSquare className="h-3.5 w-3.5 text-[#5DB9EA]" />
              {batchIds.length} kartu dipilih untuk PDF A4
            </span>
            <button
              type="button"
              onClick={() => setBatchIds([])}
              className="font-semibold text-[#ED1F25] hover:underline dark:text-red-400"
            >
              Reset
            </button>
          </div>
        )}
      </div>

      {/* Right Preview + Controls */}
      <div className="space-y-6 lg:col-span-8">
        {selectedBundle ? (
          <>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6">
              <div className="no-print mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#5DB9EA]" />
                  <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
                    Preview Member Card CR80 — {selectedBundle.user.fullName}
                  </h3>
                </div>
              </div>

              {/* Live preview reflecting unsaved edits instantly */}
              <div className="mx-auto max-w-xl">
                <MemberCardVisual
                  user={{
                    ...selectedBundle.user,
                    memberCategory,
                    status: cardStatus,
                    expiryDate,
                  }}
                  card={{
                    ...selectedBundle.card,
                    templateId,
                    showPhoto,
                    showQR,
                    cardStatus,
                    expiryDate,
                    customNote,
                  }}
                  settings={settings}
                />
              </div>

              <div className="no-print mt-6">
                <MemberCardToolbox
                  user={{
                    ...selectedBundle.user,
                    memberCategory,
                    status: cardStatus,
                    expiryDate,
                  }}
                  card={{
                    ...selectedBundle.card,
                    templateId,
                    showPhoto,
                    showQR,
                    cardStatus,
                    expiryDate,
                    customNote,
                  }}
                  settings={settings}
                  batchItems={batchItems.length > 0 ? batchItems : undefined}
                />
              </div>
            </div>

            {/* Configuration Form */}
            <form
              onSubmit={handleSaveCard}
              className="no-print space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:p-6"
            >
              <h4 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
                Pengaturan Desain &amp; Identitas Kartu
              </h4>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    Tema Desain Kartu
                  </label>
                  <select
                    value={templateId}
                    onChange={(e) => setTemplateId(e.target.value as CardTemplateId)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="classic-sky">Classic Sky Blue (Resmi)</option>
                    <option value="executive-charcoal">Executive Charcoal</option>
                    <option value="minimal-white">Minimalist White</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    Status Kartu &amp; Akun
                  </label>
                  <select
                    value={cardStatus}
                    onChange={(e) => setCardStatus(e.target.value as MemberStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    Kategori Member
                  </label>
                  <input
                    type="text"
                    value={memberCategory}
                    onChange={(e) => setMemberCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    Masa Berlaku (Kosong = Seumur Hidup)
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    Catatan Kaki Kartu (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Kartu identitas resmi anggota portal digital Autosmart Member Hub"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-6 sm:col-span-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showPhoto}
                      onChange={(e) => setShowPhoto(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Tampilkan Foto / Avatar Member
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#35373B] dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={showQR}
                      onChange={(e) => setShowQR(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Aktifkan QR Code Verifikasi
                  </label>
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#ED1F25] px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  <Save className="h-4 w-4" />
                  {saving ? 'Menyimpan...' : 'Simpan Pengaturan Kartu'}
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            Pilih member dari daftar di sebelah kiri untuk melihat atau mencetak Member Card.
          </div>
        )}
      </div>
    </div>
  );
}
