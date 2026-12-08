import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

type VercelLikeRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[]>;
};

const MAX_BODY_BYTES = 4 * 1024 * 1024;
const TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7;

function isValidGasWebAppUrl(rawUrl: string): boolean {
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

function maskGasWebAppUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const segments = parsed.pathname.split('/');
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

function resolveGasActionFromRoute(
  method: string,
  pathname: string,
  body: Record<string, unknown> = {}
): { action: string; payload: Record<string, unknown> } | null {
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

  return null;
}

async function forwardRequestToGas(params: {
  gasUrl: string;
  action: string;
  token?: string;
  payload?: Record<string, unknown>;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { gasUrl, action, token = '', payload = {} } = params;

  if (!isValidGasWebAppUrl(gasUrl)) {
    return {
      status: 503,
      body: { error: 'Layanan autentikasi belum terhubung. Silakan hubungi Administrator.' },
    };
  }

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(gasUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify({ action, token, payload }),
      redirect: 'follow',
    });
  } catch {
    return {
      status: 502,
      body: {
        error: 'Koneksi ke server database Google Apps Script gagal. Coba beberapa saat lagi.',
      },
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

  return { status: 200, body: data };
}

function sendJson(res: ServerResponse, status: number, data: Record<string, unknown>): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function getBearerToken(req: VercelLikeRequest): string {
  const header = req.headers.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }
  return '';
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getPortalGateSecret(passcode: string): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  return crypto.createHash('sha256').update(`portal-gate:${passcode}`).digest('hex');
}

function signPortalGateToken(passcode: string): string {
  const payload = {
    purpose: 'portal-gate',
    exp: Math.floor(Date.now() / 1000) + 60 * 60,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getPortalGateSecret(passcode))
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyPortalGateToken(token: string, passcode: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;
  const expectedSig = crypto
    .createHmac('sha256', getPortalGateSecret(passcode))
    .update(encoded)
    .digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      purpose?: string;
      exp?: number;
    };
    return (
      parsed.purpose === 'portal-gate' &&
      typeof parsed.exp === 'number' &&
      parsed.exp >= Math.floor(Date.now() / 1000)
    );
  } catch {
    return false;
  }
}

function hasValidPortalGateHeader(req: VercelLikeRequest, envPasscode: string): boolean {
  if (!envPasscode) return true;
  const raw = req.headers['x-portal-token'];
  const portalToken = typeof raw === 'string' ? raw.trim() : '';
  return Boolean(portalToken && verifyPortalGateToken(portalToken, envPasscode));
}

function getEnvAdminCredentials(): { username: string; password: string; secret: string } | null {
  const username = (process.env.ADMIN_DEFAULT_USERNAME || '').trim().toLowerCase();
  const password = process.env.ADMIN_DEFAULT_PASSWORD || '';
  if (!username || password.length < 6) return null;
  const secret =
    process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
      ? process.env.SESSION_SECRET
      : crypto.createHash('sha256').update(`${username}:${password}`).digest('hex');
  return { username, password, secret };
}

