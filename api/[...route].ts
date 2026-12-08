import type { IncomingMessage, ServerResponse } from 'node:http';
import { isValidGasWebAppUrl } from '../src/utils/domain';
import {
  forwardRequestToGas,
  maskGasWebAppUrl,
  resolveGasActionFromRoute,
} from '../src/utils/gasRoutes';

type VercelLikeRequest = IncomingMessage & {
  body?: unknown;
  query?: Record<string, string | string[]>;
};

const MAX_BODY_BYTES = 4 * 1024 * 1024;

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

  if (method === 'GET' && pathname === '/api/health') {
    sendJson(res, 200, {
      status: 'ok',
      runtime: 'vercel',
      gasConfigured: hasValidGasUrl,
    });
    return;
  }

  if (!hasValidGasUrl) {
    sendJson(res, 503, {
      error: 'Layanan autentikasi belum terhubung. Silakan hubungi Administrator.',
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

  const token = getBearerToken(req);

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
  sendJson(res, upstream.status, upstream.body);
}
