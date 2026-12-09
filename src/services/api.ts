import type {
  ActivityLog,
  AdminStats,
  AppSettings,
  CategoryItem,
  LibraryItem,
  MemberCardBundle,
  MemberCardConfig,
  UserProfile,
} from '../types';
import { isValidGasWebAppUrl } from '../utils/domain';

export type BackendMode = 'local' | 'gas-proxy' | 'gas-direct';

const GAS_URL_STORAGE_KEY = 'autosmart_gas_url';

let memoryToken: string | null = null;
let portalGateToken: string | null = null;
let unauthorizedCallback: (() => void) | null = null;
let detectedServerBackendMode: 'local' | 'gas-proxy' | 'unconfigured' | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setPortalGateToken(token: string | null): void {
  portalGateToken = token;
}

export function getPortalGateToken(): string | null {
  return portalGateToken;
}

export function setOnUnauthorized(cb: (() => void) | null): void {
  unauthorizedCallback = cb;
}

export function getEnvGasWebAppUrl(): string {
  try {
    const envVal = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_GAS_WEB_APP_URL;
    return typeof envVal === 'string' ? envVal.trim() : '';
  } catch {
    return '';
  }
}

export function getGasWebAppUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(GAS_URL_STORAGE_KEY)?.trim() || '';
      if (saved && isValidGasWebAppUrl(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
  }
  const envUrl = getEnvGasWebAppUrl();
  return envUrl && isValidGasWebAppUrl(envUrl) ? envUrl : '';
}

export function setGasWebAppUrl(rawUrl: string): void {
  if (typeof window === 'undefined') return;
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    window.localStorage.removeItem(GAS_URL_STORAGE_KEY);
    return;
  }
  if (!isValidGasWebAppUrl(trimmed)) {
    throw new Error(
      'URL Web App Google Apps Script tidak valid. Gunakan URL HTTPS resmi dari script.google.com.'
    );
  }
  window.localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
}

export function getActiveBackendMode(): BackendMode {
  if (getGasWebAppUrl()) return 'gas-direct';
  if (detectedServerBackendMode === 'gas-proxy') return 'gas-proxy';
  return 'local';
}

export function isGasModeActive(): boolean {
  return getActiveBackendMode() !== 'local';
}

export interface GasTestResult {
  connected: boolean;
  spreadsheetId: string;
  spreadsheetName: string;
  sheets: { name: string; rows: number }[];
  timestamp: string;
}

async function callGas<T>(
  gasUrl: string,
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const res = await fetch(gasUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      action,
      token: memoryToken,
      payload,
    }),
  });

  if (!res.ok) {
    throw new Error(`Permintaan Google Apps Script gagal (${res.status}).`);
  }

  const envelope = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    status?: number;
    data?: T;
    error?: string;
  };

  if (envelope.ok === false) {
    if (envelope.status === 401 && memoryToken && unauthorizedCallback) {
      unauthorizedCallback();
    }
    throw new Error(envelope.error || `Permintaan GAS gagal (${envelope.status ?? 500}).`);
  }

  return (envelope.data ?? envelope) as T;
}

export async function testGasConnection(rawUrl: string): Promise<GasTestResult> {
  const trimmed = rawUrl.trim();
  if (!isValidGasWebAppUrl(trimmed)) {
    throw new Error('Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).');
  }
  return callGas<GasTestResult>(trimmed, 'test_connection');
}

