/**
 * AUTOSMART MEMBER HUB — setup.gs
 * ---------------------------------------------------------------------------
 * File 1 dari 2 untuk integrasi Google Apps Script & Google Sheets.
 * Tugas file ini:
 *   1. Membuat atau menyinkronkan Spreadsheet & 6 sheet database resmi.
 *   2. Mengatur header kolom, format teks anti-strip nol, dan gaya tabel.
 *   3. Menginisialisasi secret HMAC sesi secara acak (tidak pernah hardcoded).
 *   4. Mengisi data awal Settings, 10 Kategori Library, dan 6 URL unggulan.
 *
 * Cara pakai:
 *   - Jalankan fungsi setupAutosmartDatabase() satu kali dari editor Apps Script.
 *   - Setelah selesai, deploy Web App (Execute as: Me, Who has access: Anyone).
 */

var AUTOSMART_SCHEMA = {
  users: [
    'uid',
    'memberId',
    'username',
    'fullName',
    'email',
    'phone',
    'photoURL',
    'role',
    'passwordHash',
    'memberCategory',
    'joinDate',
    'expiryDate',
    'status',
    'createdAt',
    'updatedAt',
  ],
  categories: ['id', 'categoryName', 'description', 'icon', 'sortOrder', 'isActive'],
  library: [
    'id',
    'title',
    'categoryId',
    'url',
    'shortDescription',
    'fullDescription',
    'thumbnailURL',
    'icon',
    'badge',
    'isPublished',
    'isFeatured',
    'sortOrder',
    'createdAt',
    'updatedAt',
  ],
  member_cards: [
    'id',
    'userId',
    'memberId',
    'templateId',
    'showPhoto',
    'showQR',
    'cardStatus',
    'issueDate',
    'expiryDate',
    'customNote',
    'updatedAt',
  ],
  activity_logs: ['id', 'userId', 'userName', 'role', 'activityType', 'description', 'timestamp'],
  settings: [
    'id',
    'appName',
    'subtitle',
    'portalDescription',
    'brandName',
    'registrationNote',
    'logoURL',
    'primaryColor',
    'accentColor',
    'defaultCardTemplate',
    'defaultShowQR',
    'defaultShowPhoto',
    'defaultExpiryMonths',
    'updatedAt',
  ],
};

function setupAutosmartDatabase() {
  var ss = resolveOrCreateSpreadsheet_();
  var props = PropertiesService.getScriptProperties();
  props.setProperty('SPREADSHEET_ID', ss.getId());

  if (!props.getProperty('SESSION_HMAC_SECRET')) {
    props.setProperty('SESSION_HMAC_SECRET', Utilities.getUuid() + '-' + Utilities.getUuid());
  }

  var sheetNames = Object.keys(AUTOSMART_SCHEMA);
  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var headers = AUTOSMART_SCHEMA[name];
    ensureSheetWithHeaders_(ss, name, headers);
  }

  // Hapus sheet bawaan kosong ("Sheet1") jika masih ada dan sheet lain sudah dibuat
  var defaultSheet = ss.getSheetByName('Sheet1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  seedInitialSettings_(ss);
  seedInitialCategories_(ss);
  seedInitialLibrary_(ss);
  seedAdminFromProperties_(ss);

  var summary = {
    ok: true,
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    sheets: sheetNames,
    message: 'Sinkronisasi database Autosmart Member Hub selesai.',
  };
  Logger.log(JSON.stringify(summary, null, 2));
  return summary;
}

/**
 * Opsional: Mengatur / menyinkronkan akun Admin dari Script Properties
 * (ADMIN_DEFAULT_USERNAME & ADMIN_DEFAULT_PASSWORD) atau dipanggil manual
 * melalui setupAdminAccount(username, password, fullName).
 */
function seedAdminFromProperties_(ss) {
  var props = PropertiesService.getScriptProperties();
  var username = String(props.getProperty('ADMIN_DEFAULT_USERNAME') || '').trim();
  var password = String(props.getProperty('ADMIN_DEFAULT_PASSWORD') || '');
  var fullName = String(props.getProperty('ADMIN_DEFAULT_FULLNAME') || username || 'Administrator Autosmart').trim();
  if (!username || password.length < 6) return;
  upsertAdminInSheet_(ss, username, password, fullName);
}

function setupAdminAccount(username, password, fullName) {
  var cleanUser = String(username || '').trim();
  var cleanPass = String(password || '');
  var cleanName = String(fullName || cleanUser || 'Administrator Autosmart').trim();
  if (!cleanUser || cleanPass.length < 6) {
    throw new Error('Username wajib diisi dan password minimal 6 karakter.');
  }
  var ss = resolveOrCreateSpreadsheet_();
  return upsertAdminInSheet_(ss, cleanUser, cleanPass, cleanName);
}

