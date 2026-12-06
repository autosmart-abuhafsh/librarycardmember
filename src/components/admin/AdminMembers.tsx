import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type { AppSettings, MemberStatus, UserProfile } from '../../types';
import { api } from '../../services/api';
import {
  addMonthsToIsoDate,
  filterMembers,
  formatDateId,
  generateNextMemberId,
  generateSecureInitialPassword,
  normalizeMemberId,
  normalizeUsername,
} from '../../utils/domain';
import { FileImageInput } from '../FileImageInput';
import { useToast } from '../ToastContext';

const PAGE_SIZE = 8;

const MEMBER_CATEGORIES = ['Reguler', 'Premium', 'Beasiswa', 'Mentor', 'Alumni', 'Administrator'];

export function AdminMembers({
  currentAdminUid,
  settings,
}: {
  currentAdminUid: string;
  settings: AppSettings;
}) {
  const { showToast, confirm } = useToast();
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MemberStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [saving, setSaving] = useState(false);

  // Form fields
  const [fullName, setFullName] = useState('');
  const [memberId, setMemberId] = useState('');
  const [username, setUsername] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [memberCategory, setMemberCategory] = useState('Reguler');
  const [joinDate, setJoinDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState('');
  const [status, setStatus] = useState<MemberStatus>('Active');
  const [role, setRole] = useState<'member' | 'admin'>('member');

  // Credentials share modal (after create or reset password)
  const [credentialInfo, setCredentialInfo] = useState<{
    fullName: string;
    memberId: string;
    username: string;
    password: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Detail modal
  const [detailUser, setDetailUser] = useState<UserProfile | null>(null);

  // Reset Password modal
  const [resetTarget, setResetTarget] = useState<UserProfile | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');

  const loadMembers = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminMembers();
      setMembers(res.members);
    } catch (err) {
      showToast('Gagal memuat member', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, []);

  const filtered = useMemo(
    () => filterMembers(members, { search, status: statusFilter }),
    [members, search, statusFilter]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const openCreateModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    const nextId = generateNextMemberId(members.map((m) => m.memberId));
    setEditingUser(null);
    setFullName('');
    setMemberId(nextId);
    setUsername(nextId.toLowerCase());
    setInitialPassword(generateSecureInitialPassword(10));
    setPhone('');
    setEmail('');
    setPhotoURL('');
    setMemberCategory('Reguler');
    setJoinDate(today);
    setExpiryDate(
      settings.defaultExpiryMonths > 0
        ? addMonthsToIsoDate(today, settings.defaultExpiryMonths)
        : ''
    );
    setStatus('Active');
    setRole('member');
    setFormOpen(true);
  };

  const openEditModal = (user: UserProfile) => {
    setEditingUser(user);
    setFullName(user.fullName);
    setMemberId(user.memberId);
    setUsername(user.username);
    setInitialPassword('');
    setPhone(user.phone);
    setEmail(user.email);
    setPhotoURL(user.photoURL);
    setMemberCategory(user.memberCategory);
    setJoinDate(user.joinDate);
    setExpiryDate(user.expiryDate);
    setStatus(user.status);
    setRole(user.role);
    setFormOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingUser) {
        const res = await api.updateMember(editingUser.uid, {
          fullName: fullName.trim(),
          memberId: normalizeMemberId(memberId),
          username: normalizeUsername(username),
          phone: phone.trim(),
          email: email.trim(),
          photoURL: photoURL.trim(),
          memberCategory,
          joinDate,
          expiryDate,
          status,
          role,
        });
        setMembers((prev) => prev.map((m) => (m.uid === res.member.uid ? res.member : m)));
        setFormOpen(false);
        showToast('Member Diperbarui', `Data ${res.member.fullName} berhasil disimpan.`);
      } else {
        const cleanId = normalizeMemberId(memberId);
        const cleanUsername = normalizeUsername(username);
        const res = await api.createMember({
          fullName: fullName.trim(),
          memberId: cleanId,
          username: cleanUsername,
          initialPassword,
          phone: phone.trim(),
          email: email.trim(),
          photoURL: photoURL.trim(),
          memberCategory,
          joinDate,
          expiryDate,
          status,
          role,
        });
        setMembers((prev) => [res.member, ...prev]);
        setFormOpen(false);
        setCredentialInfo({
          fullName: res.member.fullName,
          memberId: res.member.memberId,
          username: res.member.username,
          password: initialPassword,
        });
        showToast('Member Didaftarkan', `Akun ${res.member.memberId} siap diberikan ke peserta.`);
      }
    } catch (err) {
      showToast('Gagal Menyimpan', err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (user: UserProfile, nextStatus: MemberStatus) => {
    try {
      const res = await api.updateMember(user.uid, { status: nextStatus });
      setMembers((prev) => prev.map((m) => (m.uid === user.uid ? res.member : m)));
      showToast('Status Diperbarui', `${user.fullName} sekarang berstatus ${nextStatus}.`);
    } catch (err) {
      showToast('Gagal Mengubah Status', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleDelete = async (user: UserProfile) => {
    const ok = await confirm({
      title: `Hapus Member ${user.fullName}?`,
      message: `Akun dengan ID ${user.memberId} beserta data Member Card miliknya akan dihapus permanen.`,
      confirmLabel: 'Hapus Member',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteMember(user.uid);
      setMembers((prev) => prev.filter((m) => m.uid !== user.uid));
      showToast('Member Dihapus', `${user.fullName} telah dihapus.`);
    } catch (err) {
      showToast('Gagal Menghapus', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setSaving(true);
    try {
      await api.resetMemberPassword(resetTarget.uid, resetPwdValue);
      setCredentialInfo({
        fullName: resetTarget.fullName,
        memberId: resetTarget.memberId,
        username: resetTarget.username,
        password: resetPwdValue,
      });
      setResetTarget(null);
      showToast('Password Direset', `Password baru untuk ${resetTarget.memberId} siap disalin.`);
    } catch (err) {
      showToast('Gagal Reset Password', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 2000);
      showToast('Disalin', `${label} disalin ke clipboard.`);
    } catch {
      showToast('Gagal menyalin', 'Salin teks secara manual.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, ID Member, username..."
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'Active', 'Inactive', 'Suspended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-[#35373B] shadow-xs'
                    : 'text-slate-600 hover:text-[#35373B]'
                }`}
              >
                {st === 'all' ? 'Semua' : st}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#ED1F25] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700"
        >
          <Plus className="h-4 w-4" />
          Tambah Member
        </button>
      </div>

      {/* Member Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : paginated.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#35373B]">Tidak ada data member ditemukan</p>
            <p className="mt-1 text-xs text-slate-500">
              Ubah kata kunci pencarian atau klik Tambah Member untuk mendaftarkan anggota baru.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">ID Member</th>
                  <th className="px-4 py-3.5">Nama & Username</th>
                  <th className="px-4 py-3.5">Kategori</th>
                  <th className="px-4 py-3.5">Bergabung</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((m) => (
                  <tr key={m.uid} className="transition-colors hover:bg-[#EAF6FD]/35">
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-xs font-bold text-[#35373B]">
                      {m.memberId}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {m.photoURL ? (
                          <img
                            src={m.photoURL}
                            alt={m.fullName}
                            referrerPolicy="no-referrer"
                            className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EAF6FD] text-xs font-bold text-[#35373B]">
                            {m.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#35373B]">
                            {m.fullName}
                            {m.role === 'admin' && (
                              <span className="ml-1.5 text-[11px] font-bold text-[#5DB9EA]">
                                (Admin)
                              </span>
                            )}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            @{m.username}
                            {m.phone ? ` · ${m.phone}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {m.memberCategory}
                    </td>
                    <td className="font-mono-tabular whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {formatDateId(m.joinDate)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                      <span
                        className={
                          m.status === 'Active'
                            ? 'text-emerald-700'
                            : m.status === 'Suspended'
                            ? 'text-[#ED1F25]'
                            : 'text-slate-500'
                        }
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setDetailUser(m)}
                          aria-label={`Lihat detail ${m.fullName}`}
                          title="Lihat Detail"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#35373B]"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(m)}
                          aria-label={`Edit ${m.fullName}`}
                          title="Edit Member"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#5DB9EA]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(m);
                            setResetPwdValue(generateSecureInitialPassword(10));
                          }}
                          aria-label={`Reset password ${m.fullName}`}
                          title="Reset Password"
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#35373B]"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>
                        {m.uid !== currentAdminUid && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuickStatus(m, m.status === 'Active' ? 'Inactive' : 'Active')
                              }
                              aria-label={
                                m.status === 'Active'
                                  ? `Nonaktifkan ${m.fullName}`
                                  : `Aktifkan ${m.fullName}`
                              }
                              title={m.status === 'Active' ? 'Nonaktifkan Member' : 'Aktifkan Kembali'}
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-amber-600"
                            >
                              {m.status === 'Active' ? (
                                <UserX className="h-4 w-4" />
                              ) : (
                                <UserCheck className="h-4 w-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              aria-label={`Hapus ${m.fullName}`}
                              title="Hapus Member"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#ED1F25]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filtered.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span className="font-mono-tabular">
              Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} dari {filtered.length} akun
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Sebelumnya
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-200 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-40"
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Member Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-form-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/50 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="member-form-title" className="font-display text-base font-bold text-[#35373B]">
                {editingUser ? `Edit Data Member — ${editingUser.memberId}` : 'Daftarkan Member Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                aria-label="Tutup form"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-[#35373B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="m-fullname" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Nama Lengkap *
                  </label>
                  <input
                    id="m-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Contoh: Siti Rahmawati"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="m-id" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    ID Member *
                  </label>
                  <input
                    id="m-id"
                    type="text"
                    required
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value.toUpperCase())}
                    placeholder="ASM-2026-0001"
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="m-username" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Username Login *
                  </label>
                  <input
                    id="m-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="siti.rahma"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                {!editingUser && (
                  <div className="sm:col-span-2">
                    <label htmlFor="m-password" className="mb-1 block text-xs font-semibold text-[#35373B]">
                      Password Awal *
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="m-password"
                        type="text"
                        required
                        minLength={6}
                        value={initialPassword}
                        onChange={(e) => setInitialPassword(e.target.value)}
                        className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setInitialPassword(generateSecureInitialPassword(10))}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-[#EAF6FD]/60 px-3 py-2 text-xs font-semibold text-[#35373B] hover:bg-[#EAF6FD]"
                      >
                        <RefreshCw className="h-3.5 w-3.5 text-[#5DB9EA]" />
                        Acak
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="m-phone" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Nomor WhatsApp (Opsional)
                  </label>
                  <input
                    id="m-phone"
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="08123456789"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="m-email" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Email (Opsional)
                  </label>
                  <input
                    id="m-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="member@email.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="m-cat" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Kategori Member
                  </label>
                  <select
                    id="m-cat"
                    value={memberCategory}
                    onChange={(e) => setMemberCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  >
                    {MEMBER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="m-status" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Status Keanggotaan
                  </label>
                  <select
                    id="m-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as MemberStatus)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                    <option value="Suspended">Suspended</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="m-join" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Tanggal Pendaftaran
                  </label>
                  <input
                    id="m-join"
                    type="date"
                    required
                    value={joinDate}
                    onChange={(e) => setJoinDate(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="m-exp" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Masa Aktif s/d (Kosongkan = Seumur Hidup)
                  </label>
                  <input
                    id="m-exp"
                    type="date"
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <FileImageInput
                    label="Foto Profil Member (Opsional)"
                    value={photoURL}
                    onChange={setPhotoURL}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#35373B] hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#ED1F25] px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Buat Akun Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Copy Credentials Modal */}
      {credentialInfo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cred-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 id="cred-modal-title" className="font-display text-base font-bold text-[#35373B]">
              Kredensial Login Siap Dibagikan
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Salin ID Member dan password ini untuk diberikan kepada <strong>{credentialInfo.fullName}</strong>. Password disimpan terenkripsi dan tidak dapat dilihat lagi setelah jendela ini ditutup.
            </p>

            <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-[#EAF6FD]/40 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">ID Member</p>
                  <p className="font-mono-tabular text-sm font-bold text-[#35373B]">
                    {credentialInfo.memberId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('ID Member', credentialInfo.memberId)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:bg-slate-50"
                >
                  {copiedKey === 'ID Member' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Salin
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Username</p>
                  <p className="font-mono-tabular text-sm font-semibold text-[#35373B]">
                    {credentialInfo.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('Username', credentialInfo.username)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:bg-slate-50"
                >
                  {copiedKey === 'Username' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Salin
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Password</p>
                  <p className="font-mono-tabular text-sm font-bold text-[#ED1F25]">
                    {credentialInfo.password}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyText('Password', credentialInfo.password)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:bg-slate-50"
                >
                  {copiedKey === 'Password' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Salin
                </button>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  copyText(
                    'Paket Akun',
                    `Portal: AUTOSMART MEMBER HUB\nID Member: ${credentialInfo.memberId}\nUsername: ${credentialInfo.username}\nPassword: ${credentialInfo.password}`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#5DB9EA] bg-white px-3.5 py-2 text-xs font-semibold text-[#35373B] hover:bg-[#EAF6FD]"
              >
                <Copy className="h-3.5 w-3.5 text-[#5DB9EA]" />
                Salin Semua
              </button>
              <button
                type="button"
                onClick={() => setCredentialInfo(null)}
                className="rounded-lg bg-[#35373B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Detail Member Modal */}
      {detailUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono-tabular text-xs font-bold text-[#5DB9EA]">{detailUser.memberId}</p>
                <h3 className="font-display text-lg font-bold text-[#35373B]">{detailUser.fullName}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                aria-label="Tutup detail"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Username</dt>
                <dd className="font-mono-tabular font-semibold text-[#35373B]">@{detailUser.username}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Kategori</dt>
                <dd className="font-semibold text-[#35373B]">{detailUser.memberCategory}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Status</dt>
                <dd className="font-semibold text-[#35373B]">{detailUser.status}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">WhatsApp</dt>
                <dd className="font-mono-tabular text-[#35373B]">{detailUser.phone || '-'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Email</dt>
                <dd className="text-[#35373B]">{detailUser.email || '-'}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Bergabung</dt>
                <dd className="font-mono-tabular text-[#35373B]">{formatDateId(detailUser.joinDate)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Masa Aktif</dt>
                <dd className="font-mono-tabular text-[#35373B]">{formatDateId(detailUser.expiryDate)}</dd>
              </div>
            </dl>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="rounded-lg bg-[#35373B] px-4 py-2 text-xs font-semibold text-white"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleResetPasswordSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-base font-bold text-[#35373B]">
              Reset Password — {resetTarget.fullName}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Buat password baru untuk akun {resetTarget.memberId}.
            </p>
            <div className="mt-4 flex gap-2">
              <input
                type="text"
                required
                minLength={6}
                value={resetPwdValue}
                onChange={(e) => setResetPwdValue(e.target.value)}
                className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setResetPwdValue(generateSecureInitialPassword(10))}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#35373B] hover:bg-slate-50"
              >
                Acak
              </button>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-[#35373B]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#ED1F25] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Simpan Password Baru
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
