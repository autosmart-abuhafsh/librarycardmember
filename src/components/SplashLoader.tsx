import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { OFFICIAL_LOGO_PATH } from '../utils/domain';

interface SplashLoaderProps {
  mode: 'website' | 'portal';
  logoUrl?: string;
  appName?: string;
  brandName?: string;
  durationMs?: number;
  userName?: string;
  userRole?: 'admin' | 'member';
  onComplete: () => void;
}

export function SplashLoader({
  mode,
  logoUrl = OFFICIAL_LOGO_PATH,
  appName = 'AUTOSMART MEMBER HUB',
  brandName = 'AUTOSMART EDUCATION SERVICE',
  durationMs = 3400,
  userName,
  userRole,
  onComplete,
}: SplashLoaderProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const start = performance.now();
    let rafId = 0;
    let completed = false;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, Math.round((elapsed / durationMs) * 100));
      setProgress(pct);
      if (elapsed >= durationMs) {
        if (!completed) {
          completed = true;
          onComplete();
        }
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [durationMs, onComplete]);

  const statusText =
    mode === 'website'
      ? progress < 40
        ? 'Memuat identitas resmi Autosmart...'
        : progress < 80
          ? 'Menyiapkan portal keanggotaan & Library...'
          : 'Portal siap dibuka'
      : progress < 40
        ? `Memverifikasi akses ${userRole === 'admin' ? 'Administrator' : 'Member'}...`
        : progress < 80
          ? 'Menyinkronkan Library URL & Member Card...'
          : `Selamat datang${userName ? `, ${userName}` : ''}`;

  const headline =
    mode === 'portal'
      ? userRole === 'admin'
        ? 'Memasuki Panel Admin'
        : 'Memasuki Portal Member'
      : appName;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      data-testid="splash-loader"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-white px-6 dark:bg-slate-950"
    >
      {/* Atmospheric Sky-Blue Radial Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#5DB9EA]/15 blur-3xl dark:bg-[#5DB9EA]/10" />
        <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#EAF6FD] opacity-80 blur-2xl dark:bg-slate-900/60" />
        <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-[#EAF6FD] opacity-80 blur-2xl dark:bg-slate-900/60" />
      </div>

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        {/* Orbital Rings + Official Autosmart Logo */}
        <div className="relative mb-7 flex h-40 w-40 items-center justify-center sm:h-44 sm:w-44">
          {/* Outer Rotating Ring */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 5.5, ease: 'linear' }}
            className="absolute inset-0 rounded-full border-2 border-dashed border-[#5DB9EA]/45 dark:border-[#5DB9EA]/50"
          />

          {/* Middle Precision Accent Arc */}
          <motion.div
            animate={{ rotate: -360 }}
            transition={{ repeat: Infinity, duration: 3.2, ease: 'linear' }}
            className="absolute inset-2.5 rounded-full border-[3px] border-transparent border-t-[#5DB9EA] border-r-[#ED1F25]/70"
          />

          {/* Inner Subtle Glow Halo */}
          <motion.div
            animate={{ scale: [0.97, 1.03, 0.97] }}
            transition={{ repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
            className="flex h-28 w-28 items-center justify-center rounded-full border border-slate-200/80 bg-white p-3.5 shadow-[0_12px_36px_rgba(93,185,234,0.22)] dark:border-slate-700 sm:h-32 sm:w-32"
          >
            <img
              src={logoUrl || OFFICIAL_LOGO_PATH}
              alt="Logo Resmi Autosmart Education Service"
              className="h-full w-full object-contain"
            />
          </motion.div>
        </div>

        {/* Brand & Title */}
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#5DB9EA]">
          {brandName}
        </p>
        <h1 className="font-display mt-1.5 text-xl font-extrabold tracking-tight text-[#35373B] dark:text-white sm:text-2xl">
          {headline}
        </h1>
        <p className="mt-1.5 min-h-[20px] text-xs font-medium text-slate-500 dark:text-slate-400">
          {statusText}
        </p>

        {/* Smooth Progress Bar */}
        <div className="mt-6 w-full max-w-[260px]">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#5DB9EA] via-[#3AA2DA] to-[#ED1F25] transition-all duration-100 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            <span>Digital Membership Portal</span>
            <span className="font-mono tabular-nums text-[#35373B] dark:text-slate-300">
              {progress}%
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
