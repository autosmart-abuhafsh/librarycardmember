import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  PlugZap,
  Save,
  Settings,
  ShieldCheck,
  Unplug,
} from 'lucide-react';
import type { AppSettings, CardTemplateId } from '../../types';
import {
  api,
  getActiveBackendMode,
  getEnvGasWebAppUrl,
  getGasWebAppUrl,
  setGasWebAppUrl,
  testGasConnection,
  type GasTestResult,
  type ServerGasConfigResponse,
} from '../../services/api';
import { OFFICIAL_LOGO_PATH } from '../../utils/domain';
import { GAS_CODE_SCRIPT, GAS_SETUP_SCRIPT } from '../../utils/gasTemplates';
import { FileImageInput } from '../FileImageInput';
import { useToast } from '../ToastContext';

export function AdminSettings({
  settings,
  onSettingsUpdated,
  onBackendReconfigured,
}: {
  settings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  onBackendReconfigured?: () => void;
}) {
  const { showToast } = useToast();
  const [subTab, setSubTab] = useState<'portal' | 'gas'>('portal');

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

  // Portal Admin MFA & PIN Dual Lock settings (strictly inside Admin Dashboard Settings)
  const [mfaLoading, setMfaLoading] = useState(true);
  const [mfaSaving, setMfaSaving] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(true);
  const [hasMfaPasscode, setHasMfaPasscode] = useState(false);
  const [hasMfaPin, setHasMfaPin] = useState(false);
  const [passcodeLockedByEnv, setPasscodeLockedByEnv] = useState(false);
  const [pinLockedByEnv, setPinLockedByEnv] = useState(false);
  const [gasNeedsCodeUpdate, setGasNeedsCodeUpdate] = useState(false);
  const [mfaPasscodeInput, setMfaPasscodeInput] = useState('');
  const [showMfaPasscode, setShowMfaPasscode] = useState(false);
  const [mfaPinInput, setMfaPinInput] = useState('');
  const [showMfaPin, setShowMfaPin] = useState(false);

  // Google Apps Script + Sheets Integration state
  const [gasUrlInput, setGasUrlInput] = useState(getGasWebAppUrl());
  const [serverGasConfig, setServerGasConfig] = useState<ServerGasConfigResponse | null>(null);
  const [testingGas, setTestingGas] = useState(false);
  const [savingGas, setSavingGas] = useState(false);
  const [gasTestResult, setGasTestResult] = useState<GasTestResult | null>(null);
  const [copiedFile, setCopiedFile] = useState<'setup' | 'code' | null>(null);
  const envGasUrl = getEnvGasWebAppUrl();
  const activeBackendMode = getActiveBackendMode();
  const serverGasConfigured = Boolean(serverGasConfig?.configured);
  const gasActive = activeBackendMode !== 'local' || serverGasConfigured;

  useEffect(() => {
    let cancelled = false;
    api
      .getAdminGasConfig()
      .then((cfg) => {
        if (!cancelled) setServerGasConfig(cfg);
      })
      .catch(() => {
        // Ignore if direct browser GAS override bypasses local proxy
      });
    api
      .getAdminPortalSecurity()
      .then(({ security, gasNeedsCodeUpdate: needsUpdate }) => {
        if (!cancelled) {
          setMfaEnabled(security.enabled);
          setHasMfaPasscode(security.hasPasscode);
          setHasMfaPin(security.hasPin);
          setPasscodeLockedByEnv(Boolean(security.passcodeLockedByEnv));
          setPinLockedByEnv(Boolean(security.pinLockedByEnv));
          setGasNeedsCodeUpdate(Boolean(needsUpdate));
        }
      })
      .catch(() => {
        // Fallback when endpoint unavailable
      })
      .finally(() => {
        if (!cancelled) setMfaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const handleSavePortalSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPass = mfaPasscodeInput.trim();
    const trimmedPin = mfaPinInput.trim();
    if (trimmedPass && trimmedPass.length < 4) {
      showToast('Validasi MFA', 'Password MFA Portal Admin minimal 4 karakter.', 'error');
      return;
    }
    if (trimmedPin && !/^\d{6}$/.test(trimmedPin)) {
      showToast('Validasi PIN', 'Kode PIN keamanan harus tepat 6 digit angka.', 'error');
      return;
    }
    setMfaSaving(true);
    try {
      const { security, gasNeedsCodeUpdate: needsUpdate } = await api.updateAdminPortalSecurity({
        enabled: mfaEnabled,
        ...(trimmedPass ? { passcode: trimmedPass } : {}),
        ...(trimmedPin ? { pin: trimmedPin } : {}),
      });
      setMfaEnabled(security.enabled);
      setHasMfaPasscode(security.hasPasscode);
      setHasMfaPin(security.hasPin);
      setGasNeedsCodeUpdate(Boolean(needsUpdate));
      setMfaPasscodeInput('');
      setMfaPinInput('');
      showToast(
        'Keamanan MFA & PIN Disimpan',
        security.enabled
          ? 'Kunci keamanan ganda Portal Admin aktif dan tersinkron.'
          : 'Kunci keamanan ganda Portal Admin dinonaktifkan.'
      );
    } catch (err) {
      showToast(
        'Gagal Menyimpan MFA & PIN',
        err instanceof Error ? err.message : 'Terjadi kesalahan',
        'error'
      );
    } finally {
      setMfaSaving(false);
    }
  };

  const handleTestGas = async () => {
    setTestingGas(true);
    setGasTestResult(null);
    try {
      let res: GasTestResult;
      try {
        res = await api.testServerGasConnection(gasUrlInput);
      } catch {
        res = await testGasConnection(gasUrlInput);
      }
      setGasTestResult(res);
      showToast(
        'Koneksi GAS Berhasil',
        `Terhubung ke spreadsheet "${res.spreadsheetName}" (${res.sheets.length} sheet).`
      );
    } catch (err) {
      showToast('Koneksi Gagal', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setTestingGas(false);
    }
  };

  const handleSaveGasUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = gasUrlInput.trim();
    if (!trimmed) return;
    setSavingGas(true);
    try {
      const saved = await api.saveAdminGasConfig(trimmed);
      setServerGasConfig(saved);
      setGasWebAppUrl('');
      showToast(
        'Endpoint GAS Disimpan di Server',
        'Seluruh perangkat dan browser sekarang terhubung ke Google Apps Script. Silakan login ulang dengan akun Admin di Google Sheets.'
      );
      onBackendReconfigured?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi GAS.';
      if (msg.includes('Vercel') || msg.includes('Environment Variable')) {
        showToast('Kelola via Environment Variable', msg, 'error');
      } else {
        try {
          setGasWebAppUrl(trimmed);
          showToast(
            'Endpoint GAS Disimpan',
            'Aplikasi beralih ke backend Google Apps Script. Untuk sinkron di semua perangkat Vercel, atur juga GAS_WEB_APP_URL di Vercel.'
          );
          onBackendReconfigured?.();
        } catch (localErr) {
          showToast('URL Tidak Valid', localErr instanceof Error ? localErr.message : 'Error', 'error');
        }
      }
    } finally {
      setSavingGas(false);
    }
  };

  const handleResetToLocalBackend = async () => {
    try {
      await api.clearAdminGasConfig();
    } catch {
      // Ignore if running without local Node proxy
    }
    setGasWebAppUrl('');
    setGasUrlInput(envGasUrl);
    setGasTestResult(null);
    setServerGasConfig({ configured: false, mode: 'none', source: 'none', maskedUrl: '' });
    showToast('Kembali ke Server Lokal', 'Konfigurasi GAS dinonaktifkan.');
    onBackendReconfigured?.();
  };

  const copyScript = async (which: 'setup' | 'code') => {
    const text = which === 'setup' ? GAS_SETUP_SCRIPT : GAS_CODE_SCRIPT;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFile(which);
      setTimeout(() => setCopiedFile(null), 2200);
      showToast(
        `File ${which}.gs Disalin`,
        'Tempel langsung ke editor Google Apps Script Anda.'
      );
    } catch {
      showToast('Gagal menyalin', 'Gunakan tombol Unduh atau salin manual.', 'error');
    }
  };

  const copyGasUrlForVercel = async () => {
    const val = gasUrlInput.trim();
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast(
        'URL Disalin untuk Vercel',
        'Tempel ke Vercel → Settings → Environment Variables → GAS_WEB_APP_URL lalu Redeploy.'
      );
    } catch {
      showToast('Gagal menyalin', 'Salin URL dari kolom input di bawah secara manual.', 'error');
    }
  };

  const downloadScript = (filename: 'setup.gs' | 'code.gs', content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Settings Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setSubTab('portal')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === 'portal'
                ? 'bg-white text-[#35373B] shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-[#35373B] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5 text-[#5DB9EA]" />
            Identitas &amp; Keamanan Portal
          </button>
          <button
            type="button"
            onClick={() => setSubTab('gas')}
            className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === 'gas'
                ? 'bg-white text-[#35373B] shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-[#35373B] dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Database className="h-3.5 w-3.5 text-[#5DB9EA]" />
            Integrasi GAS &amp; Google Sheets (2 File)
          </button>
        </div>

        <span className="font-mono-tabular text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Backend Aktif:{' '}
          <strong className={gasActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#5DB9EA]'}>
            {serverGasConfigured
              ? 'Google Apps Script (Server Proxy)'
              : gasActive
              ? 'Google Apps Script (Browser/Env)'
              : 'Server Lokal (SQLite)'}
          </strong>
        </span>
      </div>

      {subTab === 'portal' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveSettings}
            className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-8"
          >
            <div>
              <h3 className="font-display text-base font-bold text-[#35373B] dark:text-white">
                Identitas &amp; Pengaturan Portal
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Atur informasi branding, logo, warna tema, dan default Member Card. File logo asli Autosmart tetap tersimpan aman dan dapat dipulihkan kapan saja.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Nama Aplikasi
                </label>
                <input
                  type="text"
                  required
                  value={appName}
                  onChange={(e) => setAppName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Subjudul Portal
                </label>
                <input
                  type="text"
                  required
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Nama Lembaga
                </label>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Nomor Registrasi / Legalitas
                </label>
                <input
                  type="text"
                  value={registrationNote}
                  onChange={(e) => setRegistrationNote(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Deskripsi Portal
                </label>
                <textarea
                  rows={3}
                  value={portalDescription}
                  onChange={(e) => setPortalDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                <div className="mt-3 flex items-center gap-3 rounded-xl border border-slate-200 bg-[#EAF6FD]/40 p-3 dark:border-slate-800 dark:bg-sky-950/30">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-700">
                    <img
                      src={logoURL || OFFICIAL_LOGO_PATH}
                      alt="Pratinjau Logo"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Pratinjau logo aktif dengan proporsi asli (<code className="font-mono-tabular">object-fit: contain</code>).
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Warna Utama
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={primaryColor}
                    onChange={(e) => setPrimaryColor(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Warna Aksen CTA
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="h-9 w-12 cursor-pointer rounded border border-slate-200 dark:border-slate-700"
                  />
                  <input
                    type="text"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Format Default Member Card
                </label>
                <select
                  value={defaultCardTemplate}
                  onChange={(e) => setDefaultCardTemplate(e.target.value as CardTemplateId)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="classic-sky">Classic Sky Blue</option>
                  <option value="executive-charcoal">Executive Charcoal</option>
                  <option value="minimal-white">Minimalist White</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Default Masa Berlaku (Bulan, 0 = Seumur Hidup)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={defaultExpiryMonths}
                  onChange={(e) => setDefaultExpiryMonths(Number(e.target.value))}
                  className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-6 sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={defaultShowQR}
                    onChange={(e) => setDefaultShowQR(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Aktifkan QR Code secara default
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#35373B] dark:text-slate-200">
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

            <div className="flex justify-end border-t border-slate-200 pt-4 dark:border-slate-800">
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

          {/* Admin Security Column: Account Password + Portal MFA & PIN Lock */}
          <div className="space-y-6 lg:col-span-4">
            <form
              onSubmit={handleSavePortalSecurity}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#ED1F25]" />
                  <h3 className="font-display text-base font-bold text-[#35373B] dark:text-white">
                    Kunci Portal Admin (MFA &amp; PIN)
                  </h3>
                </div>
                <span
                  className={`shrink-0 rounded-md px-2 py-0.5 font-mono-tabular text-[10px] font-bold ${
                    mfaEnabled && (hasMfaPasscode || hasMfaPin)
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {mfaLoading
                    ? '...'
                    : mfaEnabled && hasMfaPasscode && hasMfaPin
                    ? 'MFA + PIN Aktif'
                    : mfaEnabled && (hasMfaPasscode || hasMfaPin)
                    ? 'Aktif'
                    : 'Nonaktif'}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                Kunci ganda khusus pengamanan Portal Admin (<code className="font-mono-tabular">/admin</code>). Pengaturan ini hanya dapat diakses oleh Administrator di halaman ini.
              </p>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
                <span className="text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Aktifkan Kunci MFA &amp; PIN Portal
                </span>
                <input
                  type="checkbox"
                  checked={mfaEnabled}
                  onChange={(e) => setMfaEnabled(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#ED1F25]"
                />
              </label>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-settings-mfa-pass"
                    className="text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    Password MFA Portal
                  </label>
                  <span className="text-[11px] font-medium text-[#5DB9EA]">
                    {passcodeLockedByEnv
                      ? 'Terkunci Env'
                      : hasMfaPasscode
                      ? 'Sudah diatur'
                      : 'Belum diatur'}
                  </span>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-settings-mfa-pass"
                    type={showMfaPasscode ? 'text' : 'password'}
                    autoComplete="new-password"
                    disabled={passcodeLockedByEnv}
                    value={mfaPasscodeInput}
                    onChange={(e) => setMfaPasscodeInput(e.target.value)}
                    placeholder={
                      passcodeLockedByEnv
                        ? 'Dikelola via Environment Server'
                        : hasMfaPasscode
                        ? 'Kosongkan jika tetap menggunakan saat ini'
                        : 'Masukkan password MFA baru (min. 4 karakter)'
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-9 text-sm text-[#35373B] disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-900"
                  />
                  {!passcodeLockedByEnv && (
                    <button
                      type="button"
                      onClick={() => setShowMfaPasscode((prev) => !prev)}
                      aria-label={showMfaPasscode ? 'Sembunyikan password MFA' : 'Tampilkan password MFA'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-[#35373B] dark:hover:text-slate-200"
                    >
                      {showMfaPasscode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label
                    htmlFor="admin-settings-mfa-pin"
                    className="text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    Kode PIN Keamanan (6 Digit)
                  </label>
                  <span className="text-[11px] font-medium text-[#5DB9EA]">
                    {pinLockedByEnv
                      ? 'Terkunci Env'
                      : hasMfaPin
                      ? 'Sudah diatur'
                      : 'Belum diatur'}
                  </span>
                </div>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    id="admin-settings-mfa-pin"
                    type={showMfaPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="off"
                    disabled={pinLockedByEnv}
                    value={mfaPinInput}
                    onChange={(e) => setMfaPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder={
                      pinLockedByEnv
                        ? 'Dikelola via Environment Server'
                        : hasMfaPin
                        ? 'Kosongkan jika tetap menggunakan PIN saat ini'
                        : 'Masukkan 6 digit angka PIN'
                    }
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-9 text-sm tracking-widest text-[#35373B] placeholder:tracking-normal disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:disabled:bg-slate-900"
                  />
                  {!pinLockedByEnv && (
                    <button
                      type="button"
                      onClick={() => setShowMfaPin((prev) => !prev)}
                      aria-label={showMfaPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-[#35373B] dark:hover:text-slate-200"
                    >
                      {showMfaPin ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </div>

              {(passcodeLockedByEnv || pinLockedByEnv) && (
                <p className="rounded-lg border border-[#5DB9EA]/25 bg-[#EAF6FD]/60 p-2.5 text-[11px] leading-relaxed text-slate-600 dark:border-[#5DB9EA]/25 dark:bg-sky-950/35 dark:text-slate-300">
                  Variabel environment server (<code className="font-mono-tabular">ADMIN_PORTAL_PASSCODE</code> / <code className="font-mono-tabular">ADMIN_PORTAL_PIN</code>) aktif mengunci nilai di server.
                </p>
              )}

              {gasNeedsCodeUpdate && (
                <p className="rounded-lg border border-amber-300/60 bg-amber-50/70 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                  Kunci MFA &amp; PIN aktif di server. Agar tersinkron langsung di Google Apps Script saat dipakai di Vercel/perangkat lain, perbarui file <code className="font-mono-tabular">code.gs</code> dari tab Integrasi GAS &amp; Google Sheets lalu Deploy ulang.
                </p>
              )}

              <button
                type="submit"
                disabled={mfaSaving || mfaLoading}
                className="w-full rounded-lg bg-[#ED1F25] px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {mfaSaving ? 'Menyimpan...' : 'Simpan Keamanan MFA & PIN'}
              </button>
            </form>

            {/* Admin Security / Password Card */}
            <form
              onSubmit={handleChangePassword}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#5DB9EA]" />
                <h3 className="font-display text-base font-bold text-[#35373B] dark:text-white">
                  Keamanan Akun Admin
                </h3>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Perbarui password login akun administrator secara berkala untuk menjaga keamanan portal.
              </p>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Password Saat Ini
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Password Baru
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={pwdSaving}
                className="w-full rounded-lg bg-[#35373B] px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-[#5DB9EA] dark:text-slate-950 dark:hover:bg-[#4AAEE3]"
              >
                {pwdSaving ? 'Memproses...' : 'Ubah Password Admin'}
              </button>
            </form>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* GAS Web App Connection Form + Instructions */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveGasUrl}
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-[#35373B] dark:text-white">
                    Koneksi Google Apps Script Web App
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Hubungkan portal ke Google Sheets melalui Web App URL dari <code className="font-mono-tabular">code.gs</code>. Di Vercel, simpan URL pada Environment Variable <code className="font-mono-tabular">GAS_WEB_APP_URL</code> (rahasia di server) lalu Redeploy agar otomatis aktif untuk semua perangkat tanpa input ulang.
                  </p>
                </div>
              </div>

              {serverGasConfig?.configured && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  Server Proxy GAS aktif ({serverGasConfig.source === 'vercel-env' ? 'Vercel Env' : serverGasConfig.source === 'server-env' ? 'Server Env' : 'Database Server'}):{' '}
                  <span className="font-mono-tabular break-all">{serverGasConfig.maskedUrl}</span>
                </div>
              )}

              {activeBackendMode === 'gas-direct' && !envGasUrl && !serverGasConfig?.configured && (
                <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <p className="font-bold">
                    Koneksi Baru Tersimpan di Perangkat Ini (Belum Sinkron ke PC / Perangkat Lain)
                  </p>
                  <p className="leading-relaxed">
                    Saat ini URL Web App hanya tersimpan di browser perangkat ini sehingga PC/laptop lain tidak otomatis terhubung. Agar HP &amp; PC langsung sinkron di Vercel, pasang URL berikut ke <strong>Vercel → Settings → Environment Variables → <code className="font-mono-tabular">GAS_WEB_APP_URL</code></strong> lalu klik <strong>Redeploy</strong>.
                  </p>
                  {gasUrlInput.trim() && (
                    <button
                      type="button"
                      onClick={copyGasUrlForVercel}
                      className="inline-flex items-center gap-1.5 rounded-md bg-amber-900 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-800 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin Nilai GAS_WEB_APP_URL
                    </button>
                  )}
                </div>
              )}

              {envGasUrl && (
                <div className="rounded-lg border border-[#5DB9EA]/30 bg-[#EAF6FD]/60 p-3 text-xs text-slate-700 dark:bg-sky-950/40 dark:text-slate-200">
                  Environment <code className="font-mono-tabular font-semibold">VITE_GAS_WEB_APP_URL</code> terdeteksi aktif:{' '}
                  <span className="font-mono-tabular break-all">{envGasUrl}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="gas-webapp-url"
                  className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                >
                  URL Web App Google Apps Script
                </label>
                <input
                  id="gas-webapp-url"
                  type="url"
                  value={gasUrlInput}
                  onChange={(e) => setGasUrlInput(e.target.value)}
                  placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                  className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={testingGas || !gasUrlInput.trim()}
                  onClick={handleTestGas}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#5DB9EA] bg-[#EAF6FD] px-4 py-2 text-xs font-semibold text-[#257DA9] hover:bg-[#5DB9EA] hover:text-white disabled:opacity-50 dark:bg-sky-950/60 dark:text-[#7FD0F7] dark:hover:bg-[#5DB9EA] dark:hover:text-slate-950"
                >
                  {testingGas ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlugZap className="h-3.5 w-3.5" />
                  )}
                  Tes Koneksi GAS
                </button>

                <button
                  type="submit"
                  disabled={savingGas || !gasUrlInput.trim() || serverGasConfig?.mode === 'env'}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#ED1F25] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingGas ? 'Menyimpan...' : 'Simpan & Aktifkan GAS'}
                </button>

                {gasActive && !envGasUrl && serverGasConfig?.mode !== 'env' && (
                  <button
                    type="button"
                    onClick={handleResetToLocalBackend}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:border-[#ED1F25] hover:text-[#ED1F25] dark:border-slate-700 dark:text-slate-300"
                  >
                    <Unplug className="h-3.5 w-3.5" />
                    Putuskan GAS
                  </button>
                )}
              </div>

              {gasTestResult && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  <p className="font-bold">
                    Terhubung ke Spreadsheet: {gasTestResult.spreadsheetName}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[11px]">
                    Sheet tersedia:{' '}
                    {gasTestResult.sheets.map((s) => `${s.name} (${s.rows})`).join(' · ')}
                  </p>
                </div>
              )}
            </form>

            {/* Quick 5-Step Guide */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-[#35373B] dark:text-white">
                  Panduan Cepat Setup (2 File)
                </h3>
                <a
                  href="https://script.google.com/home/start"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5DB9EA] hover:underline"
                >
                  Buka Apps Script
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <ol className="list-decimal space-y-2 pl-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                <li>
                  Buat project baru di <strong>Google Apps Script</strong> (atau dari Google Sheets → <em>Extensions → Apps Script</em>).
                </li>
                <li>
                  Buat file <strong><code className="font-mono-tabular">setup.gs</code></strong> lalu salin-tempel script File 1 di bawah.
                </li>
                <li>
                  Buat file <strong><code className="font-mono-tabular">code.gs</code></strong> lalu salin-tempel script File 2 di bawah.
                </li>
                <li>
                  Pilih fungsi <code className="font-mono-tabular font-semibold">setupAutosmartDatabase</code> dan klik <strong>Run</strong> (izinkan akses Sheets).
                </li>
                <li>
                  Klik <strong>Deploy → New deployment → Web app</strong> (Execute as: <strong>Me</strong>, Who has access: <strong>Anyone</strong>), lalu tempel URL-nya di sebelah kiri atau di Vercel (<code className="font-mono-tabular">VITE_GAS_WEB_APP_URL</code>).
                </li>
              </ol>
            </div>
          </div>

          {/* 2-File Copyable Code Viewers: setup.gs and code.gs */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            {/* File 1: setup.gs */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950 sm:flex-nowrap">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Code2 className="h-4 w-4 shrink-0 text-[#5DB9EA]" />
                  <div className="min-w-0">
                    <p className="font-mono-tabular truncate text-xs font-bold text-[#35373B] dark:text-white">
                      setup.gs
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      Buat &amp; sinkronkan 6 sheet database
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadScript('setup.gs', GAS_SETUP_SCRIPT)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh
                  </button>
                  <button
                    type="button"
                    onClick={() => copyScript('setup')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#5DB9EA] px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 dark:text-slate-950"
                  >
                    {copiedFile === 'setup' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedFile === 'setup' ? 'Tersalin' : 'Salin setup.gs'}
                  </button>
                </div>
              </div>
              <pre className="max-h-[460px] overflow-auto bg-[#0F172A] p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                <code>{GAS_SETUP_SCRIPT}</code>
              </pre>
            </div>

            {/* File 2: code.gs */}
            <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex min-h-[68px] flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-950 sm:flex-nowrap">
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <Code2 className="h-4 w-4 shrink-0 text-[#ED1F25]" />
                  <div className="min-w-0">
                    <p className="font-mono-tabular truncate text-xs font-bold text-[#35373B] dark:text-white">
                      code.gs
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      API, CRUD, autentikasi &amp; pengelolaan data
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadScript('code.gs', GAS_CODE_SCRIPT)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh
                  </button>
                  <button
                    type="button"
                    onClick={() => copyScript('code')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#ED1F25] px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    {copiedFile === 'code' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedFile === 'code' ? 'Tersalin' : 'Salin code.gs'}
                  </button>
                </div>
              </div>
              <pre className="max-h-[460px] overflow-auto bg-[#0F172A] p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                <code>{GAS_CODE_SCRIPT}</code>
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