function hashSetupPassword_(password) {
  var salt = Utilities.getUuid().replace(/-/g, '');
  var current = salt + ':' + password;
  for (var i = 0; i < 600; i++) {
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + current + ':' + password, Utilities.Charset.UTF_8);
    var hex = [];
    for (var j = 0; j < digest.length; j++) {
      var b = digest[j] < 0 ? digest[j] + 256 : digest[j];
      var h = b.toString(16);
      hex.push(h.length === 1 ? '0' + h : h);
    }
    current = hex.join('');
  }
  return 'sha256$' + salt + '$' + current;
}

function upsertAdminInSheet_(ss, username, password, fullName) {
  var sheet = ss.getSheetByName('users');
  if (!sheet) throw new Error('Sheet users belum dibuat. Jalankan setupAutosmartDatabase() dulu.');
  var now = new Date().toISOString();
  var today = now.slice(0, 10);
  var passwordHash = hashSetupPassword_(password);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow >= 2) {
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function (h) { return String(h || '').trim(); });
    var userIdx = headers.indexOf('username');
    var roleIdx = headers.indexOf('role');
    var passIdx = headers.indexOf('passwordHash');
    var nameIdx = headers.indexOf('fullName');
    var statusIdx = headers.indexOf('status');
    var updIdx = headers.indexOf('updatedAt');
    for (var r = 1; r < values.length; r++) {
      if (String(values[r][userIdx]).toLowerCase() === username.toLowerCase()) {
        values[r][passIdx] = passwordHash;
        values[r][roleIdx] = 'admin';
        values[r][statusIdx] = 'Active';
        values[r][nameIdx] = fullName;
        values[r][updIdx] = now;
        sheet.getRange(r + 1, 1, 1, lastCol).setValues([values[r]]);
        return { ok: true, updated: true, username: username };
      }
    }
  }
  sheet.appendRow([
    'admin-' + Utilities.getUuid().slice(0, 8),
    'ADMIN-0001',
    username.toLowerCase(),
    fullName,
    '',
    '',
    '',
    'admin',
    passwordHash,
    'Administrator',
    today,
    '2099-12-31',
    'Active',
    now,
    now,
  ]);
  return { ok: true, created: true, username: username };
}

function resolveOrCreateSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var savedId = props.getProperty('SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (err) {
      Logger.log('Spreadsheet tersimpan tidak ditemukan, mencoba active spreadsheet.');
    }
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  return SpreadsheetApp.create('Autosmart Member Hub — Database');
}

function ensureSheetWithHeaders_(ss, sheetName, expectedHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  var lastCol = sheet.getLastColumn();
  if (sheet.getLastRow() === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
  } else {
    var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });
    for (var c = 0; c < expectedHeaders.length; c++) {
      if (existingHeaders.indexOf(expectedHeaders[c]) === -1) {
        var targetCol = sheet.getLastColumn() + 1;
        sheet.getRange(1, targetCol).setValue(expectedHeaders[c]);
      }
    }
  }

  var headerRange = sheet.getRange(1, 1, 1, expectedHeaders.length);
  headerRange
    .setBackground('#35373B')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);

  // Format kolom sensitif string (phone, memberId, tanggal) sebagai plain text agar nol awal tidak hilang
  if (sheetName === 'users' || sheetName === 'member_cards' || sheetName === 'settings') {
    var maxRows = Math.max(sheet.getMaxRows() - 1, 1);
    sheet.getRange(2, 1, maxRows, expectedHeaders.length).setNumberFormat('@');
  }
  return sheet;
}

function seedInitialSettings_(ss) {
  var sheet = ss.getSheetByName('settings');
  if (sheet.getLastRow() > 1) return;
  var now = new Date().toISOString();
  sheet.appendRow([
    'global',
    'AUTOSMART MEMBER HUB',
    'Digital Membership Portal',
    'Portal digital terpadu anggota Autosmart Education Service untuk mengakses perpustakaan sumber belajar, platform unggulan, dan kartu identitas anggota resmi.',
    'AUTOSMART EDUCATION SERVICE',
    'Reg. DEPDIKNAS NO. : 421.9/06/3503/420.304/2004',
    '/assets/aistudio/Logo_Autosmart_468a5895.jpg',
    '#5DB9EA',
    '#ED1F25',
    'classic-sky',
    true,
    true,
    12,
    now,
  ]);
}

