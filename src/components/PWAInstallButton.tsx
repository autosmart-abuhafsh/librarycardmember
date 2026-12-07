import React, { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const { canNativePrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canNativePrompt) {
      const outcome = await promptInstall();
      if (outcome !== 'accepted') {
        return;
      }
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Pasang Autosmart Member Hub ke layar utama HP/PC untuk akses cepat kartu member"
        className={`inline-flex items-center gap-2 rounded-xl border border-[#5DB9EA]/40 bg-[#EAF6FD] px-3 py-2 text-xs font-bold text-[#257DA9] transition-colors hover:bg-[#5DB9EA] hover:text-white dark:border-[#5DB9EA]/40 dark:bg-sky-950/60 dark:text-[#7FD0F7] dark:hover:bg-[#5DB9EA] dark:hover:text-slate-950 ${className}`}
      >
        <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Install App' : 'Pasang di Layar Utama'}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EAF6FD] text-[#257DA9] dark:bg-sky-950 dark:text-[#5DB9EA]">
                  <Download className="h-5 w-5" />
                </div>
                <div>
                  <h3
                    id="pwa-install-title"
                    className="font-display text-base font-bold text-[#35373B] dark:text-white"
                  >
                    Pasang Aplikasi di Layar Utama
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Akses cepat Kartu Member &amp; Library layaknya aplikasi HP.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Tutup panduan instalasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
              {isIOS ? (
                <>
                  <p className="font-semibold text-[#35373B] dark:text-white">
                    Panduan untuk iPhone / iPad (Safari):
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Ketuk tombol <span className="inline-flex items-center gap-1 font-semibold"><Share className="inline h-3.5 w-3.5 text-[#5DB9EA]" /> Bagikan (Share)</span> di bilah bawah Safari.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong> (<em>Add to Home Screen</em>).
                    </li>
                    <li>
                      Ketuk <strong>Tambah</strong> di pojok kanan atas. Ikon Autosmart akan muncul di Home Screen Anda.
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <p className="font-semibold text-[#35373B] dark:text-white">
                    Panduan untuk Android / Desktop (Chrome / Edge):
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Buka menu browser (ikon <strong>⋮</strong> di pojok kanan atas atau ikon install di address bar).
                    </li>
                    <li>
                      Pilih <strong>Install aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong> (<em>Add to Home screen</em>).
                    </li>
                    <li>
                      Konfirmasi <strong>Install</strong> untuk akses instan ke Digital Member Card.
                    </li>
                  </ol>
                </>
              )}
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="rounded-xl bg-[#35373B] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-[#5DB9EA] dark:text-slate-950 dark:hover:bg-[#4CAEE2]"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 shadow-lg dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>Mode Offline: Kartu &amp; halaman yang sudah dimuat tetap dapat diakses.</span>
    </div>
  );
}
