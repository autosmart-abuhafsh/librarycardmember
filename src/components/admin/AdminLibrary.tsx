import React, { useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FolderPlus,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { CategoryItem, LibraryItem } from '../../types';
import { api } from '../../services/api';
import { filterAndSortLibrary, isValidHttpUrl } from '../../utils/domain';
import { FileImageInput } from '../FileImageInput';
import { AVAILABLE_ICON_NAMES, IconGlyph } from '../IconGlyph';
import { LibraryPreviewModal } from '../LibraryPreviewModal';
import { useToast } from '../ToastContext';

export function AdminLibrary() {
  const { showToast, confirm } = useToast();
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSubTab, setActiveSubTab] = useState<'urls' | 'categories'>('urls');

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');

  // Preview modal
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);

  // Library modal
  const [libModalOpen, setLibModalOpen] = useState(false);
  const [editingLib, setEditingLib] = useState<LibraryItem | null>(null);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [url, setUrl] = useState('');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [thumbnailURL, setThumbnailURL] = useState('');
  const [icon, setIcon] = useState('Globe');
  const [badge, setBadge] = useState('');
  const [isPublished, setIsPublished] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(1);
  const [saving, setSaving] = useState(false);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catIcon, setCatIcon] = useState('Layers');
  const [catOrder, setCatOrder] = useState(1);
  const [catActive, setCatActive] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.getAdminLibrary();
      setLibrary(res.library);
      setCategories(res.categories);
    } catch (err) {
      showToast('Gagal memuat Library', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const catMap = useMemo(() => {
    const map = new Map<string, CategoryItem>();
    categories.forEach((c) => map.set(c.id, c));
    return map;
  }, [categories]);

  const filteredLibrary = useMemo(
    () => filterAndSortLibrary(library, { search, categoryId: catFilter, sortBy: 'order' }),
    [library, search, catFilter]
  );

  const openAddLib = () => {
    setEditingLib(null);
    setTitle('');
    setCategoryId(categories[0]?.id || 'cat-education');
    setUrl('https://');
    setShortDescription('');
    setFullDescription('');
    setThumbnailURL('');
    setIcon('Globe');
    setBadge('');
    setIsPublished(true);
    setIsFeatured(false);
    setSortOrder(library.length + 1);
    setLibModalOpen(true);
  };

  const openEditLib = (item: LibraryItem) => {
    setEditingLib(item);
    setTitle(item.title);
    setCategoryId(item.categoryId);
    setUrl(item.url);
    setShortDescription(item.shortDescription);
    setFullDescription(item.fullDescription);
    setThumbnailURL(item.thumbnailURL);
    setIcon(item.icon || 'Globe');
    setBadge(item.badge);
    setIsPublished(item.isPublished);
    setIsFeatured(item.isFeatured);
    setSortOrder(item.sortOrder);
    setLibModalOpen(true);
  };

  const handleSaveLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidHttpUrl(url)) {
      showToast('URL Tidak Valid', 'Masukkan URL lengkap diawali https:// atau http://.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        categoryId,
        url: url.trim(),
        shortDescription: shortDescription.trim(),
        fullDescription: fullDescription.trim() || shortDescription.trim(),
        thumbnailURL: thumbnailURL.trim(),
        icon,
        badge: badge.trim(),
        isPublished,
        isFeatured,
        sortOrder: Number(sortOrder) || 0,
      };
      if (editingLib) {
        const res = await api.updateLibrary(editingLib.id, payload);
        setLibrary((prev) => prev.map((l) => (l.id === res.item.id ? res.item : l)));
        showToast('Library Diperbarui', `${res.item.title} telah diperbarui.`);
      } else {
        const res = await api.createLibrary(payload);
        setLibrary((prev) => [res.item, ...prev]);
        showToast('Library Ditambahkan', `${res.item.title} langsung tersinkron ke Member.`);
      }
      setLibModalOpen(false);
    } catch (err) {
      showToast('Gagal Menyimpan', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item: LibraryItem) => {
    try {
      const res = await api.updateLibrary(item.id, { isPublished: !item.isPublished });
      setLibrary((prev) => prev.map((l) => (l.id === item.id ? res.item : l)));
      showToast(
        res.item.isPublished ? 'Kartu Dipublikasikan' : 'Kartu Disembunyikan',
        `${item.title} diperbarui.`
      );
    } catch (err) {
      showToast('Gagal Mengubah Status', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleToggleFeatured = async (item: LibraryItem) => {
    try {
      const res = await api.updateLibrary(item.id, { isFeatured: !item.isFeatured });
      setLibrary((prev) => prev.map((l) => (l.id === item.id ? res.item : l)));
      showToast('Status Unggulan Diubah', `${item.title} diperbarui.`);
    } catch (err) {
      showToast('Gagal Mengubah Unggulan', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleDeleteLib = async (item: LibraryItem) => {
    const ok = await confirm({
      title: `Hapus ${item.title}?`,
      message: 'URL Library ini akan dihapus permanen dan tidak lagi tampil di dashboard Member.',
      confirmLabel: 'Hapus Library',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteLibrary(item.id);
      setLibrary((prev) => prev.filter((l) => l.id !== item.id));
      showToast('Library Dihapus', `${item.title} berhasil dihapus.`);
    } catch (err) {
      showToast('Gagal Menghapus', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  // Category CRUD
  const openAddCat = () => {
    setEditingCat(null);
    setCatName('');
    setCatDesc('');
    setCatIcon('Layers');
    setCatOrder(categories.length + 1);
    setCatActive(true);
    setCatModalOpen(true);
  };

  const openEditCat = (cat: CategoryItem) => {
    setEditingCat(cat);
    setCatName(cat.categoryName);
    setCatDesc(cat.description);
    setCatIcon(cat.icon);
    setCatOrder(cat.sortOrder);
    setCatActive(cat.isActive);
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingCat) {
        const res = await api.updateCategory(editingCat.id, {
          categoryName: catName.trim(),
          description: catDesc.trim(),
          icon: catIcon,
          sortOrder: catOrder,
          isActive: catActive,
        });
        setCategories((prev) => prev.map((c) => (c.id === res.category.id ? res.category : c)));
        showToast('Kategori Diperbarui', res.category.categoryName);
      } else {
        const res = await api.createCategory({
          categoryName: catName.trim(),
          description: catDesc.trim(),
          icon: catIcon,
          sortOrder: catOrder,
          isActive: catActive,
        });
        setCategories((prev) => [...prev, res.category]);
        showToast('Kategori Ditambahkan', res.category.categoryName);
      }
      setCatModalOpen(false);
    } catch (err) {
      showToast('Gagal Menyimpan Kategori', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCat = async (cat: CategoryItem) => {
    const ok = await confirm({
      title: `Hapus Kategori ${cat.categoryName}?`,
      message: 'Kategori ini akan dihapus dari daftar pilihan.',
      confirmLabel: 'Hapus Kategori',
      destructive: true,
    });
    if (!ok) return;
    try {
      await api.deleteCategory(cat.id);
      setCategories((prev) => prev.filter((c) => c.id !== cat.id));
      showToast('Kategori Dihapus', cat.categoryName);
    } catch (err) {
      showToast('Gagal Menghapus', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveSubTab('urls')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              activeSubTab === 'urls' ? 'bg-white text-[#35373B] shadow-xs' : 'text-slate-600'
            }`}
          >
            Daftar URL Library ({library.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('categories')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors ${
              activeSubTab === 'categories' ? 'bg-white text-[#35373B] shadow-xs' : 'text-slate-600'
            }`}
          >
            Kelola Kategori ({categories.length})
          </button>
        </div>

        {activeSubTab === 'urls' ? (
          <button
            type="button"
            onClick={openAddLib}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#ED1F25] px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Plus className="h-4 w-4" />
            Tambah Library
          </button>
        ) : (
          <button
            type="button"
            onClick={openAddCat}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#5DB9EA] px-4 py-2.5 text-xs font-semibold text-white hover:bg-sky-500"
          >
            <FolderPlus className="h-4 w-4" />
            Tambah Kategori
          </button>
        )}
      </div>

      {activeSubTab === 'urls' ? (
        <>
          {/* Search & Category Filter */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari platform atau URL..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-[#5DB9EA] focus:outline-none"
              />
            </div>

            <select
              value={catFilter}
              onChange={(e) => setCatFilter(e.target.value)}
              aria-label="Filter kategori Library"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-[#35373B] focus:border-[#5DB9EA] focus:outline-none"
            >
              <option value="all">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.categoryName}
                </option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
              ))}
            </div>
          ) : filteredLibrary.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-[#35373B]">Belum ada URL Library</p>
              <p className="mt-1 text-xs text-slate-500">
                Klik tombol Tambah Library untuk menerbitkan sumber daya baru bagi member.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {filteredLibrary.map((item) => {
                const cat = catMap.get(item.categoryId);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 transition-all hover:border-[#5DB9EA]/60 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      {item.thumbnailURL ? (
                        <img
                          src={item.thumbnailURL}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#EAF6FD] text-[#5DB9EA]">
                          <IconGlyph name={item.icon || cat?.icon} className="h-6 w-6" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                          <span className="font-mono-tabular whitespace-nowrap">#{item.sortOrder}</span>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">{cat?.categoryName ?? 'Lainnya'}</span>
                          {item.badge && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="whitespace-nowrap font-semibold text-[#5DB9EA]">{item.badge}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className={`whitespace-nowrap ${item.isPublished ? 'font-semibold text-emerald-700' : 'text-slate-400'}`}>
                            {item.isPublished ? 'Terbit' : 'Draft'}
                          </span>
                        </div>
                        <h4 className="mt-0.5 truncate font-display text-base font-bold text-[#35373B]">
                          {item.title}
                        </h4>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {item.shortDescription}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-[#35373B] hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5 text-[#5DB9EA]" />
                        Preview
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleFeatured(item)}
                        aria-label={`Unggulan ${item.title}`}
                        title={item.isFeatured ? 'Hapus dari Unggulan' : 'Jadikan Unggulan'}
                        className={`rounded-lg border border-slate-200 p-1.5 ${
                          item.isFeatured ? 'bg-amber-50 text-amber-500' : 'text-slate-400 hover:text-amber-500'
                        }`}
                      >
                        <Star className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePublish(item)}
                        aria-label={item.isPublished ? `Sembunyikan ${item.title}` : `Terbitkan ${item.title}`}
                        title={item.isPublished ? 'Sembunyikan' : 'Publikasikan'}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                      >
                        {item.isPublished ? <Eye className="h-4 w-4 text-emerald-600" /> : <EyeOff className="h-4 w-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditLib(item)}
                        aria-label={`Edit ${item.title}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-[#5DB9EA]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLib(item)}
                        aria-label={`Hapus ${item.title}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#ED1F25]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-3.5">Urutan</th>
                  <th className="px-4 py-3.5">Nama Kategori</th>
                  <th className="px-4 py-3.5">Deskripsi</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categories.map((cat) => (
                  <tr key={cat.id} className="hover:bg-[#EAF6FD]/35">
                    <td className="font-mono-tabular px-4 py-3 text-xs font-semibold text-slate-500">
                      {cat.sortOrder}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#EAF6FD] text-[#5DB9EA]">
                          <IconGlyph name={cat.icon} className="h-4 w-4" />
                        </div>
                        <span className="font-semibold text-[#35373B]">{cat.categoryName}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{cat.description || '-'}</td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span className={cat.isActive ? 'text-emerald-700' : 'text-slate-400'}>
                        {cat.isActive ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => openEditCat(cat)}
                          aria-label={`Edit kategori ${cat.categoryName}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-[#5DB9EA]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCat(cat)}
                          aria-label={`Hapus kategori ${cat.categoryName}`}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#ED1F25]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      <LibraryPreviewModal
        item={previewItem}
        category={previewItem ? catMap.get(previewItem.categoryId) : undefined}
        onClose={() => setPreviewItem(null)}
      />

      {/* Library Add/Edit Modal */}
      {libModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lib-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/50 p-4 backdrop-blur-xs"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 id="lib-modal-title" className="font-display text-base font-bold text-[#35373B]">
                {editingLib ? `Edit Library — ${editingLib.title}` : 'Tambah URL Library Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setLibModalOpen(false)}
                aria-label="Tutup form library"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLibrary} className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="lib-title" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Judul / Nama Platform *
                  </label>
                  <input
                    id="lib-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Google Scholar"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="lib-cat" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Kategori *
                  </label>
                  <select
                    id="lib-cat"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.categoryName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="lib-url" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    URL Tujuan *
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="lib-url"
                      type="url"
                      required
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://..."
                      className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                    />
                    {isValidHttpUrl(url) && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-[#35373B] hover:bg-slate-50"
                      >
                        Tes
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="lib-short" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Deskripsi Singkat (1-3 baris pada kartu) *
                  </label>
                  <textarea
                    id="lib-short"
                    rows={2}
                    required
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="Ringkasan kegunaan platform..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="lib-full" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Deskripsi Lengkap & Panduan Fungsi (Tampil di Modal Preview)
                  </label>
                  <textarea
                    id="lib-full"
                    rows={3}
                    value={fullDescription}
                    onChange={(e) => setFullDescription(e.target.value)}
                    placeholder="Penjelasan mendetail mengenai manfaat platform bagi member..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="lib-icon" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Ikon Kategori
                  </label>
                  <select
                    id="lib-icon"
                    value={icon}
                    onChange={(e) => setIcon(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  >
                    {AVAILABLE_ICON_NAMES.map((ic) => (
                      <option key={ic} value={ic}>
                        {ic}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="lib-badge" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Label / Penanda (Opsional)
                  </label>
                  <input
                    id="lib-badge"
                    type="text"
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    placeholder="Contoh: Wajib, Baru, AI Tools"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <FileImageInput
                    label="Gambar Thumbnail (Opsional)"
                    value={thumbnailURL}
                    onChange={setThumbnailURL}
                  />
                </div>

                <div>
                  <label htmlFor="lib-order" className="mb-1 block text-xs font-semibold text-[#35373B]">
                    Urutan Tampilan
                  </label>
                  <input
                    id="lib-order"
                    type="number"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#5DB9EA] focus:outline-none"
                  />
                </div>

                <div className="flex flex-col justify-end gap-2 pb-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#35373B]">
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#5DB9EA]"
                    />
                    Publikasikan ke Dashboard Member
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#35373B]">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#5DB9EA]"
                    />
                    Jadikan Kartu Unggulan (Featured)
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setLibModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-[#35373B]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#ED1F25] px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : editingLib ? 'Simpan Perubahan' : 'Simpan & Terbitkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Category Modal */}
      {catModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#35373B]/50 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveCategory}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="font-display text-base font-bold text-[#35373B]">
              {editingCat ? `Edit Kategori — ${editingCat.categoryName}` : 'Tambah Kategori Library'}
            </h3>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#35373B]">Nama Kategori *</label>
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#35373B]">Deskripsi</label>
              <input
                type="text"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B]">Ikon</label>
                <select
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                >
                  {AVAILABLE_ICON_NAMES.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#35373B]">Urutan</label>
                <input
                  type="number"
                  value={catOrder}
                  onChange={(e) => setCatOrder(Number(e.target.value))}
                  className="font-mono-tabular w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#35373B]">
              <input
                type="checkbox"
                checked={catActive}
                onChange={(e) => setCatActive(e.target.checked)}
                className="h-4 w-4 rounded"
              />
              Kategori Aktif
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCatModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#5DB9EA] px-4 py-2 text-xs font-semibold text-white"
              >
                Simpan Kategori
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