function seedInitialCategories_(ss) {
  var sheet = ss.getSheetByName('categories');
  if (sheet.getLastRow() > 1) return;
  var categories = [
    ['cat-education', 'Education', 'Modul ajar, LMS, dan materi pembelajaran resmi Autosmart.', 'GraduationCap', 1, true],
    ['cat-digital-tools', 'Digital Tools', 'Perangkat produktivitas digital dan utilitas belajar harian.', 'Wrench', 2, true],
    ['cat-ai', 'Artificial Intelligence', 'Platform kecerdasan buatan untuk riset, coding, dan kreasi.', 'Sparkles', 3, true],
    ['cat-web-dev', 'Website & Development', 'Environment coding, dokumentasi web, dan repositori proyek.', 'Code2', 4, true],
    ['cat-productivity', 'Productivity', 'Manajemen catatan, kolaborasi tim, dan alur kerja belajar.', 'Layers', 5, true],
    ['cat-business', 'Business', 'Materi kewirausahaan, manajemen karier, dan operasional.', 'Briefcase', 6, true],
    ['cat-design', 'Design', 'Aset visual, referensi UI/UX, dan perangkat desain grafis.', 'Palette', 7, true],
    ['cat-dokumentasi', 'Dokumentasi', 'Panduan teknis resmi, SOP member, dan arsip dokumen.', 'FileText', 8, true],
    ['cat-internal', 'Internal Autosmart', 'Portal internal layanan siswa, jadwal, dan pengumuman.', 'ShieldCheck', 9, true],
    ['cat-lainnya', 'Lainnya', 'Referensi tambahan pilihan tim kurator Autosmart.', 'FolderOpen', 10, true],
  ];
  sheet.getRange(2, 1, categories.length, categories[0].length).setValues(categories);
}

function seedInitialLibrary_(ss) {
  var sheet = ss.getSheetByName('library');
  if (sheet.getLastRow() > 1) return;
  var now = new Date().toISOString();
  var items = [
    [
      'lib-portal-lms',
      'Autosmart E-Learning Portal',
      'cat-education',
      'https://classroom.google.com',
      'Akses kelas online, silabus terstruktur, tugas mingguan, dan evaluasi belajar resmi Autosmart.',
      'Portal pembelajaran interaktif yang memuat modul teori, latihan praktik terbimbing, serta pengumpulan tugas untuk seluruh peserta program Autosmart Education Service.',
      '',
      'GraduationCap',
      'Official',
      true,
      true,
      1,
      now,
      now,
    ],
    [
      'lib-ai-studio',
      'Gemini AI Learning Lab',
      'cat-ai',
      'https://gemini.google.com',
      'Asisten riset, brainstorming ide proyek, dan pendamping belajar berbasis AI generatif.',
      'Manfaatkan kecerdasan buatan untuk merangkum referensi, berlatih logika pemrograman, dan menyusun kerangka presentasi dengan panduan prompt dari mentor Autosmart.',
      '',
      'Sparkles',
      'Recommended',
      true,
      true,
      2,
      now,
      now,
    ],
    [
      'lib-colab',
      'Google Colab Workspace',
      'cat-web-dev',
      'https://colab.research.google.com',
      'Notebook Python cloud siap pakai untuk praktik pemrograman dan pengolahan data tanpa instalasi.',
      'Lingkungan komputasi interaktif berbasis browser yang digunakan dalam kelas pemrograman, analisis data, dan eksperimen kecerdasan buatan bagi seluruh member.',
      '',
      'Code2',
      'Member Only',
      true,
      true,
      3,
      now,
      now,
    ],
    [
      'lib-figma',
      'Figma Design Studio',
      'cat-design',
      'https://www.figma.com',
      'Ruang kolaborasi desain antarmuka, wireframe, dan prototipe proyek kreatif siswa.',
      'Platform desain berbasis web untuk membuat tata letak UI/UX, presentasi visual, dan prototipe interaktif bersama mentor maupun kelompok belajar.',
      '',
      'Palette',
      'Recommended',
      true,
      false,
      4,
      now,
      now,
    ],
    [
      'lib-drive-archive',
      'Bank Modul & Silabus Autosmart',
      'cat-dokumentasi',
      'https://drive.google.com',
      'Kumpulan e-book, lembar kerja, panduan instalasi software, dan rekaman materi kelas.',
      'Repositori dokumen terkurasi yang berisi panduan belajar lengkap, template proyek, serta arsip sertifikasi untuk menunjang kelancaran studi member.',
      '',
      'FileText',
      'Official',
      true,
      false,
      5,
      now,
      now,
    ],
    [
      'lib-notion-tracker',
      'Member Study Planner',
      'cat-productivity',
      'https://www.notion.so',
      'Template pelacak progres mingguan, target sertifikasi, dan catatan belajar pribadi.',
      'Alat bantu produktivitas untuk mencatat pencapaian modul, menyusun jadwal belajar mandiri, dan mengelola portofolio tugas selama masa keanggotaan aktif.',
      '',
      'Layers',
      'New',
      true,
      false,
      6,
      now,
      now,
    ],
  ];
  sheet.getRange(2, 1, items.length, items[0].length).setValues(items);
}
