import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  PlugZap,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react';
import type { AppSettings, UserProfile } from '../types';
import {
  api,
  getGasWebAppUrl,
  setGasWebAppUrl,
  setPortalGateToken,
  testGasConnection,
} from '../services/api';
import { isValidGasWebAppUrl, OFFICIAL_LOGO_PATH } from '../utils/domain';
import { ThemeToggleButton } from '../contexts/ThemeContext';
import { PWAInstallButton } from './PWAInstallButton';
import { useToast } from './ToastContext';

export type LoginPortalMode = 'member' | 'admin';

export function LoginView({
  settings,
  portalMode,
  needsAdminSetup,
  passcodeRequired,
  adminPortalPasscodeRequired,
  adminPortalPinRequired,
  portalUnlocked,
  serverBackendMode,
  onPortalUnlocked,
  onGasEndpointUpdated,
  onSwitchPortal,
  onAuthSuccess,
}: {
  settings: AppSettings;
  portalMode: LoginPortalMode;
  needsAdminSetup: boolean;
  passcodeRequired: boolean;
  adminPortalPasscodeRequired: boolean;
  adminPortalPinRequired: boolean;
  portalUnlocked: boolean;
  serverBackendMode: 'local' | 'gas-proxy' | 'unconfigured' | null;
  onPortalUnlocked: () => void;
  onGasEndpointUpdated: () => void;
  onSwitchPortal: (mode: LoginPortalMode) => void;
  onAuthSuccess: (token: string, user: UserProfile) => void;
}) {
  const { showToast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Portal Admin dual MFA passcode + PIN gate state
  const [portalPasscode, setPortalPasscode] = useState('');
  const [showPortalPasscode, setShowPortalPasscode] = useState(false);
  const [portalPin, setPortalPin] = useState('');
  const [showPortalPin, setShowPortalPin] = useState(false);
  const [unlockingPortal, setUnlockingPortal] = useState(false);
  const [portalGateError, setPortalGateError] = useState('');

  // Admin-only /exec URL connector state (strictly hidden from Portal Member)
  const [showExecPanel, setShowExecPanel] = useState(false);
  const [execUrlInput, setExecUrlInput] = useState(() => getGasWebAppUrl());
  const [savingExec, setSavingExec] = useState(false);
  const [execError, setExecError] = useState('');
  const [execInfo, setExecInfo] = useState('');

  // First-run Admin bootstrap state
  const [adminFullName, setAdminFullName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');

  const isAdminPortal = portalMode === 'admin';
  const isPortalLocked =
    isAdminPortal && !portalUnlocked && (adminPortalPasscodeRequired || adminPortalPinRequired);
  const activeBrowserGasUrl = getGasWebAppUrl();
  const isGasConnected = Boolean(activeBrowserGasUrl) || serverBackendMode === 'gas-proxy';

  useEffect(() => {
    if (isAdminPortal && !isPortalLocked && serverBackendMode === 'unconfigured' && !activeBrowserGasUrl) {
      setShowExecPanel(true);
    }
  }, [isAdminPortal, isPortalLocked, serverBackendMode, activeBrowserGasUrl]);

  const handlePortalSwitch = (nextMode: LoginPortalMode) => {
    setErrorMsg('');
    setPortalGateError('');
    setExecError('');
    onSwitchPortal(nextMode);
  };

  const handleUnlockPortal = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalGateError('');
    const trimmedPass = portalPasscode.trim();
    const trimmedPin = portalPin.trim();
    if (adminPortalPasscodeRequired && !trimmedPass) {
      setPortalGateError('Masukkan password MFA akses Portal Admin.');
      return;
    }
    if (adminPortalPinRequired && !/^\d{6}$/.test(trimmedPin)) {
      setPortalGateError('Masukkan Kode PIN keamanan 6 digit angka.');
      return;
    }
    setUnlockingPortal(true);
    try {
      const res = await api.unlockAdminPortal(trimmedPass, trimmedPin);
      setPortalGateToken(res.portalToken);
      setPortalPasscode('');
      setPortalPin('');
      onPortalUnlocked();
    } catch (err) {
      setPortalGateError(
        err instanceof Error ? err.message : 'Password MFA atau Kode PIN keamanan tidak sesuai.'
      );
    } finally {
      setUnlockingPortal(false);
    }
  };

  const handleConnectExecUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setExecError('');
    setExecInfo('');
    const trimmed = execUrlInput.trim();
    if (!isValidGasWebAppUrl(trimmed)) {
      setExecError(
        'URL Web App Apps Script tidak valid. Gunakan format https://script.google.com/macros/s/.../exec'
      );
      return;
    }
    setSavingExec(true);
    try {
      let testResult;
      try {
        testResult = await api.testPortalGasUrl(trimmed);
      } catch {
        testResult = await testGasConnection(trimmed);
      }

      setGasWebAppUrl(trimmed);
      try {
        const saved = await api.savePortalGasUrl(trimmed);
        if (saved.configured && (saved.mode === 'server-db' || saved.mode === 'env')) {
          setGasWebAppUrl('');
        }
      } catch {
        // Static/Vercel hosts rely on GAS_WEB_APP_URL env var; browser URL stays active here
      }
      setErrorMsg('');
      setExecInfo(
        `Terhubung ke "${testResult.spreadsheetName}". Silakan login dengan akun Admin Anda.`
      );
      showToast('URL /exec Terhubung', 'Portal Admin siap menerima login dari Apps Script.');
      onGasEndpointUpdated();
    } catch (err) {
      setExecError(
        err instanceof Error ? err.message : 'Gagal menghubungkan URL Web App Apps Script.'
      );
    } finally {
      setSavingExec(false);
    }
  };

  const handleClearBrowserExecUrl = async () => {
    setExecError('');
    setExecInfo('');
    setGasWebAppUrl('');
    setExecUrlInput('');
    try {
      await api.savePortalGasUrl('');
    } catch {
      // Ignore on static hosts
    }
    showToast('URL Browser Dihapus', 'Koneksi kembali mengikuti pengaturan server.');
    onGasEndpointUpdated();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!identifier.trim() || !password) {
      setErrorMsg(
        isAdminPortal
          ? 'Masukkan ID Admin / Username dan Password.'
          : 'Masukkan ID Member / Username dan Password.'
      );
      return;
    }
    setLoading(true);
    try {
      const res = await api.login(identifier.trim(), password, portalMode);
      showToast('Berhasil Masuk', `Selamat datang kembali, ${res.user.fullName}.`);
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal masuk ke portal.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (adminFullName.trim().length < 3) {
      setErrorMsg('Nama lengkap Admin minimal 3 karakter.');
      return;
    }
    if (adminUsername.trim().length < 3) {
      setErrorMsg('Username Admin minimal 3 karakter.');
      return;
    }
    if (adminPassword.length < 6) {
      setErrorMsg('Password Admin minimal 6 karakter.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.bootstrapAdmin({
        fullName: adminFullName.trim(),
        username: adminUsername.trim(),
        password: adminPassword,
        email: adminEmail.trim(),
        passcode: adminPasscode.trim(),
      });
      showToast('Admin Utama Aktif', 'Akun Administrator berhasil dibuat dan siap digunakan.');
      onAuthSuccess(res.token, res.user);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mengaktifkan akun Admin.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-white px-4 py-16 dark:bg-slate-950 sm:px-6 lg:px-8">
      {/* Top Quick Controls (PWA Install + Dark/Light Mode) */}
      <div className="absolute right-4 top-4 z-20 flex items-center gap-2 sm:right-6 sm:top-6">
        <PWAInstallButton compact />
        <ThemeToggleButton showLabel />
      </div>

      {/* Subtle Sky Blue decorative backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-40 right-0 h-[520px] w-[520px] rounded-full bg-[#EAF6FD] blur-3xl dark:bg-[#5DB9EA]/10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -left-24 h-[440px] w-[440px] rounded-full bg-[#5DB9EA]/10 blur-3xl dark:bg-sky-900/20"
      />

      <div className="relative mx-auto w-full max-w-md">
        {/* Official Logo Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3.5 flex h-24 w-24 items-center justify-center rounded-2xl border border-[#5DB9EA]/25 bg-white p-2.5 shadow-sm dark:border-slate-700">
            <img
              src={settings.logoURL || OFFICIAL_LOGO_PATH}
              alt="Logo Resmi Autosmart Education Service"
              referrerPolicy="no-referrer"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = OFFICIAL_LOGO_PATH;
              }}
              className="h-full w-full object-contain"
            />
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#35373B] dark:text-white">
            {settings.appName || 'AUTOSMART MEMBER HUB'}
          </h1>
          <p className="mt-1 text-sm font-medium text-[#5DB9EA]">
            {isAdminPortal
              ? 'Portal Login Khusus Administrator'
              : settings.subtitle || 'Digital Membership Portal'}
          </p>
        </div>

        {/* Dedicated Portal Switcher: Member vs Admin */}
        <div
          role="tablist"
          aria-label="Pilih Portal Login"
          className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isAdminPortal}
            onClick={() => handlePortalSwitch('member')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              !isAdminPortal
                ? 'bg-white text-[#35373B] shadow-xs dark:bg-slate-800 dark:text-white'
                : 'text-slate-600 hover:text-[#35373B] dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5 text-[#5DB9EA]" />
            Portal Member
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isAdminPortal}
            onClick={() => handlePortalSwitch('admin')}
            className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              isAdminPortal
                ? 'bg-[#35373B] text-white shadow-xs dark:bg-[#5DB9EA] dark:text-slate-950'
                : 'text-slate-600 hover:text-[#35373B] dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#ED1F25]" />
            Portal Admin
          </button>
        </div>

        {/* Auth Card */}
        <div
          className={`rounded-2xl border bg-white p-6 shadow-sm dark:bg-slate-900 sm:p-8 ${
            isAdminPortal
              ? 'border-[#35373B]/25 dark:border-[#5DB9EA]/30'
              : 'border-slate-200 dark:border-slate-800'
          }`}
        >
          {isAdminPortal && (
            <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-[#35373B]/15 bg-[#35373B] px-3.5 py-2.5 text-white dark:border-slate-700 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#5DB9EA]" />
                <span className="text-xs font-bold tracking-wide">
                  ADMINISTRATOR ACCESS
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] text-[#FFF400]">/admin</span>
            </div>
          )}

          {isPortalLocked ? (
            <form onSubmit={handleUnlockPortal} className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#35373B] dark:text-white">
                  Verifikasi Keamanan Ganda Portal Admin
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  Masukkan {adminPortalPasscodeRequired && adminPortalPinRequired ? 'password MFA dan kode PIN 6 digit' : adminPortalPinRequired ? 'kode PIN keamanan 6 digit' : 'password akses khusus'} Administrator untuk membuka Portal Admin.
                </p>
              </div>

              {portalGateError && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#ED1F25]/30 bg-[#ED1F25]/5 px-3.5 py-2.5 text-xs font-medium text-[#ED1F25] dark:bg-red-950/40 dark:text-red-300"
                >
                  {portalGateError}
                </div>
              )}

              {adminPortalPasscodeRequired && (
                <div>
                  <label
                    htmlFor="portal-passcode"
                    className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    Password MFA Portal Admin
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5DB9EA]" />
                    <input
                      id="portal-passcode"
                      type={showPortalPasscode ? 'text' : 'password'}
                      autoComplete="off"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={portalPasscode}
                      onChange={(e) => setPortalPasscode(e.target.value)}
                      placeholder="Masukkan password MFA Portal Admin"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPortalPasscode((prev) => !prev)}
                      aria-label={showPortalPasscode ? 'Sembunyikan password MFA' : 'Tampilkan password MFA'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-[#35373B] dark:hover:text-slate-200"
                    >
                      {showPortalPasscode ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              {adminPortalPinRequired && (
                <div>
                  <label
                    htmlFor="portal-pin"
                    className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    Kode PIN Keamanan (6 Digit)
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#ED1F25]" />
                    <input
                      id="portal-pin"
                      type={showPortalPin ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      required
                      value={portalPin}
                      onChange={(e) => setPortalPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm tracking-[0.25em] text-[#35373B] placeholder:tracking-normal placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPortalPin((prev) => !prev)}
                      aria-label={showPortalPin ? 'Sembunyikan PIN' : 'Tampilkan PIN'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-[#35373B] dark:hover:text-slate-200"
                    >
                      {showPortalPin ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={unlockingPortal}
                className="w-full rounded-lg bg-[#ED1F25] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                {unlockingPortal
                  ? 'Memverifikasi Keamanan...'
                  : 'Verifikasi MFA & Buka Portal Admin'}
              </button>

              <div className="flex items-start gap-2.5 rounded-xl border border-[#5DB9EA]/25 bg-[#EAF6FD]/60 p-3.5 text-xs text-slate-600 dark:border-[#5DB9EA]/25 dark:bg-sky-950/35 dark:text-slate-300">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#5DB9EA]" />
                <span>
                  Hanya Administrator resmi yang memiliki akses MFA &amp; PIN. Pengaturan kunci hanya tersedia di Pengaturan Dashboard Admin. Kembali ke{' '}
                  <button
                    type="button"
                    onClick={() => handlePortalSwitch('member')}
                    className="font-semibold text-[#5DB9EA] hover:underline"
                  >
                    Portal Login Member
                  </button>
                  .
                </span>
              </div>
            </form>
          ) : needsAdminSetup ? (
            <form onSubmit={handleAdminSetup} className="space-y-4">
              <div className="rounded-xl border border-[#5DB9EA]/30 bg-[#EAF6FD]/70 p-3.5 dark:border-[#5DB9EA]/30 dark:bg-sky-950/40">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#5DB9EA]" />
                  <div>
                    <p className="text-xs font-bold text-[#35373B] dark:text-white">
                      Aktivasi Admin Pertama
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      Belum ada akun Admin terdaftar. Buat akun Admin utama untuk mengelola member, Library URL, dan Member Card.
                    </p>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#ED1F25]/30 bg-[#ED1F25]/5 px-3.5 py-2.5 text-xs font-medium text-[#ED1F25] dark:bg-red-950/40 dark:text-red-300"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <label
                  htmlFor="setup-fullname"
                  className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                >
                  Nama Lengkap Admin
                </label>
                <input
                  id="setup-fullname"
                  type="text"
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="Contoh: Muhammad"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-username"
                  className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                >
                  ID / Username Admin
                </label>
                <input
                  id="setup-username"
                  type="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="Contoh: muhammad"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-email"
                  className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                >
                  Email (Opsional)
                </label>
                <input
                  id="setup-email"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@autosmart.id"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-password"
                  className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                >
                  Password Admin
                </label>
                <div className="relative">
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    required
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-3.5 pr-10 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-[#35373B] dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {passcodeRequired && (
                <div>
                  <label
                    htmlFor="setup-passcode"
                    className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    Kode Aktivasi Server
                  </label>
                  <input
                    id="setup-passcode"
                    type="password"
                    required
                    value={adminPasscode}
                    onChange={(e) => setAdminPasscode(e.target.value)}
                    placeholder="Masukkan kode aktivasi"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#ED1F25] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                {loading ? 'Mengaktifkan...' : 'Aktifkan & Masuk sebagai Admin'}
              </button>
            </form>
          ) : (
            <div className="space-y-5">
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#35373B] dark:text-white">
                    {isAdminPortal ? 'Masuk ke Konsol Admin' : 'Masuk ke Akun Anda'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {isAdminPortal
                      ? 'Hanya Administrator resmi Autosmart yang dapat masuk melalui portal ini.'
                      : 'Gunakan ID Member atau Username resmi yang diberikan Admin.'}
                  </p>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="rounded-lg border border-[#ED1F25]/30 bg-[#ED1F25]/5 px-3.5 py-2.5 text-xs font-medium text-[#ED1F25] dark:bg-red-950/40 dark:text-red-300"
                  >
                    {errorMsg}
                  </div>
                )}

                <div>
                  <label
                    htmlFor="login-identifier"
                    className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    {isAdminPortal ? 'ID Admin / Username' : 'ID Member / Username'}
                  </label>
                  <div className="relative">
                    {isAdminPortal ? (
                      <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5DB9EA]" />
                    ) : (
                      <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    )}
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={
                        isAdminPortal
                          ? 'Contoh: muhammad atau ADMIN-0001'
                          : 'Contoh: ASM-2026-0001 atau username'
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                  >
                    {isAdminPortal ? 'Password Admin' : 'Password'}
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan password Anda"
                      className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-[#35373B] dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-[#ED1F25] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                >
                  {loading
                    ? 'Memverifikasi...'
                    : isAdminPortal
                      ? 'Masuk sebagai Admin'
                      : 'Login'}
                </button>

                <div className="flex items-start gap-2.5 rounded-xl border border-[#5DB9EA]/25 bg-[#EAF6FD]/60 p-3.5 text-xs text-slate-600 dark:border-[#5DB9EA]/25 dark:bg-sky-950/35 dark:text-slate-300">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#5DB9EA]" />
                  <span>
                    {isAdminPortal ? (
                      <>
                        Akses konsol diawasi oleh sistem keamanan Autosmart. Kembali ke{' '}
                        <button
                          type="button"
                          onClick={() => handlePortalSwitch('member')}
                          className="font-semibold text-[#5DB9EA] hover:underline"
                        >
                          Portal Login Member
                        </button>
                        .
                      </>
                    ) : (
                      <>
                        Akun hanya diberikan oleh <strong>Admin Autosmart</strong>. Pendaftaran member secara mandiri tidak tersedia.
                      </>
                    )}
                  </span>
                </div>
              </form>

              {/* Admin-only Web App /exec URL connector (strictly hidden from Portal Member & locked Portal Admin) */}
              {isAdminPortal && (
                <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowExecPanel((prev) => !prev)}
                    aria-expanded={showExecPanel}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left text-xs font-semibold text-[#35373B] transition-colors hover:border-[#5DB9EA] dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Link2 className="h-3.5 w-3.5 text-[#5DB9EA]" />
                      URL Server Web App (/exec)
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <span
                        className={`font-mono-tabular text-[11px] font-semibold ${
                          isGasConnected
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isGasConnected ? 'Terhubung' : 'Atur URL'}
                      </span>
                      {showExecPanel ? (
                        <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </span>
                  </button>

                  {showExecPanel && (
                    <form
                      onSubmit={handleConnectExecUrl}
                      className="mt-3 space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/70"
                    >
                      <label
                        htmlFor="admin-portal-gas-url"
                        className="block text-xs font-semibold text-[#35373B] dark:text-slate-200"
                      >
                        Tautan Deployment Web App (/exec)
                      </label>
                      <input
                        id="admin-portal-gas-url"
                        type="url"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={execUrlInput}
                        onChange={(e) => setExecUrlInput(e.target.value)}
                        placeholder="https://script.google.com/macros/s/.../exec"
                        className="font-mono-tabular w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />

                      {execError && (
                        <p className="text-[11px] font-medium text-[#ED1F25] dark:text-red-400">
                          {execError}
                        </p>
                      )}
                      {execInfo && (
                        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          {execInfo}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="submit"
                          disabled={savingExec || !execUrlInput.trim()}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#35373B] px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-[#5DB9EA] dark:text-slate-950 dark:hover:bg-[#4AAEE3]"
                        >
                          {savingExec ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <PlugZap className="h-3.5 w-3.5" />
                          )}
                          {savingExec ? 'Menghubungkan...' : 'Tes & Simpan URL /exec'}
                        </button>

                        {activeBrowserGasUrl && (
                          <button
                            type="button"
                            onClick={handleClearBrowserExecUrl}
                            aria-label="Hapus URL browser"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-600 hover:border-[#ED1F25] hover:text-[#ED1F25] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          {settings.brandName || 'AUTOSMART EDUCATION SERVICE'} · {settings.registrationNote}
        </p>
      </div>
    </div>
  );
}
