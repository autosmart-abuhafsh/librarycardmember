import type { LibraryItem, MemberStatus, UserProfile } from '../types.ts';

export const OFFICIAL_LOGO_PATH = '/assets/aistudio/Logo_Autosmart_468a5895.jpg';

export const CR80_MM = {
  width: 85.6,
  height: 54,
} as const;

export const CR80_PX_300DPI = {
  width: 1011,
  height: 638,
} as const;

export const A4_MM = {
  width: 210,
  height: 297,
} as const;

export function isValidHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function isValidGasWebAppUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

export function isAdminPortalPath(pathname: string, search = ''): boolean {
  const cleanPath = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';
  if (cleanPath === '/admin' || cleanPath === '/admin-login') return true;
  if (search) {
    try {
      const params = new URLSearchParams(search);
      if (params.get('portal')?.toLowerCase() === 'admin') return true;
    } catch {
      // Ignore malformed query strings
    }
  }
  return false;
}

export function normalizeUsername(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function normalizeMemberId(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

export function generateNextMemberId(existingIds: string[], year = new Date().getFullYear()): string {
  const prefix = `ASM-${year}-`;
  let maxSeq = 0;
  for (const id of existingIds) {
    if (id.startsWith(prefix)) {
      const suffix = id.slice(prefix.length);
      const parsed = Number.parseInt(suffix, 10);
      if (Number.isFinite(parsed) && parsed > maxSeq) {
        maxSeq = parsed;
      }
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function generateSecureInitialPassword(length = 10): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%';
  const all = upper + lower + digits + symbols;

  const chars: string[] = [
    upper[Math.floor(Math.random() * upper.length)],
    lower[Math.floor(Math.random() * lower.length)],
    digits[Math.floor(Math.random() * digits.length)],
    symbols[Math.floor(Math.random() * symbols.length)],
  ];

  for (let i = chars.length; i < length; i++) {
    chars.push(all[Math.floor(Math.random() * all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  if (months <= 0) return '';
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return '';
  base.setUTCMonth(base.getUTCMonth() + months);
  return base.toISOString().slice(0, 10);
}

export function formatDateId(isoOrTimestamp: string): string {
  if (!isoOrTimestamp) return 'Seumur Hidup';
  const parsed = new Date(isoOrTimestamp);
  if (Number.isNaN(parsed.getTime())) return isoOrTimestamp;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTimeId(isoOrTimestamp: string): string {
  if (!isoOrTimestamp) return '-';
  const parsed = new Date(isoOrTimestamp);
  if (Number.isNaN(parsed.getTime())) return isoOrTimestamp;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export type LibrarySortOption = 'order' | 'newest' | 'az';

export function filterAndSortLibrary(
  items: LibraryItem[],
  options: {
    search?: string;
    categoryId?: string;
    sortBy?: LibrarySortOption;
    onlyPublished?: boolean;
  }
): LibraryItem[] {
  const search = (options.search ?? '').trim().toLowerCase();
  const categoryId = options.categoryId ?? 'all';
  const sortBy = options.sortBy ?? 'order';
  const onlyPublished = options.onlyPublished ?? false;

  const filtered = items.filter((item) => {
    if (onlyPublished && !item.isPublished) return false;
    if (categoryId !== 'all' && item.categoryId !== categoryId) return false;
    if (search) {
      const hay = `${item.title} ${item.shortDescription} ${item.fullDescription} ${item.badge} ${item.url}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (a.isFeatured !== b.isFeatured && sortBy === 'order') {
      return a.isFeatured ? -1 : 1;
    }
    if (sortBy === 'newest') {
      return b.createdAt.localeCompare(a.createdAt);
    }
    if (sortBy === 'az') {
      return a.title.localeCompare(b.title, 'id');
    }
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function filterMembers(
  members: UserProfile[],
  options: {
    search?: string;
    status?: MemberStatus | 'all';
  }
): UserProfile[] {
  const search = (options.search ?? '').trim().toLowerCase();
  const status = options.status ?? 'all';

  return members.filter((m) => {
    if (status !== 'all' && m.status !== status) return false;
    if (search) {
      const hay = `${m.fullName} ${m.memberId} ${m.username} ${m.memberCategory} ${m.email} ${m.phone}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });
}

export interface A4GridPlacement {
  columns: number;
  rows: number;
  cardsPerPage: number;
  positions: { xMm: number; yMm: number }[];
  fitsPage: boolean;
}

export function calculateA4CardGrid(marginMm: number, gapMm: number): A4GridPlacement {
  const safeMargin = Math.max(4, Math.min(25, marginMm));
  const safeGap = Math.max(0, Math.min(20, gapMm));

  const usableW = A4_MM.width - safeMargin * 2;
  const usableH = A4_MM.height - safeMargin * 2;

  const columns = Math.max(1, Math.floor((usableW + safeGap) / (CR80_MM.width + safeGap)));
  const rows = Math.max(1, Math.floor((usableH + safeGap) / (CR80_MM.height + safeGap)));

  const totalGridW = columns * CR80_MM.width + (columns - 1) * safeGap;
  const totalGridH = rows * CR80_MM.height + (rows - 1) * safeGap;

  const startX = (A4_MM.width - totalGridW) / 2;
  const startY = (A4_MM.height - totalGridH) / 2;

  const positions: { xMm: number; yMm: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      positions.push({
        xMm: Number((startX + c * (CR80_MM.width + safeGap)).toFixed(2)),
        yMm: Number((startY + r * (CR80_MM.height + safeGap)).toFixed(2)),
      });
    }
  }

  return {
    columns,
    rows,
    cardsPerPage: columns * rows,
    positions,
    fitsPage: totalGridW <= A4_MM.width && totalGridH <= A4_MM.height,
  };
}

export function buildQrVerificationPayload(user: Pick<UserProfile, 'memberId' | 'fullName' | 'memberCategory' | 'status' | 'expiryDate'>): string {
  return JSON.stringify({
    issuer: 'AUTOSMART EDUCATION SERVICE',
    memberId: user.memberId,
    name: user.fullName,
    category: user.memberCategory,
    status: user.status,
    validUntil: user.expiryDate || 'PERMANENT',
  });
}

export function getMemberCardReadiness(user: Pick<UserProfile, 'fullName' | 'memberId' | 'joinDate'>): {
  ready: boolean;
  missingFields: string[];
} {
  const missingFields: string[] = [];
  if (!user.fullName?.trim()) missingFields.push('Nama Lengkap');
  if (!user.memberId?.trim()) missingFields.push('ID Member');
  if (!user.joinDate?.trim()) missingFields.push('Tanggal Bergabung');
  return {
    ready: missingFields.length === 0,
    missingFields,
  };
}
