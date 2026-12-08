# AUTOSMART MEMBER HUB

**Portal Digital Keanggotaan, Perpustakaan URL Penting, & Digital Member Card — AUTOSMART EDUCATION SERVICE**

Aplikasi web responsif (Desktop, Tablet, Mobile & PWA) dengan sistem keanggotaan privat (registrasi tertutup oleh Admin), dukungan **Dark & Light Mode**, animasi splash loading resmi Autosmart, ekspor **Member Card CR80 (PDF, A4 Multi-Card, PNG, JPG 300 DPI)**, serta integrasi penuh ke **Google Apps Script + Google Sheets** dan siap deploy ke **GitHub + Vercel**.

---

## Fitur Utama

- **Keanggotaan Tertutup (RBAC)**: Hanya Admin yang dapat mendaftarkan member, membuat ID & password, mengatur status (`Active`, `Inactive`, `Suspended`), dan mereset password.
- **Library URL Terpusat**: Kartu horizontal terkurasi berdasarkan kategori dengan pencarian, filter, dan modal pratinjau aman sebelum membuka platform.
- **Digital Member Card (CR80 85.6 × 54 mm)**: 3 template (`Classic Sky`, `Executive Charcoal`, `Minimal White`), kode QR verifikasi, ekspor PNG/JPG 300 DPI, PDF satuan, dan PDF A4 multi-kartu.
- **Google Apps Script + Google Sheets Backend**: Dikelola cukup dengan **2 file** (`google-apps-script/setup.gs` dan `google-apps-script/code.gs`) yang juga dapat disalin langsung dari menu **Pengaturan Admin → Integrasi GAS & Sheets**.
- **PWA (Install di Layar Utama HP)**: Mendukung pemasangan ke Home Screen Android & iOS Safari untuk akses cepat kartu member.
- **Dark Mode & Light Mode**: Perubahan tema instan di seluruh halaman.

---

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Aplikasi berjalan di `http://localhost:3000`. Saat pertama kali dijalankan tanpa `VITE_GAS_WEB_APP_URL`, aplikasi otomatis menggunakan backend lokal SQLite (`data/autosmart.db`) atau dapat langsung dihubungkan ke Google Apps Script melalui menu **Pengaturan Admin**.

---

## Setup Google Apps Script & Google Sheets (2 File)

1. Buka [Google Sheets](https://sheets.google.com) dan buat spreadsheet baru, atau buka **script.google.com** dan buat project baru.
2. Buka **Extensions → Apps Script**.
3. Buat 2 file script:
   - **`setup.gs`**: Salin isi dari `google-apps-script/setup.gs` (atau salin langsung dari tab **Pengaturan Admin → Integrasi GAS & Sheets** di aplikasi).
   - **`code.gs`**: Salin isi dari `google-apps-script/code.gs`.
4. Pilih fungsi **`setupAutosmartDatabase`** lalu klik **Run** (izinkan akses Google Sheets). Script otomatis membuat 6 sheet (`users`, `categories`, `library`, `member_cards`, `activity_logs`, `settings`), mengisi data awal kategori & library, serta membuat secret HMAC token.
5. Klik **Deploy → New deployment**:
   - Type: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
6. Salin **Web App URL** (`https://script.google.com/macros/s/.../exec`), lalu:
   - Tempel di **Pengaturan Admin → Integrasi GAS & Sheets**, **atau**
   - Masukkan ke Environment Variable `VITE_GAS_WEB_APP_URL` saat deploy di Vercel.

---

## Upload ke GitHub & Deploy ke Vercel

1. Push repository ke GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Autosmart Member Hub"
   git branch -M main
   git remote add origin https://github.com/USERNAME/autosmart-member-hub.git
   git push -u origin main
   ```
2. Buka [Vercel](https://vercel.com), klik **Add New Project**, dan pilih repository GitHub tersebut.
3. Konfigurasi build sudah otomatis terdeteksi melalui `vercel.json`:
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
4. Tambahkan Environment Variable di Vercel (**Project Settings → Environment Variables**):
   - **`GAS_WEB_APP_URL`** = URL deployment Web App Google Apps Script Anda (`https://script.google.com/macros/s/.../exec`).
   - Variabel `GAS_WEB_APP_URL` disimpan secara **rahasia di sisi server** melalui Vercel Serverless Proxy (`/api/[...route].ts`), sehingga tidak terekspos di browser dan langsung aktif untuk seluruh perangkat/member tanpa setup ulang.
5. Klik **Deploy** (atau **Redeploy** setelah menambah Environment Variable). Aplikasi siap diakses dari browser HP/PC dan dapat di-install sebagai PWA.
