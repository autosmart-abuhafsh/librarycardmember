import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from './ToastContext';

export function FileImageInput({
  label,
  value,
  onChange,
  placeholder = 'https://... atau unggah gambar',
  allowResetOfficial,
  onResetOfficial,
}: {
  label: string;
  value: string;
  onChange: (nextUrl: string) => void;
  placeholder?: string;
  allowResetOfficial?: boolean;
  onResetOfficial?: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const { showToast } = useToast();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      showToast('Format tidak didukung', 'Gunakan file PNG, JPG, atau WEBP.', 'error');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showToast('Ukuran terlalu besar', 'Maksimal ukuran gambar adalah 2 MB.', 'error');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.readAsDataURL(file);
      });
      const res = await api.uploadImage(dataUrl);
      onChange(res.url);
      showToast('Gambar diunggah', 'Aset gambar berhasil disimpan.');
    } catch (err) {
      showToast('Gagal mengunggah', err instanceof Error ? err.message : 'Terjadi kesalahan.', 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-[#35373B] dark:text-slate-200">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] placeholder:text-slate-400 focus:border-[#5DB9EA] focus:outline-none focus:ring-2 focus:ring-[#5DB9EA]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
        />
        <div className="flex shrink-0 items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-[#EAF6FD]/60 px-3 py-2 text-xs font-semibold text-[#35373B] transition-colors hover:bg-[#EAF6FD] dark:border-slate-700 dark:bg-sky-950/60 dark:text-slate-100 dark:hover:bg-sky-900/60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImagePlus className="h-3.5 w-3.5 text-[#5DB9EA]" />
            )}
            Unggah
          </button>
          {value && !allowResetOfficial && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label={`Hapus ${label}`}
              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-50 hover:text-[#ED1F25] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {allowResetOfficial && onResetOfficial && (
            <button
              type="button"
              onClick={onResetOfficial}
              className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#35373B] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Logo Resmi
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
