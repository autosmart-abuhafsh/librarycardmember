import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { AppSettings, UserProfile } from '../types';
import { api } from '../services/api';
import { OFFICIAL_LOGO_PATH } from '../utils/domain';
import { ThemeToggleButton } from '../contexts/ThemeContext';
import { PWAInstallButton } from './PWAInstallButton';
import { useToast } from './ToastContext';

export function LoginView({
  settings,
  needsAdminSetup,
  passcodeRequired,
  onAuthSuccess,
}: {
  settings: AppSettings;
  needsAdminSetup: boolean;
  passcodeRequired: boolean;
  onAuthSuccess: (token: string, user: UserProfile) => void;
}) {
  const { showToast } = useToast();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // First-run Admin bootstrap state
  const [adminFullName, setAdminFullName] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!identifier.trim() || !password) {
      setErrorMsg('Masukkan ID Member / Username dan Password.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.login(identifier.trim(), password);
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
    <div className="relative flex min-h-screen flex-col justify-center overflow-hidden bg-white px-4 py-14 dark:bg-slate-950 sm:px-6 lg:px-8">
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
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-4 flex h-24 w-24 items-center justify-center rounded-2xl border border-[#5DB9EA]/25 bg-white p-2.5 shadow-sm dark:border-slate-700">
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
            {settings.subtitle || 'Digital Membership Portal'}
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          {needsAdminSetup ? (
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
                <div role="alert" className="rounded-lg border border-[#ED1F25]/30 bg-[#ED1F25]/5 px-3.5 py-2.5 text-xs font-medium text-[#ED1F25] dark:bg-red-950/40 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div>
                <label htmlFor="setup-fullname" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Nama Lengkap Admin
                </label>
                <input
                  id="setup-fullname"
                  type="text"
                  required
                  value={adminFullName}
                  onChange={(e) => setAdminFullName(e.target.value)}
                  placeholder="Contoh: Pengelola Autosmart"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label htmlFor="setup-username" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Username Admin
                </label>
                <input
                  id="setup-username"
                  type="text"
                  required
                  value={adminUsername}
                  onChange={(e) => setAdminUsername(e.target.value)}
                  placeholder="Contoh: admin.autosmart"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                />
              </div>

              <div>
                <label htmlFor="setup-email" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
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
                <label htmlFor="setup-password" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Password Admin
                </label>
                <div className="relative">
                  <input
                    id="setup-password"
                    type={showPassword ? 'text' : 'password'}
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
                  <label htmlFor="setup-passcode" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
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
            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-[#35373B] dark:text-white">
                  Masuk ke Akun Anda
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Gunakan ID Member atau Username resmi yang diberikan Admin.
                </p>
              </div>

              {errorMsg && (
                <div role="alert" className="rounded-lg border border-[#ED1F25]/30 bg-[#ED1F25]/5 px-3.5 py-2.5 text-xs font-medium text-[#ED1F25] dark:bg-red-950/40 dark:text-red-300">
                  {errorMsg}
                </div>
              )}

              <div>
                <label htmlFor="login-identifier" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  ID Member / Username
                </label>
                <div className="relative">
                  <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-identifier"
                    type="text"
                    autoComplete="username"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Contoh: ASM-2026-0001 atau username"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
                  Password
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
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
                {loading ? 'Memverifikasi...' : 'Login'}
              </button>

              <div className="flex items-start gap-2.5 rounded-xl border border-[#5DB9EA]/25 bg-[#EAF6FD]/60 p-3.5 text-xs text-slate-600 dark:border-[#5DB9EA]/25 dark:bg-sky-950/35 dark:text-slate-300">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#5DB9EA]" />
                <span>
                  Akun hanya diberikan oleh <strong>Admin Autosmart</strong>. Pendaftaran member secara mandiri tidak tersedia.
                </span>
              </div>
            </form>
          )}
        </div>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          {settings.brandName || 'AUTOSMART EDUCATION SERVICE'} · {settings.registrationNote}
        </p>
      </div>
    </div>
  );
}