async function compressDataUrlForSheets(dataUrl: string): Promise<string> {
  if (dataUrl.length <= 36000 || typeof document === 'undefined') {
    return dataUrl;
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 320;
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(64, Math.round(img.width * ratio));
      const h = Math.max(64, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const compressed = canvas.toDataURL('image/jpeg', 0.72);
      resolve(compressed);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function request<T>(
  url: string,
  options: RequestInit & {
    gasAction?: string;
    gasPayload?: Record<string, unknown>;
    skipUnauthorizedLogout?: boolean;
  } = {}
): Promise<T> {
  const gasUrl = getGasWebAppUrl();
  if (gasUrl && options.gasAction) {
    return callGas<T>(gasUrl, options.gasAction, options.gasPayload ?? {});
  }

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (portalGateToken) {
    headers.set('X-Portal-Token', portalGateToken);
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(
      'Layanan autentikasi belum terhubung. Silakan hubungi Administrator.'
    );
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok) {
    if (res.status === 401 && !options.skipUnauthorizedLogout && memoryToken && unauthorizedCallback) {
      unauthorizedCallback();
    }
    const msg = typeof data.error === 'string' ? data.error : `Permintaan gagal (${res.status}).`;
    throw new Error(msg);
  }
  return data as T;
}

export interface BrandingResponse {
  settings: AppSettings | null;
  needsAdminSetup: boolean;
  passcodeRequired: boolean;
  adminPortalPasscodeRequired?: boolean;
  adminPortalPinRequired?: boolean;
  canClaimPortalPasscode?: boolean;
  backendMode?: 'local' | 'gas-proxy' | 'unconfigured';
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface ServerGasConfigResponse {
  configured: boolean;
  mode: 'env' | 'server-db' | 'none';
  source: 'vercel-env' | 'server-env' | 'server-db' | 'none';
  maskedUrl: string;
}

export interface PortalSecurityResponse {
  security: {
    enabled: boolean;
    hasPasscode: boolean;
    hasPin: boolean;
    managedByEnv?: boolean;
    passcodeLockedByEnv?: boolean;
    pinLockedByEnv?: boolean;
  };
  gasNeedsCodeUpdate?: boolean;
}

function isUnknownGasActionError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /action api tidak dikenali/i.test(msg);
}

export const api = {
  getPublicBranding: async () => {
    const localGasUrl = getGasWebAppUrl();
    const healthMeta = localGasUrl
      ? await fetch('/api/health')
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null)
      : null;

    if (
      localGasUrl &&
      healthMeta &&
      typeof healthMeta === 'object' &&
      (healthMeta as { gasConfigured?: boolean }).gasConfigured === true
    ) {
      // Server proxy already manages GAS across all devices; clear redundant browser override
      setGasWebAppUrl('');
    }

    const brandingRes = await request<BrandingResponse>('/api/public/branding', {
      gasAction: 'public_branding',
    });

    if (
      brandingRes.backendMode === 'gas-proxy' ||
      brandingRes.backendMode === 'local' ||
      brandingRes.backendMode === 'unconfigured'
    ) {
      detectedServerBackendMode = brandingRes.backendMode;
    }

    if (healthMeta && typeof healthMeta === 'object') {
      const hm = healthMeta as {
        adminPortalPasscodeRequired?: boolean;
        adminPortalPinRequired?: boolean;
        canClaimPortalPasscode?: boolean;
      };
      if (typeof hm.adminPortalPasscodeRequired === 'boolean') {
        brandingRes.adminPortalPasscodeRequired =
          Boolean(brandingRes.adminPortalPasscodeRequired) || hm.adminPortalPasscodeRequired;
      }
      if (typeof hm.adminPortalPinRequired === 'boolean') {
        brandingRes.adminPortalPinRequired =
          Boolean(brandingRes.adminPortalPinRequired) || hm.adminPortalPinRequired;
      }
      if (typeof hm.canClaimPortalPasscode === 'boolean') {
        brandingRes.canClaimPortalPasscode = hm.canClaimPortalPasscode;
      }
    }

    return brandingRes;
  },

  unlockAdminPortal: async (passcode: string, pin = '') => {
    try {
      return await request<{ unlocked: boolean; portalToken: string }>('/api/admin/portal-unlock', {
        method: 'POST',
        body: JSON.stringify({ passcode, pin }),
        gasAction: 'portal_unlock',
        gasPayload: { passcode, pin },
        skipUnauthorizedLogout: true,
      });
    } catch (err) {
      if (getGasWebAppUrl() && isUnknownGasActionError(err)) {
        return request<{ unlocked: boolean; portalToken: string }>('/api/admin/portal-unlock', {
          method: 'POST',
          body: JSON.stringify({ passcode, pin }),
          skipUnauthorizedLogout: true,
        });
      }
      throw err;
    }
  },

  getAdminPortalSecurity: async () => {
    try {
      return await request<PortalSecurityResponse>('/api/admin/portal-security', {
        gasAction: 'admin_get_portal_security',
        skipUnauthorizedLogout: true,
      });
    } catch (err) {
      if (getGasWebAppUrl() && isUnknownGasActionError(err)) {
        const res = await request<PortalSecurityResponse>('/api/admin/portal-security', {
          skipUnauthorizedLogout: true,
        });
        return { ...res, gasNeedsCodeUpdate: true };
      }
      throw err;
    }
  },

  updateAdminPortalSecurity: async (payload: {
    enabled?: boolean;
    passcode?: string;
    pin?: string;
  }) => {
    try {
      return await request<PortalSecurityResponse>('/api/admin/portal-security', {
        method: 'PUT',
        body: JSON.stringify(payload),
        gasAction: 'admin_update_portal_security',
        gasPayload: payload,
        skipUnauthorizedLogout: true,
      });
    } catch (err) {
      if (getGasWebAppUrl() && isUnknownGasActionError(err)) {
        const res = await request<PortalSecurityResponse>('/api/admin/portal-security', {
          method: 'PUT',
          body: JSON.stringify(payload),
          skipUnauthorizedLogout: true,
        });
        return { ...res, gasNeedsCodeUpdate: true };
      }
      throw err;
    }
  },

  testPortalGasUrl: (gasUrl: string) =>
    request<GasTestResult>('/api/admin/portal-gas-test', {
      method: 'POST',
      body: JSON.stringify({ gasUrl }),
      skipUnauthorizedLogout: true,
    }),

  savePortalGasUrl: (gasUrl: string) =>
    request<{ configured: boolean; mode: string; source: string; maskedUrl: string }>(
      '/api/admin/portal-gas-url',
      {
        method: 'POST',
        body: JSON.stringify({ gasUrl }),
        skipUnauthorizedLogout: true,
      }
    ),

  bootstrapAdmin: (payload: {
    fullName: string;
    username: string;
    password: string;
    email?: string;
    passcode?: string;
  }) =>
    request<AuthResponse>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
      gasAction: 'bootstrap_admin',
      gasPayload: payload,
    }),

  login: (identifier: string, password: string, portal: 'admin' | 'member' = 'member') =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, portal }),
      gasAction: 'login',
      gasPayload: {
        identifier,
        password,
        portal,
        ...(portal === 'admin' && portalGateToken ? { portalToken: portalGateToken } : {}),
      },
    }),

  me: () =>
    request<{ user: UserProfile; settings: AppSettings }>('/api/auth/me', {
      gasAction: 'me',
    }),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ success: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
      gasAction: 'change_password',
      gasPayload: { currentPassword, newPassword },
    }),

  uploadImage: async (dataUrl: string) => {
    if (isGasModeActive()) {
      const compact = await compressDataUrlForSheets(dataUrl);
      return request<{ url: string }>('/api/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl: compact }),
        gasAction: 'upload_image',
        gasPayload: { dataUrl: compact },
      });
    }
    return request<{ url: string }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    });
  },

  // Member endpoints
  getMemberDashboard: () =>
    request<{
      user: UserProfile;
      categories: CategoryItem[];
      library: LibraryItem[];
      card: MemberCardConfig;
      settings: AppSettings;
      activities: ActivityLog[];
    }>('/api/member/dashboard', {
      gasAction: 'member_dashboard',
    }),

  updateMemberProfile: (payload: { phone: string; email: string; photoURL: string }) =>
    request<{ user: UserProfile }>('/api/member/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
      gasAction: 'member_update_profile',
      gasPayload: payload,
    }),

  getMemberCard: () =>
    request<{ user: UserProfile; card: MemberCardConfig; settings: AppSettings }>(
      '/api/member/card',
      {
        gasAction: 'member_card',
      }
    ),

  // Admin endpoints
  getAdminOverview: () =>
    request<{
      stats: AdminStats;
      recentMembers: UserProfile[];
      recentLibrary: LibraryItem[];
      recentActivities: ActivityLog[];
    }>('/api/admin/overview', {
      gasAction: 'admin_overview',
    }),

  getAdminMembers: () =>
    request<{ members: UserProfile[] }>('/api/admin/members', {
      gasAction: 'admin_list_members',
    }),

  createMember: (payload: {
    fullName: string;
    memberId: string;
    username: string;
    initialPassword: string;
    phone?: string;
    email?: string;
    photoURL?: string;
    role?: 'admin' | 'member';
    memberCategory: string;
    joinDate: string;
    expiryDate: string;
    status: 'Active' | 'Inactive' | 'Suspended';
  }) =>
    request<{ member: UserProfile }>('/api/admin/members', {
      method: 'POST',
      body: JSON.stringify(payload),
      gasAction: 'admin_create_member',
      gasPayload: payload,
    }),

  updateMember: (uid: string, payload: Partial<UserProfile>) =>
    request<{ member: UserProfile }>(`/api/admin/members/${uid}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      gasAction: 'admin_update_member',
      gasPayload: { uid, ...payload },
    }),

  resetMemberPassword: (uid: string, newPassword: string) =>
    request<{ success: boolean }>(`/api/admin/members/${uid}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
      gasAction: 'admin_reset_password',
      gasPayload: { uid, newPassword },
    }),

  deleteMember: (uid: string) =>
    request<{ success: boolean }>(`/api/admin/members/${uid}`, {
      method: 'DELETE',
      gasAction: 'admin_delete_member',
      gasPayload: { uid },
    }),

  getAdminLibrary: () =>
    request<{ library: LibraryItem[]; categories: CategoryItem[] }>('/api/admin/library', {
      gasAction: 'admin_list_library',
    }),

  createLibrary: (payload: Omit<LibraryItem, 'id' | 'createdAt' | 'updatedAt'>) =>
    request<{ item: LibraryItem }>('/api/admin/library', {
      method: 'POST',
      body: JSON.stringify(payload),
      gasAction: 'admin_create_library',
      gasPayload: payload,
    }),

  updateLibrary: (id: string, payload: Partial<LibraryItem>) =>
    request<{ item: LibraryItem }>(`/api/admin/library/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      gasAction: 'admin_update_library',
      gasPayload: { id, ...payload },
    }),

  deleteLibrary: (id: string) =>
    request<{ success: boolean }>(`/api/admin/library/${id}`, {
      method: 'DELETE',
      gasAction: 'admin_delete_library',
      gasPayload: { id },
    }),

  createCategory: (payload: Omit<CategoryItem, 'id'>) =>
    request<{ category: CategoryItem }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
      gasAction: 'admin_create_category',
      gasPayload: payload,
    }),

  updateCategory: (id: string, payload: Partial<CategoryItem>) =>
    request<{ category: CategoryItem }>(`/api/admin/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      gasAction: 'admin_update_category',
      gasPayload: { id, ...payload },
    }),

  deleteCategory: (id: string) =>
    request<{ success: boolean }>(`/api/admin/categories/${id}`, {
      method: 'DELETE',
      gasAction: 'admin_delete_category',
      gasPayload: { id },
    }),

  getAdminMemberCards: () =>
    request<{ cards: MemberCardBundle[]; settings: AppSettings }>('/api/admin/member-cards', {
      gasAction: 'admin_list_cards',
    }),

  updateAdminMemberCard: (
    userId: string,
    payload: Partial<MemberCardConfig> & { memberCategory?: string }
  ) =>
    request<{ bundle: MemberCardBundle }>(`/api/admin/member-cards/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
      gasAction: 'admin_update_card',
      gasPayload: { userId, ...payload },
    }),

  getAdminActivities: () =>
    request<{ activities: ActivityLog[] }>('/api/admin/activities', {
      gasAction: 'admin_list_activities',
    }),

  getAdminSettings: () =>
    request<{ settings: AppSettings }>('/api/admin/settings', {
      gasAction: 'admin_get_settings',
    }),

  updateAdminSettings: (payload: Partial<AppSettings>) =>
    request<{ settings: AppSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
      gasAction: 'admin_update_settings',
      gasPayload: payload,
    }),

  getAdminGasConfig: () =>
    request<ServerGasConfigResponse>('/api/admin/gas-config', {
      skipUnauthorizedLogout: true,
    }),

  saveAdminGasConfig: (gasUrl: string) =>
    request<ServerGasConfigResponse>('/api/admin/gas-config', {
      method: 'PUT',
      body: JSON.stringify({ gasUrl }),
      skipUnauthorizedLogout: true,
    }),

  clearAdminGasConfig: () =>
    request<ServerGasConfigResponse>('/api/admin/gas-config', {
      method: 'DELETE',
      skipUnauthorizedLogout: true,
    }),

  testServerGasConnection: (gasUrl: string) =>
    request<GasTestResult>('/api/admin/gas-test', {
      method: 'POST',
      body: JSON.stringify({ gasUrl }),
      skipUnauthorizedLogout: true,
    }),
};
