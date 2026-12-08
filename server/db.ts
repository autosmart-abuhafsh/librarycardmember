import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  ActivityLog,
  AppSettings,
  CardTemplateId,
  CategoryItem,
  LibraryItem,
  MemberCardBundle,
  MemberCardConfig,
  MemberStatus,
  UserProfile,
  UserRole,
} from '../src/types.ts';
import { OFFICIAL_LOGO_PATH } from '../src/utils/domain.ts';

const dataDir = path.resolve(process.cwd(), 'data');
export const uploadsDir = path.resolve(dataDir, 'uploads');

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

const dbPath = path.resolve(dataDir, 'autosmart.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS server_secrets (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    memberId TEXT NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE,
    passwordHash TEXT NOT NULL,
    fullName TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    photoURL TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL CHECK(role IN ('admin', 'member')),
    memberCategory TEXT NOT NULL DEFAULT 'Reguler',
    joinDate TEXT NOT NULL,
    expiryDate TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive', 'Suspended')),
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    categoryName TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'Layers',
    sortOrder INTEGER NOT NULL DEFAULT 0,
    isActive INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS library (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    categoryId TEXT NOT NULL,
    url TEXT NOT NULL,
    shortDescription TEXT NOT NULL,
    fullDescription TEXT NOT NULL DEFAULT '',
    thumbnailURL TEXT NOT NULL DEFAULT '',
    icon TEXT NOT NULL DEFAULT 'Globe',
    badge TEXT NOT NULL DEFAULT '',
    isPublished INTEGER NOT NULL DEFAULT 1,
    isFeatured INTEGER NOT NULL DEFAULT 0,
    sortOrder INTEGER NOT NULL DEFAULT 0,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS member_cards (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL UNIQUE,
    memberId TEXT NOT NULL,
    templateId TEXT NOT NULL DEFAULT 'classic-sky',
    showPhoto INTEGER NOT NULL DEFAULT 1,
    showQR INTEGER NOT NULL DEFAULT 1,
    cardStatus TEXT NOT NULL DEFAULT 'Active',
    issueDate TEXT NOT NULL,
    expiryDate TEXT NOT NULL DEFAULT '',
    customNote TEXT NOT NULL DEFAULT '',
    updatedAt TEXT NOT NULL,
    FOREIGN KEY (userId) REFERENCES users(uid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    userId TEXT NOT NULL,
    userName TEXT NOT NULL,
    role TEXT NOT NULL,
    activityType TEXT NOT NULL,
    description TEXT NOT NULL,
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id TEXT PRIMARY KEY,
    appName TEXT NOT NULL,
    subtitle TEXT NOT NULL,
    portalDescription TEXT NOT NULL,
    brandName TEXT NOT NULL,
    registrationNote TEXT NOT NULL,
    logoURL TEXT NOT NULL,
    primaryColor TEXT NOT NULL,
    accentColor TEXT NOT NULL,
    defaultCardTemplate TEXT NOT NULL,
    defaultShowQR INTEGER NOT NULL DEFAULT 1,
    defaultShowPhoto INTEGER NOT NULL DEFAULT 1,
    defaultExpiryMonths INTEGER NOT NULL DEFAULT 12,
    updatedAt TEXT NOT NULL
  );
`);

export function getOrCreateSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const existing = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('session_hmac_secret') as { value: string } | undefined;
  if (existing?.value) {
    return existing.value;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO server_secrets (key, value) VALUES (?, ?)').run('session_hmac_secret', generated);
  return generated;
}

export function getStoredGasWebAppUrl(): string {
  const row = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('gas_web_app_url') as { value: string } | undefined;
  return row?.value ? row.value.trim() : '';
}

export function setStoredGasWebAppUrl(rawUrl: string): void {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    db.prepare('DELETE FROM server_secrets WHERE key = ?').run('gas_web_app_url');
    return;
  }
  db.prepare(
    'INSERT INTO server_secrets (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run('gas_web_app_url', trimmed);
}

export function getStoredAdminPortalPasscodeHash(): string {
  const row = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('admin_portal_passcode_hash') as { value: string } | undefined;
  return row?.value ? row.value.trim() : '';
}

export function setStoredAdminPortalPasscodeHash(hash: string): void {
  const trimmed = hash.trim();
  if (!trimmed) {
    db.prepare('DELETE FROM server_secrets WHERE key = ?').run('admin_portal_passcode_hash');
    return;
  }
  db.prepare(
    'INSERT INTO server_secrets (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run('admin_portal_passcode_hash', trimmed);
}

export function getStoredAdminPortalPinHash(): string {
  const row = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('admin_portal_pin_hash') as { value: string } | undefined;
  return row?.value ? row.value.trim() : '';
}

export function setStoredAdminPortalPinHash(hash: string): void {
  const trimmed = hash.trim();
  if (!trimmed) {
    db.prepare('DELETE FROM server_secrets WHERE key = ?').run('admin_portal_pin_hash');
    return;
  }
  db.prepare(
    'INSERT INTO server_secrets (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run('admin_portal_pin_hash', trimmed);
}

export function getStoredAdminPortalLockEnabled(): boolean | null {
  const row = db
    .prepare('SELECT value FROM server_secrets WHERE key = ?')
    .get('admin_portal_lock_enabled') as { value: string } | undefined;
  if (!row) return null;
  return row.value === '1';
}

export function setStoredAdminPortalLockEnabled(enabled: boolean): void {
  db.prepare(
    'INSERT INTO server_secrets (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run('admin_portal_lock_enabled', enabled ? '1' : '0');
}

function seedInitialCatalogAndSettings(): void {
  const now = new Date().toISOString();

  const existingSettings = db.prepare('SELECT id FROM settings WHERE id = ?').get('global');
  if (!existingSettings) {
    db.prepare(`
      INSERT INTO settings (
        id, appName, subtitle, portalDescription, brandName, registrationNote,
        logoURL, primaryColor, accentColor, defaultCardTemplate,
        defaultShowQR, defaultShowPhoto, defaultExpiryMonths, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'global',
      'AUTOSMART MEMBER HUB',
      'Digital Membership Portal',
      'Portal digital terpadu anggota Autosmart Education Service untuk mengakses perpustakaan sumber belajar, perangkat digital, platform unggulan, dan kartu identitas anggota resmi.',
      'AUTOSMART EDUCATION SERVICE',
      'Reg. DEPDIKNAS NO. : 421.9/06/3503/420.304/2004',
      OFFICIAL_LOGO_PATH,
      '#5DB9EA',
      '#ED1F25',
      'classic-sky',
      1,
      1,
      12,
      now
    );
  }

  const catCount = (db.prepare('SELECT COUNT(*) as count FROM categories').get() as { count: number }).count;
  if (catCount === 0) {
    const initialCategories: Omit<CategoryItem, 'isActive'>[] = [
      { id: 'cat-education', categoryName: 'Education', description: 'Materi pembelajaran, kursus, dan referensi akademik.', icon: 'BookOpen', sortOrder: 1 },
      { id: 'cat-digital-tools', categoryName: 'Digital Tools', description: 'Perangkat digital pendukung produktivitas belajar.', icon: 'Wrench', sortOrder: 2 },
      { id: 'cat-ai', categoryName: 'Artificial Intelligence', description: 'Platform kecerdasan buatan untuk riset dan otomasi.', icon: 'Bot', sortOrder: 3 },
      { id: 'cat-webdev', categoryName: 'Website & Development', description: 'Sumber daya pemrograman, hosting, dan dokumentasi web.', icon: 'Code2', sortOrder: 4 },
      { id: 'cat-productivity', categoryName: 'Productivity', description: 'Manajemen tugas, catatan, dan kolaborasi tim.', icon: 'CheckSquare', sortOrder: 5 },
      { id: 'cat-business', categoryName: 'Business', description: 'Referensi bisnis, manajemen proyek, dan wirausaha.', icon: 'Briefcase', sortOrder: 6 },
      { id: 'cat-design', categoryName: 'Design', description: 'Alat desain grafis, UI/UX, dan aset presentasi.', icon: 'Palette', sortOrder: 7 },
      { id: 'cat-docs', categoryName: 'Dokumentasi', description: 'Panduan resmi, modul PDF, dan arsip materi.', icon: 'FileText', sortOrder: 8 },
      { id: 'cat-internal', categoryName: 'Internal Autosmart', description: 'Portal khusus operasional dan layanan internal Autosmart.', icon: 'Building2', sortOrder: 9 },
      { id: 'cat-other', categoryName: 'Lainnya', description: 'Tautan referensi tambahan bagi anggota.', icon: 'Layers', sortOrder: 10 },
    ];

    const stmt = db.prepare(`
      INSERT INTO categories (id, categoryName, description, icon, sortOrder, isActive)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    for (const c of initialCategories) {
      stmt.run(c.id, c.categoryName, c.description, c.icon, c.sortOrder);
    }
  }

  const libCount = (db.prepare('SELECT COUNT(*) as count FROM library').get() as { count: number }).count;
  if (libCount === 0) {
    const initialLibrary: Array<{
      id: string;
      title: string;
      categoryId: string;
      url: string;
      shortDescription: string;
      fullDescription: string;
      icon: string;
      badge: string;
      isFeatured: number;
      sortOrder: number;
    }> = [
      {
        id: 'lib-scholar',
        title: 'Google Scholar',
        categoryId: 'cat-education',
        url: 'https://scholar.google.com',
        shortDescription: 'Mesin pencari literatur ilmiah, jurnal akademik, dan referensi riset terpercaya.',
        fullDescription: 'Google Scholar memudahkan anggota Autosmart menelusuri artikel jurnal peer-reviewed, tesis, buku akademik, dan sitasi ilmiah lintas disiplin ilmu secara cepat.',
        icon: 'BookOpen',
        badge: 'Rekomendasi',
        isFeatured: 1,
        sortOrder: 1,
      },
      {
        id: 'lib-notebooklm',
        title: 'NotebookLM Research Workspace',
        categoryId: 'cat-ai',
        url: 'https://notebooklm.google.com',
        shortDescription: 'Asisten riset berbasis AI untuk merangkum modul belajar, PDF, dan materi kuliah.',
        fullDescription: 'Unggah catatan, silabus, atau dokumen PDF untuk dianalisis secara terstruktur, membuat ringkasan belajar, daftar pertanyaan latihan, hingga peta konsep otomatis.',
        icon: 'Bot',
        badge: 'AI Unggulan',
        isFeatured: 1,
        sortOrder: 2,
      },
      {
        id: 'lib-canva',
        title: 'Canva Desain & Presentasi',
        categoryId: 'cat-design',
        url: 'https://www.canva.com',
        shortDescription: 'Platform desain grafis cepat untuk slide presentasi, infografis, dan portofolio.',
        fullDescription: 'Memungkinkan anggota menyusun presentasi kelas, poster edukasi, dan materi visual profesional dengan template siap pakai.',
        icon: 'Palette',
        badge: 'Populer',
        isFeatured: 0,
        sortOrder: 3,
      },
      {
        id: 'lib-mdn',
        title: 'MDN Web Docs',
        categoryId: 'cat-webdev',
        url: 'https://developer.mozilla.org',
        shortDescription: 'Dokumentasi standar HTML, CSS, JavaScript, dan Web API paling lengkap.',
        fullDescription: 'Referensi utama bagi peserta program pengembangan web untuk mempelajari standar modern front-end, aksesibilitas, dan performa aplikasi web.',
        icon: 'Code2',
        badge: 'Referensi Teknis',
        isFeatured: 0,
        sortOrder: 4,
      },
      {
        id: 'lib-notion',
        title: 'Notion Workspace',
        categoryId: 'cat-productivity',
        url: 'https://www.notion.so',
        shortDescription: 'Ruang kerja digital untuk mencatat materi belajar, jadwal tugas, dan basis pengetahuan.',
        fullDescription: 'Gunakan Notion untuk mengorganisasi catatan kelas, pelacakan progres belajar mandiri, serta manajemen proyek kelompok.',
        icon: 'CheckSquare',
        badge: 'Produktivitas',
        isFeatured: 0,
        sortOrder: 5,
      },
      {
        id: 'lib-kemendikbud',
        title: 'Rumah Belajar Kemendikbudristek',
        categoryId: 'cat-docs',
        url: 'https://belajar.kemdikbud.go.id',
        shortDescription: 'Portal sumber belajar resmi nasional berisi modul interaktif dan bank soal.',
        fullDescription: 'Menyediakan sumber belajar digital resmi yang mendukung kurikulum pendidikan nasional untuk pengayaan materi anggota.',
        icon: 'FileText',
        badge: 'Resmi',
        isFeatured: 0,
        sortOrder: 6,
      },
    ];

    const stmt = db.prepare(`
      INSERT INTO library (
        id, title, categoryId, url, shortDescription, fullDescription,
        thumbnailURL, icon, badge, isPublished, isFeatured, sortOrder, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, 1, ?, ?, ?, ?)
    `);
    for (const item of initialLibrary) {
      stmt.run(
        item.id,
        item.title,
        item.categoryId,
        item.url,
        item.shortDescription,
        item.fullDescription,
        item.icon,
        item.badge,
        item.isFeatured,
        item.sortOrder,
        now,
        now
      );
    }
  }
}

seedInitialCatalogAndSettings();

export interface DbUserRow extends UserProfile {
  passwordHash: string;
}

export function sanitizeUser(row: DbUserRow): UserProfile {
  return {
    uid: row.uid,
    memberId: row.memberId,
    username: row.username,
    fullName: row.fullName,
    email: row.email,
    phone: row.phone,
    photoURL: row.photoURL,
    role: row.role as UserRole,
    memberCategory: row.memberCategory,
    joinDate: row.joinDate,
    expiryDate: row.expiryDate,
    status: row.status as MemberStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function getSettings(): AppSettings {
  const row = db.prepare('SELECT * FROM settings WHERE id = ?').get('global') as Record<string, unknown>;
  return {
    id: String(row.id),
    appName: String(row.appName),
    subtitle: String(row.subtitle),
    portalDescription: String(row.portalDescription),
    brandName: String(row.brandName),
    registrationNote: String(row.registrationNote),
    logoURL: String(row.logoURL),
    primaryColor: String(row.primaryColor),
    accentColor: String(row.accentColor),
    defaultCardTemplate: String(row.defaultCardTemplate) as CardTemplateId,
    defaultShowQR: Boolean(row.defaultShowQR),
    defaultShowPhoto: Boolean(row.defaultShowPhoto),
    defaultExpiryMonths: Number(row.defaultExpiryMonths),
    updatedAt: String(row.updatedAt),
  };
}

export function logActivity(params: {
  userId: string;
  userName: string;
  role: UserRole;
  activityType: string;
  description: string;
}): void {
  const id = `act-${crypto.randomUUID()}`;
  const timestamp = new Date().toISOString();
  db.prepare(`
    INSERT INTO activity_logs (id, userId, userName, role, activityType, description, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, params.userId, params.userName, params.role, params.activityType, params.description, timestamp);
}

export function mapCategoryRow(row: Record<string, unknown>): CategoryItem {
  return {
    id: String(row.id),
    categoryName: String(row.categoryName),
    description: String(row.description ?? ''),
    icon: String(row.icon ?? 'Layers'),
    sortOrder: Number(row.sortOrder ?? 0),
    isActive: Boolean(row.isActive),
  };
}

export function mapLibraryRow(row: Record<string, unknown>): LibraryItem {
  return {
    id: String(row.id),
    title: String(row.title),
    categoryId: String(row.categoryId),
    url: String(row.url),
    shortDescription: String(row.shortDescription),
    fullDescription: String(row.fullDescription ?? ''),
    thumbnailURL: String(row.thumbnailURL ?? ''),
    icon: String(row.icon ?? 'Globe'),
    badge: String(row.badge ?? ''),
    isPublished: Boolean(row.isPublished),
    isFeatured: Boolean(row.isFeatured),
    sortOrder: Number(row.sortOrder ?? 0),
    createdAt: String(row.createdAt),
    updatedAt: String(row.updatedAt),
  };
}

export function mapMemberCardRow(row: Record<string, unknown>): MemberCardConfig {
  return {
    id: String(row.id),
    userId: String(row.userId),
    memberId: String(row.memberId),
    templateId: String(row.templateId) as CardTemplateId,
    showPhoto: Boolean(row.showPhoto),
    showQR: Boolean(row.showQR),
    cardStatus: String(row.cardStatus) as MemberStatus,
    issueDate: String(row.issueDate),
    expiryDate: String(row.expiryDate ?? ''),
    customNote: String(row.customNote ?? ''),
    updatedAt: String(row.updatedAt),
  };
}

export function ensureMemberCardForUser(user: UserProfile): MemberCardConfig {
  const existing = db.prepare('SELECT * FROM member_cards WHERE userId = ?').get(user.uid) as Record<string, unknown> | undefined;
  if (existing) {
    return mapMemberCardRow(existing);
  }
  const settings = getSettings();
  const id = `card-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO member_cards (
      id, userId, memberId, templateId, showPhoto, showQR,
      cardStatus, issueDate, expiryDate, customNote, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
  `).run(
    id,
    user.uid,
    user.memberId,
    settings.defaultCardTemplate,
    settings.defaultShowPhoto ? 1 : 0,
    settings.defaultShowQR ? 1 : 0,
    user.status,
    user.joinDate,
    user.expiryDate,
    now
  );
  const created = db.prepare('SELECT * FROM member_cards WHERE id = ?').get(id) as Record<string, unknown>;
  return mapMemberCardRow(created);
}

export function getAllMemberCardBundles(): MemberCardBundle[] {
  const users = db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all() as unknown as DbUserRow[];
  return users.map((u) => {
    const clean = sanitizeUser(u);
    const card = ensureMemberCardForUser(clean);
    return { user: clean, card };
  });
}

export function getRecentActivities(limitCount = 50): ActivityLog[] {
  const rows = db.prepare('SELECT * FROM activity_logs ORDER BY timestamp DESC LIMIT ?').all(limitCount) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.userId),
    userName: String(r.userName),
    role: String(r.role) as UserRole,
    activityType: String(r.activityType),
    description: String(r.description),
    timestamp: String(r.timestamp),
  }));
}