function signEnvAdminToken(uid: string, secret: string): string {
  const payload = {
    uid,
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyEnvAdminToken(token: string, secret: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return false;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

async function readJsonBody(req: VercelLikeRequest): Promise<Record<string, unknown>> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      if (!req.body.trim()) return {};
      const parsed = JSON.parse(req.body) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    }
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return req.body as Record<string, unknown>;
    }
    if (Buffer.isBuffer(req.body)) {
      const text = req.body.toString('utf8').trim();
      if (!text) return {};
      const parsed = JSON.parse(text) as unknown;
      return typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : {};
    }
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Ukuran permintaan terlalu besar.'));
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw) as unknown;
        resolve(
          typeof parsed === 'object' && parsed !== null
            ? (parsed as Record<string, unknown>)
            : {}
        );
      } catch {
        reject(new Error('Format JSON tidak valid.'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

async function verifyAdminViaGas(
  gasUrl: string,
  token: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!token) {
    return { ok: false, status: 401, error: 'Sesi tidak valid. Silakan login kembali.' };
  }
  const meRes = await forwardRequestToGas({ gasUrl, action: 'me', token });
  if (meRes.status !== 200) {
    return {
      ok: false,
      status: meRes.status,
      error:
        typeof meRes.body.error === 'string'
          ? meRes.body.error
          : 'Sesi tidak valid. Silakan login kembali.',
    };
  }
  const user = meRes.body.user as { role?: unknown } | undefined;
  if (!user || user.role !== 'admin') {
    return {
      ok: false,
      status: 403,
      error: 'Akses ditolak. Hanya Admin yang diizinkan.',
    };
  }
  return { ok: true };
}

export default async function handler(
  req: VercelLikeRequest,
  res: ServerResponse
): Promise<void> {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  let pathname = '/';
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    sendJson(res, 400, { error: 'URL permintaan tidak valid.' });
    return;
  }

  const configuredGasUrl = (
    process.env.GAS_WEB_APP_URL ||
    process.env.VITE_GAS_WEB_APP_URL ||
    ''
  ).trim();
  const hasValidGasUrl = isValidGasWebAppUrl(configuredGasUrl);
  const envPortalPasscode = (process.env.ADMIN_PORTAL_PASSCODE || '').trim();
  const portalPasscodeRequired = Boolean(envPortalPasscode);

  if (method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      runtime: 'vercel',
      gasConfigured: hasValidGasUrl,
      adminPortalPasscodeRequired: portalPasscodeRequired,
    });
    return;
  }

  let body: Record<string, unknown> = {};
  if (method !== 'GET' && method !== 'HEAD') {
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, {
        error: err instanceof Error ? err.message : 'Format JSON tidak valid.',
      });
      return;
    }
  }

  if (method === 'POST' && pathname === '/api/admin/portal-unlock') {
    if (!envPortalPasscode) {
      sendJson(res, 400, { error: 'Password akses Portal Admin belum diatur di server.' });
      return;
    }
    const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
    if (!timingSafeEqualStr(passcode, envPortalPasscode)) {
      sendJson(res, 401, { error: 'Password akses Portal Admin salah.' });
      return;
    }
    sendJson(res, 200, {
      unlocked: true,
      portalToken: signPortalGateToken(envPortalPasscode),
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/portal-gas-test') {
    if (portalPasscodeRequired && !hasValidPortalGateHeader(req, envPortalPasscode)) {
      sendJson(res, 401, { error: 'Buka kunci Portal Admin terlebih dahulu.' });
      return;
    }
    const targetUrl = typeof body.gasUrl === 'string' ? body.gasUrl.trim() : '';
    if (!isValidGasWebAppUrl(targetUrl)) {
      sendJson(res, 400, {
        error:
          'Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).',
      });
      return;
    }
    const testResult = await forwardRequestToGas({
      gasUrl: targetUrl,
      action: 'test_connection',
    });
    sendJson(res, testResult.status, testResult.body);
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/portal-gas-url') {
    if (portalPasscodeRequired && !hasValidPortalGateHeader(req, envPortalPasscode)) {
      sendJson(res, 401, { error: 'Buka kunci Portal Admin terlebih dahulu.' });
      return;
    }
    sendJson(res, 200, {
      configured: hasValidGasUrl,
      mode: hasValidGasUrl ? 'env' : 'browser-only',
      source: hasValidGasUrl ? 'vercel-env' : 'browser-only',
      maskedUrl: maskGasWebAppUrl(configuredGasUrl),
    });
    return;
  }

  if (
    method === 'POST' &&
    pathname === '/api/auth/login' &&
    body.portal === 'admin' &&
    portalPasscodeRequired &&
    !hasValidPortalGateHeader(req, envPortalPasscode)
  ) {
    sendJson(res, 403, { error: 'Verifikasi password akses Portal Admin terlebih dahulu.' });
    return;
  }

  const token = getBearerToken(req);

  if (!hasValidGasUrl) {
    if (method === 'GET' && pathname === '/api/public/branding') {
      sendJson(res, 200, {
        settings: null,
        needsAdminSetup: false,
        passcodeRequired: false,
        adminPortalPasscodeRequired: portalPasscodeRequired,
        canClaimPortalPasscode: false,
        backendMode: 'unconfigured',
      });
      return;
    }

    const envAdmin = getEnvAdminCredentials();
    if (envAdmin && method === 'POST' && pathname === '/api/auth/login') {
      const identifier = typeof body.identifier === 'string' ? body.identifier.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (
        (identifier === envAdmin.username || identifier === 'admin-0001') &&
        timingSafeEqualStr(password, envAdmin.password)
      ) {
        const now = new Date().toISOString();
        const adminUser = {
          uid: 'env-admin-0001',
          memberId: 'ADMIN-0001',
          username: envAdmin.username,
          fullName: envAdmin.username.charAt(0).toUpperCase() + envAdmin.username.slice(1),
          email: '',
          phone: '',
          photoURL: '',
          role: 'admin',
          memberCategory: 'Administrator',
          joinDate: now.slice(0, 10),
          expiryDate: '',
          status: 'Active',
          createdAt: now,
          updatedAt: now,
        };
        sendJson(res, 200, {
          token: signEnvAdminToken(adminUser.uid, envAdmin.secret),
          user: adminUser,
        });
        return;
      }
      sendJson(res, 401, { error: 'ID Member / Username atau Password salah.' });
      return;
    }

    if (envAdmin && token && verifyEnvAdminToken(token, envAdmin.secret) && pathname === '/api/admin/gas-config') {
      if (method === 'GET') {
        sendJson(res, 200, {
          configured: false,
          mode: 'none',
          source: 'none',
          maskedUrl: '',
        });
        return;
      }
    }

    sendJson(res, 503, {
      error: 'Layanan autentikasi belum terhubung. Silakan hubungi Administrator.',
    });
    return;
  }

  if (pathname === '/api/admin/gas-config') {
    const auth = await verifyAdminViaGas(configuredGasUrl, token);
    if (!auth.ok) {
      sendJson(res, auth.status, { error: auth.error });
      return;
    }

    if (method === 'GET') {
      sendJson(res, 200, {
        configured: true,
        mode: 'env',
        source: 'vercel-env',
        maskedUrl: maskGasWebAppUrl(configuredGasUrl),
      });
      return;
    }

    sendJson(res, 400, {
      error:
        'Pada deployment Vercel.app, URL Web App Google Apps Script diatur melalui Environment Variable GAS_WEB_APP_URL di Dashboard Vercel lalu Redeploy.',
    });
    return;
  }

  if (method === 'POST' && pathname === '/api/admin/gas-test') {
    const auth = await verifyAdminViaGas(configuredGasUrl, token);
    if (!auth.ok) {
      sendJson(res, auth.status, { error: auth.error });
      return;
    }
    const targetUrl = typeof body.gasUrl === 'string' ? body.gasUrl.trim() : '';
    if (!isValidGasWebAppUrl(targetUrl)) {
      sendJson(res, 400, {
        error:
          'Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).',
      });
      return;
    }
    const testResult = await forwardRequestToGas({
      gasUrl: targetUrl,
      action: 'test_connection',
      token,
    });
    sendJson(res, testResult.status, testResult.body);
    return;
  }

  const resolved = resolveGasActionFromRoute(method, pathname, body);
  if (!resolved) {
    sendJson(res, 404, { error: 'Endpoint API tidak ditemukan.' });
    return;
  }

  const upstream = await forwardRequestToGas({
    gasUrl: configuredGasUrl,
    action: resolved.action,
    token,
    payload: resolved.payload,
  });
  if (resolved.action === 'public_branding' && upstream.status === 200) {
    sendJson(res, 200, {
      ...upstream.body,
      adminPortalPasscodeRequired: portalPasscodeRequired,
      canClaimPortalPasscode: false,
    });
    return;
  }
  sendJson(res, upstream.status, upstream.body);
}
