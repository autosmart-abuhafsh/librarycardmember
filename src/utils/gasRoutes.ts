import { isValidGasWebAppUrl } from './domain.ts';

export interface ResolvedGasAction {
  action: string;
  payload: Record<string, unknown>;
}

export interface GasForwardResponse {
  status: number;
  body: Record<string, unknown>;
}

export function maskGasWebAppUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split('/');
    // Mask long deployment ID inside /macros/s/<id>/exec
    const sIdx = segments.indexOf('s');
    if (sIdx !== -1 && segments[sIdx + 1] && segments[sIdx + 1].length > 12) {
      const id = segments[sIdx + 1];
      segments[sIdx + 1] = `${id.slice(0, 6)}...${id.slice(-4)}`;
    }
    return `${parsed.origin}${segments.join('/')}`;
  } catch {
    return '';
  }
}

export function resolveGasActionFromRoute(
  method: string,
  pathname: string,
  body: Record<string, unknown> = {}
): ResolvedGasAction | null {
  const cleanMethod = method.trim().toUpperCase();
  const cleanPath = pathname.trim().replace(/\/+$/, '') || '/';

  if (cleanMethod === 'GET' && cleanPath === '/api/public/branding') {
    return { action: 'public_branding', payload: {} };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/auth/bootstrap-admin') {
    return { action: 'bootstrap_admin', payload: body };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/auth/login') {
    return { action: 'login', payload: body };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/auth/me') {
    return { action: 'me', payload: {} };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/auth/change-password') {
    return { action: 'change_password', payload: body };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/upload') {
    return { action: 'upload_image', payload: body };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/member/dashboard') {
    return { action: 'member_dashboard', payload: {} };
  }
  if (cleanMethod === 'PUT' && cleanPath === '/api/member/profile') {
    return { action: 'member_update_profile', payload: body };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/member/card') {
    return { action: 'member_card', payload: {} };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/admin/overview') {
    return { action: 'admin_overview', payload: {} };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/admin/members') {
    return { action: 'admin_list_members', payload: {} };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/admin/members') {
    return { action: 'admin_create_member', payload: body };
  }

  const resetPwdMatch = cleanPath.match(/^\/api\/admin\/members\/([^/]+)\/reset-password$/);
  if (cleanMethod === 'POST' && resetPwdMatch) {
    return {
      action: 'admin_reset_password',
      payload: { ...body, uid: decodeURIComponent(resetPwdMatch[1]) },
    };
  }

  const memberMatch = cleanPath.match(/^\/api\/admin\/members\/([^/]+)$/);
  if (memberMatch) {
    const uid = decodeURIComponent(memberMatch[1]);
    if (cleanMethod === 'PUT') {
      return { action: 'admin_update_member', payload: { ...body, uid } };
    }
    if (cleanMethod === 'DELETE') {
      return { action: 'admin_delete_member', payload: { uid } };
    }
  }

  if (cleanMethod === 'GET' && cleanPath === '/api/admin/library') {
    return { action: 'admin_list_library', payload: {} };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/admin/library') {
    return { action: 'admin_create_library', payload: body };
  }

  const libraryMatch = cleanPath.match(/^\/api\/admin\/library\/([^/]+)$/);
  if (libraryMatch) {
    const id = decodeURIComponent(libraryMatch[1]);
    if (cleanMethod === 'PUT') {
      return { action: 'admin_update_library', payload: { ...body, id } };
    }
    if (cleanMethod === 'DELETE') {
      return { action: 'admin_delete_library', payload: { id } };
    }
  }

  if (cleanMethod === 'POST' && cleanPath === '/api/admin/categories') {
    return { action: 'admin_create_category', payload: body };
  }

  const categoryMatch = cleanPath.match(/^\/api\/admin\/categories\/([^/]+)$/);
  if (categoryMatch) {
    const id = decodeURIComponent(categoryMatch[1]);
    if (cleanMethod === 'PUT') {
      return { action: 'admin_update_category', payload: { ...body, id } };
    }
    if (cleanMethod === 'DELETE') {
      return { action: 'admin_delete_category', payload: { id } };
    }
  }

  if (cleanMethod === 'GET' && cleanPath === '/api/admin/member-cards') {
    return { action: 'admin_list_cards', payload: {} };
  }

  const cardMatch = cleanPath.match(/^\/api\/admin\/member-cards\/([^/]+)$/);
  if (cleanMethod === 'PUT' && cardMatch) {
    return {
      action: 'admin_update_card',
      payload: { ...body, userId: decodeURIComponent(cardMatch[1]) },
    };
  }

  if (cleanMethod === 'GET' && cleanPath === '/api/admin/activities') {
    return { action: 'admin_list_activities', payload: {} };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/admin/settings') {
    return { action: 'admin_get_settings', payload: {} };
  }
  if (cleanMethod === 'PUT' && cleanPath === '/api/admin/settings') {
    return { action: 'admin_update_settings', payload: body };
  }
  if (cleanMethod === 'POST' && cleanPath === '/api/admin/portal-unlock') {
    return { action: 'portal_unlock', payload: body };
  }
  if (cleanMethod === 'GET' && cleanPath === '/api/admin/portal-security') {
    return { action: 'admin_get_portal_security', payload: {} };
  }
  if (cleanMethod === 'PUT' && cleanPath === '/api/admin/portal-security') {
    return { action: 'admin_update_portal_security', payload: body };
  }

  return null;
}

export async function forwardRequestToGas(params: {
  gasUrl: string;
  action: string;
  token?: string;
  payload?: Record<string, unknown>;
  fetchImpl?: typeof fetch;
}): Promise<GasForwardResponse> {
  const { gasUrl, action, token = '', payload = {}, fetchImpl = fetch } = params;

  if (!isValidGasWebAppUrl(gasUrl)) {
    return {
      status: 503,
      body: { error: 'Layanan autentikasi belum terhubung. Silakan hubungi Administrator.' },
    };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetchImpl(gasUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({
        action,
        token,
        payload,
      }),
      redirect: 'follow',
    });
  } catch {
    return {
      status: 502,
      body: { error: 'Koneksi ke server database Google Apps Script gagal. Coba beberapa saat lagi.' },
    };
  }

  if (!upstreamRes.ok) {
    return {
      status: 502,
      body: {
        error: `Server database merespons status ${upstreamRes.status}. Periksa deployment Web App GAS.`,
      },
    };
  }

  const text = await upstreamRes.text();
  let envelope: {
    ok?: boolean;
    status?: number;
    data?: Record<string, unknown>;
    error?: string;
  };
  try {
    envelope = JSON.parse(text) as typeof envelope;
  } catch {
    return {
      status: 502,
      body: {
        error:
          'Respons server Google Apps Script tidak valid (bukan JSON). Pastikan akses Web App diatur ke "Anyone".',
      },
    };
  }

  if (envelope.ok === false) {
    const status =
      typeof envelope.status === 'number' && envelope.status >= 400 && envelope.status < 600
        ? envelope.status
        : 500;
    return {
      status,
      body: {
        error: envelope.error || `Permintaan gagal (${status}).`,
      },
    };
  }

  const data = (envelope.data && typeof envelope.data === 'object' ? envelope.data : envelope) as Record<
    string,
    unknown
  >;

  if (action === 'public_branding') {
    return {
      status: 200,
      body: {
        ...data,
        backendMode: 'gas-proxy',
      },
    };
  }

  return {
    status: 200,
    body: data,
  };
}
