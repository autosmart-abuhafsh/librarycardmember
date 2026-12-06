import React, { useState } from 'react';
import { KeyRound, Save } from 'lucide-react';
import type { AppSettings, CardTemplateId } from '../../types';
import { api } from '../../services/api';
import { OFFICIAL_LOGO_PATH } from '../../utils/domain';
import { FileImageInput } from '../FileImageInput';
import { useToast } from '../ToastContext';

export function AdminSettings({
  settings,
  onSettingsUpdated,
}: {
  settings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
}) {
  const { showToast } = useToast();
  const [appName, setAppName] = useState(settings.appName);
  const [subtitle, setSubtitle] = useState(settings.subtitle);
  const [portalDescription, setPortalDescription] = useState(settings.portalDescription);
  const [brandName, setBrandName] = useState(settings.brandName);
  const [registrationNote, setRegistrationNote] = useState(settings.registrationNote);
  const [logoURL, setLogoURL] = useState(settings.logoURL);
  const [primaryColor, setPrimaryColor] = useState(settings.primaryColor);
  const [accentColor, setAccentColor] = useState(settings.accentColor);
  const [defaultCardTemplate, setDefaultCardTemplate] = useState<CardTemplateId>(
    settings.defaultCardTemplate
  );
  const [defaultShowQR, setDefaultShowQR] = useState(settings.defaultShowQR);
  const [defaultShowPhoto, setDefaultShowPhoto] = useState(settings.defaultShowPhoto);
  const [defaultExpiryMonths, setDefaultExpiryMonths] = useState(settings.defaultExpiryMonths);
  const [saving, setSaving] = useState(false);

  // Admin password change
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateAdminSettings({
        appName,
        subtitle,
        portalDescription,
        brandName,
        registrationNote,
        logoURL: logoURL.trim() || OFFICIAL_LOGO_PATH,
        primaryColor,
        accentColor,
        defaultCardTemplate,
        defaultShowQR,
        defaultShowPhoto,
        defaultExpiryMonths,
      });
      onSettingsUpdated(res.settings);
      showToast('Pengaturan Disimpan', 'Konfigurasi portal dan Member Card telah diperbarui.');
    } catch (err) {
      showToast('Gagal Menyimpan', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdSaving(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password Diubah', 'Password Admin berhasil diperbarui.');
    } catch (err) {
      showToast('Gagal Mengubah Password', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setPwdSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSaveSettings}
        className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8"
      >
        <div>
          <h3 className="font-display text-base font-bold text-[#35373B]">
            Identitas & Pengaturan Portal
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Atur informasi branding, logo, warna tema, dan default Member Card. File logo asli Autosmart tetap tersimpan aman dan dapat dipulihkan kapan saja.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">Nama Aplikasi</label>
            <input
              type="text"
              required
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">Subjudul Portal</label>
            <input
              type="text"
              required
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">Nama Lembaga</label>
            <input
              type="text"
              required
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">
              Nomor Registrasi / Legalitas
            </label>
            <input
              type="text"
              value={registrationNote}
              onChange={(e) => setRegistrationNote(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">Deskripsi Portal</label>
            <textarea
              rows={3}
              value={portalDescription}
              onChange={(e) => setPortalDescription(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <FileImageInput
              label="Logo Aplikasi"
              value={logoURL}
              onChange={setLogoURL}
              allowResetOfficial
              onResetOfficial={() => setLogoURL(OFFICIAL_LOGO_PATH)}
            />
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-[#EAF6FD]/40 p-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5">
                <img
                  src={logoURL || OFFICIAL_LOGO_PATH}
                  alt="Pratinjau Logo"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-contain"
                />
              </div>
              <p className="text-xs text-slate-600">
                Pratinjau logo aktif dengan proporsi asli (<code className="font-mono-tabular">object-fit: contain</code>).
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">Warna Utama</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded border border-slate-200"
              />
              <input
                type="text"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">Warna Aksen CTA</label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="h-9 w-12 cursor-pointer rounded border border-slate-200"
              />
              <input
                type="text"
                value={accentColor}
                onChange={(e) => setAccentColor(e.target.value)}
                className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">
              Format Default Member Card
            </label>
            <select
              value={defaultCardTemplate}
              onChange={(e) => setDefaultCardTemplate(e.target.value as CardTemplateId)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="classic-sky">Classic Sky Blue</option>
              <option value="executive-charcoal">Executive Charcoal</option>
              <option value="minimal-white">Minimalist White</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#35373B]">
              Default Masa Berlaku (Bulan, 0 = Seumur Hidup)
            </label>
            <input
              type="number"
              min={0}
              max={120}
              value={defaultExpiryMonths}
              onChange={(e) => setDefaultExpiryMonths(Number(e.target.value))}
              className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-6 sm:col-span-2">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#35373B]">
              <input
                type="checkbox"
                checked={defaultShowQR}
                onChange={(e) => setDefaultShowQR(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Aktifkan QR Code secara default
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#35373B]">
              <input
                type="checkbox"
                checked={defaultShowPhoto}
                onChange={(e) => setDefaultShowPhoto(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Tampilkan Foto Member secara default
            </label>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-200 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#ED1F25] px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Admin Security / Password Card */}
      <form
        onSubmit={handleChangePassword}
        className="h-fit space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#5DB9EA]" />
          <h3 className="font-display text-base font-bold text-[#35373B]">
            Keamanan Akun Admin
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Perbarui password administrator secara berkala untuk menjaga keamanan portal.
        </p>

        <div>
          <label className="mb-1 block text-xs font-semibold text-[#35373B]">Password Saat Ini</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#35373B]">Password Baru</label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Minimal 6 karakter"
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={pwdSaving}
          className="w-full rounded-lg bg-[#35373B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {pwdSaving ? 'Memproses...' : 'Ubah Password Admin'}
        </button>
      </form>
    </div>
  );
}
