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

let memoryToken: string | null = null;
let unauthorizedCallback: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setOnUnauthorized(cb: (() => void) | null): void {
  unauthorizedCallback = cb;
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (!res.ok) {
    if (res.status === 401 && memoryToken && unauthorizedCallback) {
      unauthorizedCallback();
    }
    const msg = typeof data.error === 'string' ? data.error : `Permintaan gagal (${res.status}).`;
    throw new Error(msg);
  }
  return data as T;
}

export interface BrandingResponse {
  settings: AppSettings;
  needsAdminSetup: boolean;
  passcodeRequired: boolean;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export const api = {
  getPublicBranding: () => request<BrandingResponse>('/api/public/branding'),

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
    }),

  login: (identifier: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    }),

  me: () => request<{ user: UserProfile; settings: AppSettings }>('/api/auth/me'),

  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ success: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  uploadImage: (dataUrl: string) =>
    request<{ url: string }>('/api/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),

  // Member endpoints
  getMemberDashboard: () =>
    request<{
      user: UserProfile;
      categories: CategoryItem[];
      library: LibraryItem[];
      card: MemberCardConfig;
      settings: AppSettings;
      activities: ActivityLog[];
    }>('/api/member/dashboard'),

  updateMemberProfile: (payload: { phone: string; email: string; photoURL: string }) =>
    request<{ user: UserProfile }>('/api/member/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getMemberCard: () =>
    request<{ user: UserProfile; card: MemberCardConfig; settings: AppSettings }>('/api/member/card'),

  // Admin endpoints
  getAdminOverview: () =>
    request<{
      stats: AdminStats;
      recentMembers: UserProfile[];
      recentLibrary: LibraryItem[];
      recentActivities: ActivityLog[];
    }>('/api/admin/overview'),

  getAdminMembers: () => request<{ members: UserProfile[] }>('/api/admin/members'),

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
    }),

  updateMember: (uid: string, payload: Partial<UserProfile>) =>
    request<{ member: UserProfile }>(`/api/admin/members/${uid}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  resetMemberPassword: (uid: string, newPassword: string) =>
    request<{ success: boolean }>(`/api/admin/members/${uid}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),

  deleteMember: (uid: string) =>
    request<{ success: boolean }>(`/api/admin/members/${uid}`, {
      method: 'DELETE',
    }),

  getAdminLibrary: () =>
    request<{ library: LibraryItem[]; categories: CategoryItem[] }>('/api/admin/library'),

  createLibrary: (payload: Omit<LibraryItem, 'id' | 'createdAt' | 'updatedAt'>) =>
    request<{ item: LibraryItem }>('/api/admin/library', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLibrary: (id: string, payload: Partial<LibraryItem>) =>
    request<{ item: LibraryItem }>(`/api/admin/library/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteLibrary: (id: string) =>
    request<{ success: boolean }>(`/api/admin/library/${id}`, {
      method: 'DELETE',
    }),

  createCategory: (payload: Omit<CategoryItem, 'id'>) =>
    request<{ category: CategoryItem }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateCategory: (id: string, payload: Partial<CategoryItem>) =>
    request<{ category: CategoryItem }>(`/api/admin/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteCategory: (id: string) =>
    request<{ success: boolean }>(`/api/admin/categories/${id}`, {
      method: 'DELETE',
    }),

  getAdminMemberCards: () =>
    request<{ cards: MemberCardBundle[]; settings: AppSettings }>('/api/admin/member-cards'),

  updateAdminMemberCard: (
    userId: string,
    payload: Partial<MemberCardConfig> & { memberCategory?: string }
  ) =>
    request<{ bundle: MemberCardBundle }>(`/api/admin/member-cards/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getAdminActivities: () => request<{ activities: ActivityLog[] }>('/api/admin/activities'),

  getAdminSettings: () => request<{ settings: AppSettings }>('/api/admin/settings'),

  updateAdminSettings: (payload: Partial<AppSettings>) =>
    request<{ settings: AppSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
