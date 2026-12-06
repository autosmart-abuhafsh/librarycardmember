import React, { useState } from 'react';
import { KeyRound, Save, User } from 'lucide-react';
import type { UserProfile } from '../../types';
import { api } from '../../services/api';
import { formatDateId } from '../../utils/domain';
import { FileImageInput } from '../FileImageInput';
import { useToast } from '../ToastContext';

export function MemberProfile({
  user,
  onUserUpdated,
}: {
  user: UserProfile;
  onUserUpdated: (next: UserProfile) => void;
}) {
  const { showToast } = useToast();
  const [phone, setPhone] = useState(user.phone);
  const [email, setEmail] = useState(user.email);
  const [photoURL, setPhotoURL] = useState(user.photoURL);
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateMemberProfile({ phone, email, photoURL });
      onUserUpdated(res.user);
      showToast('Profil Diperbarui', 'Informasi kontak dan foto profil Anda telah disimpan.');
    } catch (err) {
      showToast('Gagal Menyimpan', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('Password Tidak Cocok', 'Konfirmasi password baru harus sama.', 'error');
      return;
    }
    setPwdSaving(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password Diperbarui', 'Password baru Anda sudah aktif.');
    } catch (err) {
      showToast('Gagal Mengubah Password', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setPwdSaving(false);
    }
  };

  const initials = user.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Identity Overview + Allowed Edit Form */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7"
      >
        <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
          {photoURL ? (
            <img
              src={photoURL}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="h-16 w-16 shrink-0 rounded-2xl border border-[#5DB9EA]/40 object-cover"
            />
          ) : (
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-[#EAF6FD] font-display text-xl font-bold text-[#35373B]">
              {initials || <User className="h-7 w-7" />}
            </div>
          )}
          <div>
            <p className="font-mono-tabular text-xs font-bold text-[#5DB9EA]">{user.memberId}</p>
            <h2 className="font-display text-xl font-bold text-[#35373B]">{user.fullName}</h2>
            <p className="text-xs text-slate-500">
              {user.memberCategory} · Status: <strong className="text-emerald-700">{user.status}</strong>
            </p>
          </div>
        </div>

        {/* Read-only official data */}
        <div className="grid grid-cols-1 gap-4 rounded-xl bg-slate-50/80 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">ID Member (Permanen)</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-bold text-[#35373B]">
              {user.memberId}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Username Login</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#35373B]">
              @{user.username}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Tanggal Bergabung</p>
            <p className="font-mono-tabular mt-0.5 text-sm text-[#35373B]">
              {formatDateId(user.joinDate)}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">Masa Berlaku</p>
            <p className="font-mono-tabular mt-0.5 text-sm text-[#35373B]">
              {formatDateId(user.expiryDate)}
            </p>
          </div>
        </div>

        {/* Editable Fields */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-phone" className="mb-1 block text-xs font-semibold text-[#35373B]">
                Nomor WhatsApp
              </label>
              <input
                id="prof-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08123456789"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-email" className="mb-1 block text-xs font-semibold text-[#35373B]">
                Email
              </label>
              <input
                id="prof-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@domain.com"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
              />
            </div>
          </div>

          <FileImageInput label="Foto Profil" value={photoURL} onChange={setPhotoURL} />
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <p className="text-[11px] text-slate-500">
            Hubungi Admin jika ada perubahan Nama Lengkap atau ID Member.
          </p>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#5DB9EA] px-5 py-2.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="h-fit space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#5DB9EA]" />
          <h3 className="font-display text-base font-bold text-[#35373B]">Ubah Password</h3>
        </div>
        <p className="text-xs text-slate-500">
          Ganti password awal yang diberikan Admin dengan password pribadi Anda.
        </p>

        <div>
          <label htmlFor="cur-pwd" className="mb-1 block text-xs font-semibold text-[#35373B]">
            Password Saat Ini
          </label>
          <input
            id="cur-pwd"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="new-pwd" className="mb-1 block text-xs font-semibold text-[#35373B]">
            Password Baru
          </label>
          <input
            id="new-pwd"
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="conf-pwd" className="mb-1 block text-xs font-semibold text-[#35373B]">
            Konfirmasi Password Baru
          </label>
          <input
            id="conf-pwd"
            type="password"
            required
            minLength={6}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={pwdSaving}
          className="w-full rounded-lg bg-[#ED1F25] px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
        >
          {pwdSaving ? 'Memproses...' : 'Perbarui Password'}
        </button>
      </form>
    </div>
  );
}
