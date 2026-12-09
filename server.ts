import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  decodePortalGateToken,
  hashPassword,
  signPortalGateToken,
  signSessionToken,
  timingSafeMatch,
  verifyPassword,
  verifyPortalGateToken,
  verifySessionToken,
} from './server/auth.ts';
import {
  db,
  ensureMemberCardForUser,
  getAllMemberCardBundles,
  getOrCreateSessionSecret,
  getRecentActivities,
  getSettings,
  getStoredAdminPortalLockEnabled,
  getStoredAdminPortalPasscodeHash,
  getStoredAdminPortalPinHash,
  getStoredGasWebAppUrl,
  logActivity,
  mapCategoryRow,
  mapLibraryRow,
  sanitizeUser,
  setStoredAdminPortalLockEnabled,
  setStoredAdminPortalPasscodeHash,
  setStoredAdminPortalPinHash,
  setStoredGasWebAppUrl,
  uploadsDir,
  type DbUserRow,
} from './server/db.ts';
import type { AdminStats, MemberStatus, UserProfile } from './src/types.ts';
import {
  addMonthsToIsoDate,
  isValidGasWebAppUrl,
  isValidHttpUrl,
  normalizeMemberId,
  normalizeUsername,
  OFFICIAL_LOGO_PATH,
} from './src/utils/domain.ts';
import {
  forwardRequestToGas,
  maskGasWebAppUrl,
  resolveGasActionFromRoute,
} from './src/utils/gasRoutes.ts';

interface AuthedRequest extends Request {
  authUser?: UserProfile;
}

const SESSION_SECRET = getOrCreateSessionSecret();
const app = express();

app.use(express.json({ limit: '4mb' }));

// Safe upload serving with strict path traversal confinement
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const filename = path.basename(req.params.filename || '');
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    res.status(400).json({ error: 'Nama file tidak valid.' });
    return;
  }
  const resolved = path.resolve(uploadsDir, filename);
  if (!resolved.startsWith(uploadsDir + path.sep)) {
    res.status(403).json({ error: 'Akses file ditolak.' });
    return;
  }
  if (!fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File tidak ditemukan.' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token, SESSION_SECRET);
  if (!payload) {
    res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
    return;
  }
  const userRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(payload.uid) as DbUserRow | undefined;
  if (!userRow) {
    res.status(401).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  if (userRow.status !== 'Active') {
    res.status(403).json({
      error: `Akun Anda berstatus ${userRow.status}. Silakan hubungi Admin Autosmart.`,
    });
    return;
  }
  req.authUser = sanitizeUser(userRow);
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      res.status(403).json({ error: 'Akses ditolak. Hanya Admin yang diizinkan.' });
      return;
    }
    next();
  });
}

function isAdminSetupNeeded(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'")
    .get() as { count: number };
  return row.count === 0;
}

function syncEnvDefaultAdmin(): void {
  if (!isAdminSetupNeeded()) return;
  const rawUsername = process.env.ADMIN_DEFAULT_USERNAME?.trim() ?? '';
  const rawPassword = process.env.ADMIN_DEFAULT_PASSWORD ?? '';
  if (!rawUsername || rawPassword.length < 6) return;

  const username = normalizeUsername(rawUsername);
  if (username.length < 3) return;

  const now = new Date().toISOString();
  const joinDate = now.slice(0, 10);
  const passwordHash = hashPassword(rawPassword);

  const uid = `usr-${crypto.randomUUID()}`;
  db.prepare(`
    INSERT INTO users (
      uid, memberId, username, passwordHash, fullName, email, phone, photoURL,
      role, memberCategory, joinDate, expiryDate, status, createdAt, updatedAt
    ) VALUES (?, 'ADMIN-0001', ?, ?, ?, '', '', '', 'admin', 'Administrator', ?, '', 'Active', ?, ?)
  `).run(uid, username, passwordHash, rawUsername, joinDate, now, now);

  const createdRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow;
  ensureMemberCardForUser(sanitizeUser(createdRow));
}

function seedInitialPortalSecurityFromEnv(): void {
  const initialPasscode = process.env.ADMIN_PORTAL_INITIAL_PASSCODE?.trim() ?? '';
  const initialPin = process.env.ADMIN_PORTAL_INITIAL_PIN?.trim() ?? '';

  if (initialPasscode && !getStoredAdminPortalPasscodeHash()) {
    setStoredAdminPortalPasscodeHash(hashPassword(initialPasscode));
  }
  if (/^\d{6}$/.test(initialPin) && !getStoredAdminPortalPinHash()) {
    setStoredAdminPortalPinHash(hashPassword(initialPin));
  }
  if ((initialPasscode || /^\d{6}$/.test(initialPin)) && getStoredAdminPortalLockEnabled() === null) {
    setStoredAdminPortalLockEnabled(true);
  }
}

syncEnvDefaultAdmin();
seedInitialPortalSecurityFromEnv();

function getActiveServerGasConfig(): {
  url: string;
  source: 'env' | 'server-db' | 'none';
} {
  const envUrl = (process.env.GAS_WEB_APP_URL || process.env.VITE_GAS_WEB_APP_URL || '').trim();
  if (envUrl && isValidGasWebAppUrl(envUrl)) {
    return { url: envUrl, source: 'env' };
  }
  const dbUrl = getStoredGasWebAppUrl();
  if (dbUrl && isValidGasWebAppUrl(dbUrl)) {
    return { url: dbUrl, source: 'server-db' };
  }
  return { url: '', source: 'none' };
}

async function requireLocalOrGasAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan login kembali.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const activeGas = getActiveServerGasConfig();

  if (activeGas.url) {
    const meRes = await forwardRequestToGas({ gasUrl: activeGas.url, action: 'me', token });
    if (meRes.status !== 200) {
      res.status(meRes.status).json(meRes.body);
      return;
    }
    const gasUser = meRes.body.user as UserProfile | undefined;
    if (!gasUser || gasUser.role !== 'admin') {
      res.status(403).json({ error: 'Akses ditolak. Hanya Admin yang diizinkan.' });
      return;
    }
    req.authUser = gasUser;
    next();
    return;
  }

  // Try local SQLite session first
  const localPayload = verifySessionToken(token, SESSION_SECRET);
  if (localPayload) {
    const userRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(localPayload.uid) as
      | DbUserRow
      | undefined;
    if (userRow && userRow.status === 'Active' && userRow.role === 'admin') {
      req.authUser = sanitizeUser(userRow);
      next();
      return;
    }
  }

  // If Admin is currently authenticated via gas-direct (browser localStorage), verify token against candidate GAS URL
  const candidateGasUrl =
    typeof (req.body as Record<string, unknown> | undefined)?.gasUrl === 'string'
      ? String((req.body as Record<string, unknown>).gasUrl).trim()
      : '';
  if (candidateGasUrl && isValidGasWebAppUrl(candidateGasUrl)) {
    const meRes = await forwardRequestToGas({ gasUrl: candidateGasUrl, action: 'me', token });
    if (meRes.status === 200) {
      const gasUser = meRes.body.user as UserProfile | undefined;
      if (gasUser && gasUser.role === 'admin') {
        req.authUser = gasUser;
        next();
        return;
      }
      res.status(403).json({ error: 'Akses ditolak. Hanya Admin yang diizinkan.' });
      return;
    }
  }

  res.status(401).json({ error: 'Sesi telah berakhir. Silakan login kembali.' });
}

// Health & Server GAS Configuration
app.get('/api/health', (_req: Request, res: Response) => {
  const activeGas = getActiveServerGasConfig();
  const gate = getPortalPasscodeConfig();
  res.json({
    status: 'ok',
    runtime: 'node',
    gasConfigured: Boolean(activeGas.url),
    gasSource: activeGas.source,
    adminPortalPasscodeRequired: gate.passcodeRequired,
    adminPortalPinRequired: gate.pinRequired,
    canClaimPortalPasscode: false,
  });
});

app.get('/api/admin/gas-config', requireLocalOrGasAdmin, (_req: AuthedRequest, res: Response) => {
  const activeGas = getActiveServerGasConfig();
  res.json({
    configured: Boolean(activeGas.url),
    mode: activeGas.source,
    source:
      activeGas.source === 'env'
        ? 'server-env'
        : activeGas.source === 'server-db'
        ? 'server-db'
        : 'none',
    maskedUrl: maskGasWebAppUrl(activeGas.url),
  });
});

app.put('/api/admin/gas-config', requireLocalOrGasAdmin, (req: AuthedRequest, res: Response) => {
  const activeGas = getActiveServerGasConfig();
  if (activeGas.source === 'env') {
    res.status(400).json({
      error: 'URL GAS dikunci oleh Environment Variable server (GAS_WEB_APP_URL).',
    });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawUrl = typeof body.gasUrl === 'string' ? body.gasUrl.trim() : '';
  if (!isValidGasWebAppUrl(rawUrl)) {
    res.status(400).json({
      error:
        'URL Web App Google Apps Script tidak valid. Gunakan URL HTTPS resmi dari script.google.com.',
    });
    return;
  }
  setStoredGasWebAppUrl(rawUrl);
  res.json({
    configured: true,
    mode: 'server-db',
    source: 'server-db',
    maskedUrl: maskGasWebAppUrl(rawUrl),
  });
});

app.delete('/api/admin/gas-config', requireLocalOrGasAdmin, (_req: AuthedRequest, res: Response) => {
  const activeGas = getActiveServerGasConfig();
  if (activeGas.source === 'env') {
    res.status(400).json({
      error: 'URL GAS berasal dari Environment Variable server dan tidak dapat dihapus dari UI.',
    });
    return;
  }
  setStoredGasWebAppUrl('');
  res.json({
    configured: false,
    mode: 'none',
    source: 'none',
    maskedUrl: '',
  });
});

app.post('/api/admin/gas-test', requireLocalOrGasAdmin, async (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const targetUrl = typeof body.gasUrl === 'string' ? body.gasUrl.trim() : '';
  if (!isValidGasWebAppUrl(targetUrl)) {
    res.status(400).json({
      error:
        'Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).',
    });
    return;
  }
  const header = req.headers.authorization;
  const token =
    typeof header === 'string' && header.startsWith('Bearer ')
      ? header.slice('Bearer '.length).trim()
      : '';
  const testResult = await forwardRequestToGas({
    gasUrl: targetUrl,
    action: 'test_connection',
    token,
  });
  res.status(testResult.status).json(testResult.body);
});

interface PortalSecurityState {
  enabled: boolean;
  active: boolean;
  required: boolean;
  passcodeRequired: boolean;
  pinRequired: boolean;
  hasPasscode: boolean;
  hasPin: boolean;
  passcodeLockedByEnv: boolean;
  pinLockedByEnv: boolean;
  envPasscode: string;
  envPin: string;
  dbPassHash: string;
  dbPinHash: string;
}

function getPortalPasscodeConfig(): PortalSecurityState {
  const envPasscode = process.env.ADMIN_PORTAL_PASSCODE?.trim() ?? '';
  const envPin = process.env.ADMIN_PORTAL_PIN?.trim() ?? '';
  const dbPassHash = getStoredAdminPortalPasscodeHash();
  const dbPinHash = getStoredAdminPortalPinHash();
  const dbEnabled = getStoredAdminPortalLockEnabled();

  const hasPasscode = Boolean(envPasscode || dbPassHash);
  const hasPin = Boolean(envPin || dbPinHash);
  const enabled = dbEnabled === null ? hasPasscode || hasPin : dbEnabled;
  const active = enabled && (hasPasscode || hasPin);

  return {
    enabled,
    active,
    required: active,
    passcodeRequired: active && hasPasscode,
    pinRequired: active && hasPin,
    hasPasscode,
    hasPin,
    passcodeLockedByEnv: Boolean(envPasscode),
    pinLockedByEnv: Boolean(envPin),
    envPasscode,
    envPin,
    dbPassHash,
    dbPinHash,
  };
}

function getPortalGatePayload(req: Request): { exp: number; gasToken?: string } | null {
  const raw = req.headers['x-portal-token'];
  const portalToken = typeof raw === 'string' ? raw.trim() : '';
  if (!portalToken) return null;
  return decodePortalGateToken(portalToken, SESSION_SECRET);
}

function hasValidPortalGateHeader(req: Request): boolean {
  const raw = req.headers['x-portal-token'];
  const portalToken = typeof raw === 'string' ? raw.trim() : '';
  return Boolean(portalToken && verifyPortalGateToken(portalToken, SESSION_SECRET));
}

function isUnknownGasActionError(body: Record<string, unknown> | undefined): boolean {
  const err = typeof body?.error === 'string' ? body.error : '';
  return /action api tidak dikenali/i.test(err);
}

app.post('/api/admin/portal-unlock', async (req: Request, res: Response) => {
  const gate = getPortalPasscodeConfig();
  const activeGas = getActiveServerGasConfig();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  const pin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (gate.passcodeRequired) {
    const passMatched = gate.passcodeLockedByEnv
      ? timingSafeMatch(passcode, gate.envPasscode)
      : verifyPassword(passcode, gate.dbPassHash);
    if (!passMatched) {
      res.status(401).json({ error: 'Password MFA atau Kode PIN keamanan Portal Admin salah.' });
      return;
    }
  }

  if (gate.pinRequired) {
    const pinMatched = gate.pinLockedByEnv
      ? timingSafeMatch(pin, gate.envPin)
      : verifyPassword(pin, gate.dbPinHash);
    if (!pinMatched) {
      res.status(401).json({ error: 'Password MFA atau Kode PIN keamanan Portal Admin salah.' });
      return;
    }
  }

  let gasToken: string | undefined;
  if (activeGas.url) {
    const upstream = await forwardRequestToGas({
      gasUrl: activeGas.url,
      action: 'portal_unlock',
      payload: { passcode, pin },
    });
    if (upstream.status !== 200) {
      if (!isUnknownGasActionError(upstream.body)) {
        res.status(upstream.status).json(upstream.body);
        return;
      }
    } else if (typeof upstream.body.portalToken === 'string') {
      gasToken = upstream.body.portalToken;
    }
  }

  res.json({
    unlocked: true,
    portalToken: signPortalGateToken(SESSION_SECRET, 60 * 60, gasToken),
  });
});

app.get('/api/admin/portal-security', requireLocalOrGasAdmin, async (req: AuthedRequest, res: Response) => {
  const activeGas = getActiveServerGasConfig();
  const gate = getPortalPasscodeConfig();
  let gasNeedsCodeUpdate = false;
  if (activeGas.url) {
    const header = req.headers.authorization;
    const token =
      typeof header === 'string' && header.startsWith('Bearer ')
        ? header.slice('Bearer '.length).trim()
        : '';
    const upstream = await forwardRequestToGas({
      gasUrl: activeGas.url,
      action: 'admin_get_portal_security',
      token,
    });
    if (upstream.status === 200 && upstream.body.security) {
      const gasSec = upstream.body.security as Record<string, unknown>;
      res.json({
        security: {
          enabled: typeof gasSec.enabled === 'boolean' ? gasSec.enabled : gate.enabled,
          hasPasscode: Boolean(gasSec.hasPasscode) || gate.hasPasscode,
          hasPin: Boolean(gasSec.hasPin) || gate.hasPin,
          managedByEnv: gate.passcodeLockedByEnv && gate.pinLockedByEnv,
          passcodeLockedByEnv: gate.passcodeLockedByEnv,
          pinLockedByEnv: gate.pinLockedByEnv,
        },
      });
      return;
    }
    if (upstream.status !== 200 && isUnknownGasActionError(upstream.body)) {
      gasNeedsCodeUpdate = true;
    }
  }

  res.json({
    security: {
      enabled: gate.enabled,
      hasPasscode: gate.hasPasscode,
      hasPin: gate.hasPin,
      managedByEnv: gate.passcodeLockedByEnv && gate.pinLockedByEnv,
      passcodeLockedByEnv: gate.passcodeLockedByEnv,
      pinLockedByEnv: gate.pinLockedByEnv,
    },
    ...(gasNeedsCodeUpdate ? { gasNeedsCodeUpdate: true } : {}),
  });
});

app.put('/api/admin/portal-security', requireLocalOrGasAdmin, async (req: AuthedRequest, res: Response) => {
  const gate = getPortalPasscodeConfig();
  const body = (req.body ?? {}) as Record<string, unknown>;
  const enabled = typeof body.enabled === 'boolean' ? body.enabled : gate.enabled;
  const newPasscode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  const newPin = typeof body.pin === 'string' ? body.pin.trim() : '';

  if (newPasscode && (newPasscode.length < 4 || newPasscode.length > 64)) {
    res.status(400).json({ error: 'Password MFA Portal Admin harus 4-64 karakter.' });
    return;
  }
  if (newPin && !/^\d{6}$/.test(newPin)) {
    res.status(400).json({ error: 'Kode PIN keamanan harus tepat 6 digit angka.' });
    return;
  }
  if (enabled && !newPasscode && !gate.hasPasscode && !newPin && !gate.hasPin) {
    res.status(400).json({ error: 'Atur minimal Password MFA atau Kode PIN 6 digit sebelum mengaktifkan kunci.' });
    return;
  }

  if (newPasscode && !gate.passcodeLockedByEnv) {
    setStoredAdminPortalPasscodeHash(hashPassword(newPasscode));
  }
  if (newPin && !gate.pinLockedByEnv) {
    setStoredAdminPortalPinHash(hashPassword(newPin));
  }
  setStoredAdminPortalLockEnabled(enabled);

  const activeGas = getActiveServerGasConfig();
  let gasNeedsCodeUpdate = false;
  if (activeGas.url) {
    const header = req.headers.authorization;
    const token =
      typeof header === 'string' && header.startsWith('Bearer ')
        ? header.slice('Bearer '.length).trim()
        : '';
    const upstream = await forwardRequestToGas({
      gasUrl: activeGas.url,
      action: 'admin_update_portal_security',
      token,
      payload: {
        enabled,
        ...(newPasscode ? { passcode: newPasscode } : {}),
        ...(newPin ? { pin: newPin } : {}),
      },
    });
    if (upstream.status !== 200 && isUnknownGasActionError(upstream.body)) {
      gasNeedsCodeUpdate = true;
    }
  }

  if (req.authUser && (!activeGas.url || gasNeedsCodeUpdate)) {
    logActivity({
      userId: req.authUser.uid,
      userName: req.authUser.fullName,
      role: 'admin',
      activityType: 'PORTAL_SECURITY',
      description: `Admin memperbarui Kunci Keamanan Ganda Portal Admin (${enabled ? 'Aktif' : 'Nonaktif'}).`,
    });
  }

  const next = getPortalPasscodeConfig();
  res.json({
    security: {
      enabled: next.enabled,
      hasPasscode: next.hasPasscode,
      hasPin: next.hasPin,
      managedByEnv: next.passcodeLockedByEnv && next.pinLockedByEnv,
      passcodeLockedByEnv: next.passcodeLockedByEnv,
      pinLockedByEnv: next.pinLockedByEnv,
    },
    ...(gasNeedsCodeUpdate ? { gasNeedsCodeUpdate: true } : {}),
  });
});

app.post('/api/admin/portal-gas-test', async (req: Request, res: Response) => {
  const gate = getPortalPasscodeConfig();
  if (gate.required && !hasValidPortalGateHeader(req)) {
    res.status(401).json({ error: 'Buka kunci Portal Admin terlebih dahulu.' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const targetUrl = typeof body.gasUrl === 'string' ? body.gasUrl.trim() : '';
  if (!isValidGasWebAppUrl(targetUrl)) {
    res.status(400).json({
      error:
        'Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).',
    });
    return;
  }
  const testResult = await forwardRequestToGas({
    gasUrl: targetUrl,
    action: 'test_connection',
  });
  res.status(testResult.status).json(testResult.body);
});

app.post('/api/admin/portal-gas-url', (req: Request, res: Response) => {
  const gate = getPortalPasscodeConfig();
  if (gate.required && !hasValidPortalGateHeader(req)) {
    res.status(401).json({ error: 'Buka kunci Portal Admin terlebih dahulu.' });
    return;
  }
  const activeGas = getActiveServerGasConfig();
  if (activeGas.source === 'env') {
    res.status(400).json({
      error: 'URL server dikunci oleh Environment Variable GAS_WEB_APP_URL.',
    });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const rawUrl = typeof body.gasUrl === 'string' ? body.gasUrl.trim() : '';
  if (!rawUrl) {
    setStoredGasWebAppUrl('');
    res.json({
      configured: false,
      mode: 'none',
      source: 'none',
      maskedUrl: '',
    });
    return;
  }
  if (!isValidGasWebAppUrl(rawUrl)) {
    res.status(400).json({
      error:
        'URL Web App Google Apps Script tidak valid. Gunakan URL HTTPS resmi dari script.google.com.',
    });
    return;
  }
  setStoredGasWebAppUrl(rawUrl);
  res.json({
    configured: true,
    mode: 'server-db',
    source: 'server-db',
    maskedUrl: maskGasWebAppUrl(rawUrl),
  });
});

// Automatic proxy to Google Apps Script when GAS_WEB_APP_URL is active on server
app.use('/api', async (req: Request, res: Response, next: NextFunction) => {
  const pathname = (req.originalUrl || req.url || '').split('?')[0];
  let portalGatePayload: { exp: number; gasToken?: string } | null = null;
  if (
    req.method === 'POST' &&
    pathname === '/api/auth/login' &&
    (req.body as Record<string, unknown> | undefined)?.portal === 'admin'
  ) {
    const gate = getPortalPasscodeConfig();
    portalGatePayload = getPortalGatePayload(req);
    if (gate.required && !portalGatePayload) {
      res.status(403).json({ error: 'Verifikasi Password MFA dan Kode PIN Portal Admin terlebih dahulu.' });
      return;
    }
  }

  const activeGas = getActiveServerGasConfig();
  if (!activeGas.url) {
    next();
    return;
  }
  const resolved = resolveGasActionFromRoute(
    req.method,
    pathname,
    (req.body ?? {}) as Record<string, unknown>
  );
  if (!resolved) {
    next();
    return;
  }
  if (resolved.action === 'login' && portalGatePayload?.gasToken) {
    resolved.payload = {
      ...resolved.payload,
      portalToken: portalGatePayload.gasToken,
    };
  }
  const header = req.headers.authorization;
  const token =
    typeof header === 'string' && header.startsWith('Bearer ')
      ? header.slice('Bearer '.length).trim()
      : '';
  const upstream = await forwardRequestToGas({
    gasUrl: activeGas.url,
    action: resolved.action,
    token,
    payload: resolved.payload,
  });
  if (resolved.action === 'public_branding' && upstream.status === 200) {
    const gate = getPortalPasscodeConfig();
    res.status(200).json({
      ...upstream.body,
      adminPortalPasscodeRequired:
        gate.passcodeRequired || Boolean(upstream.body.adminPortalPasscodeRequired),
      adminPortalPinRequired: gate.pinRequired || Boolean(upstream.body.adminPortalPinRequired),
      canClaimPortalPasscode: false,
    });
    return;
  }
  res.status(upstream.status).json(upstream.body);
});

app.get('/api/public/branding', (_req: Request, res: Response) => {
  const settings = getSettings();
  const passcodeRequired = Boolean(process.env.ADMIN_SETUP_PASSCODE?.trim());
  const gate = getPortalPasscodeConfig();
  res.json({
    settings,
    needsAdminSetup: isAdminSetupNeeded(),
    passcodeRequired,
    adminPortalPasscodeRequired: gate.passcodeRequired,
    adminPortalPinRequired: gate.pinRequired,
    canClaimPortalPasscode: false,
    backendMode: 'local',
  });
});

// One-time secure Admin first-run bootstrap
app.post('/api/auth/bootstrap-admin', (req: Request, res: Response) => {
  if (!isAdminSetupNeeded()) {
    res.status(409).json({ error: 'Akun Admin utama sudah dikonfigurasi.' });
    return;
  }

  const requiredPasscode = process.env.ADMIN_SETUP_PASSCODE?.trim() ?? '';
  const body = (req.body ?? {}) as Record<string, unknown>;
  const providedPasscode = typeof body.passcode === 'string' ? body.passcode.trim() : '';

  if (requiredPasscode && !timingSafeMatch(providedPasscode, requiredPasscode)) {
    res.status(403).json({ error: 'Kode aktivasi Admin tidak sesuai.' });
    return;
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const username = normalizeUsername(typeof body.username === 'string' ? body.username : '');
  const password = typeof body.password === 'string' ? body.password : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';

  if (fullName.length < 3 || fullName.length > 80) {
    res.status(400).json({ error: 'Nama lengkap Admin minimal 3 karakter.' });
    return;
  }
  if (username.length < 3 || username.length > 32) {
    res.status(400).json({ error: 'Username Admin minimal 3 karakter (huruf, angka, titik, atau strip).' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Password Admin minimal 6 karakter.' });
    return;
  }

  const now = new Date().toISOString();
  const joinDate = now.slice(0, 10);
  const uid = `usr-${crypto.randomUUID()}`;
  const memberId = 'ADMIN-0001';
  const passwordHash = hashPassword(password);

  db.prepare(`
    INSERT INTO users (
      uid, memberId, username, passwordHash, fullName, email, phone, photoURL,
      role, memberCategory, joinDate, expiryDate, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, '', '', 'admin', 'Administrator', ?, '', 'Active', ?, ?)
  `).run(uid, memberId, username, passwordHash, fullName, email, joinDate, now, now);

  const createdRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow;
  const user = sanitizeUser(createdRow);
  ensureMemberCardForUser(user);

  logActivity({
    userId: user.uid,
    userName: user.fullName,
    role: 'admin',
    activityType: 'ADMIN_SETUP',
    description: `Admin utama ${user.fullName} (${user.username}) berhasil diaktivasi.`,
  });

  const token = signSessionToken({ uid: user.uid, role: user.role }, SESSION_SECRET);
  res.status(201).json({ token, user });
});

// Login via Member ID OR Username + Password
app.post('/api/auth/login', (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const identifier = typeof body.identifier === 'string' ? body.identifier.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const portal = body.portal === 'admin' ? 'admin' : 'member';

  if (!identifier || !password) {
    res.status(400).json({ error: 'ID Member / Username dan Password wajib diisi.' });
    return;
  }

  const normalizedUser = identifier.toLowerCase();
  const normalizedId = identifier.toUpperCase();

  const userRow = db
    .prepare('SELECT * FROM users WHERE LOWER(username) = ? OR UPPER(memberId) = ? LIMIT 1')
    .get(normalizedUser, normalizedId) as DbUserRow | undefined;

  if (!userRow || !verifyPassword(password, userRow.passwordHash)) {
    res.status(401).json({ error: 'ID Member / Username atau Password salah.' });
    return;
  }

  if (portal === 'admin' && userRow.role !== 'admin') {
    res.status(403).json({
      error: 'Akses ditolak: Portal ini khusus Administrator Autosmart. Gunakan portal login Member.',
    });
    return;
  }

  if (portal !== 'admin' && userRow.role === 'admin') {
    res.status(403).json({
      error: 'Akun Administrator hanya dapat masuk melalui Portal Admin yang terproteksi MFA & PIN.',
    });
    return;
  }

  if (userRow.status !== 'Active') {
    const label = userRow.status === 'Suspended' ? 'Ditangguhkan (Suspended)' : 'Nonaktif (Inactive)';
    res.status(403).json({
      error: `Akses ditolak: Status keanggotaan Anda saat ini ${label}. Silakan hubungi Admin Autosmart.`,
    });
    return;
  }

  const user = sanitizeUser(userRow);
  ensureMemberCardForUser(user);

  logActivity({
    userId: user.uid,
    userName: user.fullName,
    role: user.role,
    activityType: user.role === 'admin' ? 'ADMIN_LOGIN' : 'MEMBER_LOGIN',
    description: `${user.role === 'admin' ? 'Admin' : 'Member'} ${user.fullName} (${user.memberId}) masuk ke portal.`,
  });

  const token = signSessionToken({ uid: user.uid, role: user.role }, SESSION_SECRET);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({
    user: req.authUser,
    settings: getSettings(),
  });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';

  if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter dan password lama wajib diisi.' });
    return;
  }

  const userRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(req.authUser!.uid) as DbUserRow | undefined;
  if (!userRow || !verifyPassword(currentPassword, userRow.passwordHash)) {
    res.status(401).json({ error: 'Password saat ini tidak sesuai.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE uid = ?').run(
    hashPassword(newPassword),
    now,
    req.authUser!.uid
  );

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: req.authUser!.role,
    activityType: 'PASSWORD_CHANGED',
    description: `${req.authUser!.fullName} memperbarui kata sandi akun.`,
  });

  res.json({ success: true });
});

// Safe image upload (PNG/JPG/WEBP only, max 2MB)
app.post('/api/upload', requireAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Format gambar harus PNG, JPG, atau WEBP.' });
    return;
  }

  const mime = match[1];
  const base64 = match[2];
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Ukuran gambar maksimal 2 MB.' });
    return;
  }

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const filename = `${crypto.randomUUID()}.${ext}`;
  const targetPath = path.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    res.status(403).json({ error: 'Lokasi penyimpanan tidak valid.' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);
  res.status(201).json({ url: `/uploads/${filename}` });
});

// Member endpoints
app.put('/api/member/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 32) : req.authUser!.phone;
  const email = typeof body.email === 'string' ? body.email.trim().slice(0, 120) : req.authUser!.email;
  let photoURL = req.authUser!.photoURL;

  if (typeof body.photoURL === 'string') {
    const rawPhoto = body.photoURL.trim();
    if (
      rawPhoto === '' ||
      rawPhoto.startsWith('/uploads/') ||
      rawPhoto.startsWith('/assets/') ||
      isValidHttpUrl(rawPhoto)
    ) {
      photoURL = rawPhoto;
    } else {
      res.status(400).json({ error: 'URL foto profil tidak valid.' });
      return;
    }
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET phone = ?, email = ?, photoURL = ?, updatedAt = ? WHERE uid = ?').run(
    phone,
    email,
    photoURL,
    now,
    req.authUser!.uid
  );

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: req.authUser!.role,
    activityType: 'PROFILE_UPDATED',
    description: `${req.authUser!.fullName} memperbarui informasi kontak/foto profil.`,
  });

  const updated = db.prepare('SELECT * FROM users WHERE uid = ?').get(req.authUser!.uid) as unknown as DbUserRow;
  res.json({ user: sanitizeUser(updated) });
});

app.get('/api/member/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
  const categories = (
    db.prepare('SELECT * FROM categories WHERE isActive = 1 ORDER BY sortOrder ASC, categoryName ASC').all() as Record<string, unknown>[]
  ).map(mapCategoryRow);

  const library = (
    db.prepare('SELECT * FROM library WHERE isPublished = 1 ORDER BY isFeatured DESC, sortOrder ASC, createdAt DESC').all() as Record<string, unknown>[]
  ).map(mapLibraryRow);

  const card = ensureMemberCardForUser(req.authUser!);
  const settings = getSettings();

  // Member sees recent library publications and their own account activities
  const activityRows = db
    .prepare(
      "SELECT * FROM activity_logs WHERE activityType IN ('LIBRARY_CREATED', 'LIBRARY_UPDATED', 'SETTINGS_UPDATED') OR userId = ? ORDER BY timestamp DESC LIMIT 15"
    )
    .all(req.authUser!.uid) as Record<string, unknown>[];

  const activities = activityRows.map((r) => ({
    id: String(r.id),
    userId: String(r.userId),
    userName: String(r.userName),
    role: String(r.role),
    activityType: String(r.activityType),
    description: String(r.description),
    timestamp: String(r.timestamp),
  }));

  res.json({
    user: req.authUser,
    categories,
    library,
    card,
    settings,
    activities,
  });
});

app.get('/api/member/card', requireAuth, (req: AuthedRequest, res: Response) => {
  const card = ensureMemberCardForUser(req.authUser!);
  res.json({
    user: req.authUser,
    card,
    settings: getSettings(),
  });
});

// ADMIN ROUTES
app.get('/api/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const users = (db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all() as unknown as DbUserRow[]).map(sanitizeUser);
  const membersOnly = users.filter((u) => u.role === 'member');
  const libraryRows = (db.prepare('SELECT * FROM library ORDER BY createdAt DESC').all() as Record<string, unknown>[]).map(mapLibraryRow);
  const activities = getRecentActivities(25);

  const activeMembers = membersOnly.filter((m) => m.status === 'Active').length;
  const inactiveMembers = membersOnly.filter((m) => m.status !== 'Active').length;
  const suspendedMembers = membersOnly.filter((m) => m.status === 'Suspended').length;

  // Build simple growth buckets from real records (last 6 months)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const nowDate = new Date();
  const memberGrowth: { month: string; count: number }[] = [];
  const libraryGrowth: { month: string; count: number }[] = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth() - i, 1));
    const ym = d.toISOString().slice(0, 7);
    const label = monthNames[d.getUTCMonth()];
    memberGrowth.push({
      month: label,
      count: membersOnly.filter((m) => m.createdAt.slice(0, 7) <= ym).length,
    });
    libraryGrowth.push({
      month: label,
      count: libraryRows.filter((l) => l.createdAt.slice(0, 7) === ym).length,
    });
  }

  const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const loginActivity: { day: string; count: number }[] = [];
  const allLogs = getRecentActivities(200);
  for (let i = 6; i >= 0; i--) {
    const d = new Date(nowDate.getTime() - i * 86400000);
    const ymd = d.toISOString().slice(0, 10);
    loginActivity.push({
      day: dayNames[d.getUTCDay()],
      count: allLogs.filter(
        (l) =>
          (l.activityType === 'MEMBER_LOGIN' || l.activityType === 'ADMIN_LOGIN') &&
          l.timestamp.slice(0, 10) === ymd
      ).length,
    });
  }

  const stats: AdminStats = {
    totalMembers: membersOnly.length,
    activeMembers,
    inactiveMembers,
    suspendedMembers,
    totalLibrary: libraryRows.length,
    publishedLibrary: libraryRows.filter((l) => l.isPublished).length,
    featuredLibrary: libraryRows.filter((l) => l.isFeatured).length,
    recentActivitiesCount: activities.length,
    memberGrowth,
    loginActivity,
    libraryGrowth,
  };

  res.json({
    stats,
    recentMembers: membersOnly.slice(0, 6),
    recentLibrary: libraryRows.slice(0, 5),
    recentActivities: activities.slice(0, 10),
  });
});

app.get('/api/admin/members', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY createdAt DESC').all() as unknown as DbUserRow[];
  res.json({ members: rows.map(sanitizeUser) });
});

app.post('/api/admin/members', requireAdmin, (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const memberId = normalizeMemberId(typeof body.memberId === 'string' ? body.memberId : '');
  const username = normalizeUsername(typeof body.username === 'string' ? body.username : '');
  const initialPassword = typeof body.initialPassword === 'string' ? body.initialPassword : '';
  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const photoURL = typeof body.photoURL === 'string' ? body.photoURL.trim() : '';
  const role = body.role === 'admin' ? 'admin' : 'member';
  const memberCategory = typeof body.memberCategory === 'string' && body.memberCategory.trim() ? body.memberCategory.trim() : 'Reguler';
  const joinDate = typeof body.joinDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.joinDate)
    ? body.joinDate
    : new Date().toISOString().slice(0, 10);
  const settings = getSettings();
  const expiryDate =
    typeof body.expiryDate === 'string'
      ? body.expiryDate.trim()
      : settings.defaultExpiryMonths > 0
      ? addMonthsToIsoDate(joinDate, settings.defaultExpiryMonths)
      : '';
  const status: MemberStatus =
    body.status === 'Inactive' || body.status === 'Suspended' ? body.status : 'Active';

  if (fullName.length < 2 || fullName.length > 100) {
    res.status(400).json({ error: 'Nama lengkap member wajib diisi (2-100 karakter).' });
    return;
  }
  if (memberId.length < 3 || memberId.length > 40) {
    res.status(400).json({ error: 'ID Member tidak valid (minimal 3 karakter alfanumerik).' });
    return;
  }
  if (username.length < 3 || username.length > 40) {
    res.status(400).json({ error: 'Username login minimal 3 karakter.' });
    return;
  }
  if (initialPassword.length < 6 || initialPassword.length > 128) {
    res.status(400).json({ error: 'Password awal minimal 6 karakter.' });
    return;
  }

  const dup = db
    .prepare('SELECT uid FROM users WHERE UPPER(memberId) = ? OR LOWER(username) = ? LIMIT 1')
    .get(memberId, username);
  if (dup) {
    res.status(409).json({ error: 'ID Member atau Username sudah terdaftar. Gunakan ID lain.' });
    return;
  }

  const uid = `usr-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const passwordHash = hashPassword(initialPassword);

  db.prepare(`
    INSERT INTO users (
      uid, memberId, username, passwordHash, fullName, email, phone, photoURL,
      role, memberCategory, joinDate, expiryDate, status, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    uid,
    memberId,
    username,
    passwordHash,
    fullName,
    email,
    phone,
    photoURL,
    role,
    memberCategory,
    joinDate,
    expiryDate,
    status,
    now,
    now
  );

  const created = sanitizeUser(db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as unknown as DbUserRow);
  ensureMemberCardForUser(created);

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'MEMBER_CREATED',
    description: `Admin menambahkan ${role === 'admin' ? 'Admin' : 'Member'} baru: ${fullName} (${memberId}).`,
  });

  res.status(201).json({ member: created });
});

app.put('/api/admin/members/:uid', requireAdmin, (req: AuthedRequest, res: Response) => {
  const targetUid = req.params.uid;
  const existingRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as DbUserRow | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Data member tidak ditemukan.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const fullName = typeof body.fullName === 'string' && body.fullName.trim() ? body.fullName.trim() : existingRow.fullName;
  const memberId = typeof body.memberId === 'string' && body.memberId.trim() ? normalizeMemberId(body.memberId) : existingRow.memberId;
  const username = typeof body.username === 'string' && body.username.trim() ? normalizeUsername(body.username) : existingRow.username;
  const email = typeof body.email === 'string' ? body.email.trim() : existingRow.email;
  const phone = typeof body.phone === 'string' ? body.phone.trim() : existingRow.phone;
  const photoURL = typeof body.photoURL === 'string' ? body.photoURL.trim() : existingRow.photoURL;
  const memberCategory = typeof body.memberCategory === 'string' && body.memberCategory.trim()
    ? body.memberCategory.trim()
    : existingRow.memberCategory;
  const joinDate = typeof body.joinDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.joinDate)
    ? body.joinDate
    : existingRow.joinDate;
  const expiryDate = typeof body.expiryDate === 'string' ? body.expiryDate.trim() : existingRow.expiryDate;
  const status: MemberStatus =
    body.status === 'Active' || body.status === 'Inactive' || body.status === 'Suspended'
      ? body.status
      : (existingRow.status as MemberStatus);
  const role = body.role === 'admin' || body.role === 'member' ? body.role : existingRow.role;

  if (targetUid === req.authUser!.uid && (status !== 'Active' || role !== 'admin')) {
    res.status(400).json({ error: 'Anda tidak dapat menonaktifkan atau menurunkan role akun Anda sendiri.' });
    return;
  }

  const dup = db
    .prepare('SELECT uid FROM users WHERE uid != ? AND (UPPER(memberId) = ? OR LOWER(username) = ?) LIMIT 1')
    .get(targetUid, memberId, username);
  if (dup) {
    res.status(409).json({ error: 'ID Member atau Username sudah dipakai akun lain.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users SET
      memberId = ?, username = ?, fullName = ?, email = ?, phone = ?, photoURL = ?,
      role = ?, memberCategory = ?, joinDate = ?, expiryDate = ?, status = ?, updatedAt = ?
    WHERE uid = ?
  `).run(
    memberId,
    username,
    fullName,
    email,
    phone,
    photoURL,
    role,
    memberCategory,
    joinDate,
    expiryDate,
    status,
    now,
    targetUid
  );

  db.prepare(`
    UPDATE member_cards SET memberId = ?, cardStatus = ?, expiryDate = ?, issueDate = ?, updatedAt = ?
    WHERE userId = ?
  `).run(memberId, status, expiryDate, joinDate, now, targetUid);

  const statusChanged = existingRow.status !== status;
  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: statusChanged ? 'MEMBER_STATUS' : 'MEMBER_UPDATED',
    description: statusChanged
      ? `Status ${fullName} (${memberId}) diubah dari ${existingRow.status} menjadi ${status}.`
      : `Data member ${fullName} (${memberId}) diperbarui oleh Admin.`,
  });

  const updated = sanitizeUser(db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as unknown as DbUserRow);
  res.json({ member: updated });
});

app.post('/api/admin/members/:uid/reset-password', requireAdmin, (req: AuthedRequest, res: Response) => {
  const targetUid = req.params.uid;
  const existingRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as DbUserRow | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Member tidak ditemukan.' });
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET passwordHash = ?, updatedAt = ? WHERE uid = ?').run(
    hashPassword(newPassword),
    now,
    targetUid
  );

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'PASSWORD_RESET',
    description: `Admin mereset password login untuk ${existingRow.fullName} (${existingRow.memberId}).`,
  });

  res.json({ success: true });
});

app.delete('/api/admin/members/:uid', requireAdmin, (req: AuthedRequest, res: Response) => {
  const targetUid = req.params.uid;
  if (targetUid === req.authUser!.uid) {
    res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' });
    return;
  }
  const existingRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(targetUid) as DbUserRow | undefined;
  if (!existingRow) {
    res.status(404).json({ error: 'Member tidak ditemukan.' });
    return;
  }

  db.prepare('DELETE FROM users WHERE uid = ?').run(targetUid);
  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'MEMBER_DELETED',
    description: `Member ${existingRow.fullName} (${existingRow.memberId}) dihapus oleh Admin.`,
  });

  res.json({ success: true });
});

// ADMIN LIBRARY & CATEGORIES
app.get('/api/admin/library', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const categories = (
    db.prepare('SELECT * FROM categories ORDER BY sortOrder ASC, categoryName ASC').all() as Record<string, unknown>[]
  ).map(mapCategoryRow);
  const library = (
    db.prepare('SELECT * FROM library ORDER BY sortOrder ASC, createdAt DESC').all() as Record<string, unknown>[]
  ).map(mapLibraryRow);
  res.json({ library, categories });
});

app.post('/api/admin/library', requireAdmin, (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const categoryId = typeof body.categoryId === 'string' ? body.categoryId.trim() : '';
  const url = typeof body.url === 'string' ? body.url.trim() : '';
  const shortDescription = typeof body.shortDescription === 'string' ? body.shortDescription.trim() : '';
  const fullDescription = typeof body.fullDescription === 'string' ? body.fullDescription.trim() : '';
  const thumbnailURL = typeof body.thumbnailURL === 'string' ? body.thumbnailURL.trim() : '';
  const icon = typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : 'Globe';
  const badge = typeof body.badge === 'string' ? body.badge.trim() : '';
  const isPublished = body.isPublished !== false;
  const isFeatured = Boolean(body.isFeatured);
  const sortOrder = typeof body.sortOrder === 'number' && Number.isFinite(body.sortOrder) ? Math.round(body.sortOrder) : 0;

  if (title.length < 2 || title.length > 120) {
    res.status(400).json({ error: 'Judul platform wajib diisi (2-120 karakter).' });
    return;
  }
  if (!isValidHttpUrl(url)) {
    res.status(400).json({ error: 'URL tujuan tidak valid. Gunakan format https://... atau http://...' });
    return;
  }
  if (!shortDescription) {
    res.status(400).json({ error: 'Deskripsi singkat wajib diisi.' });
    return;
  }

  const id = `lib-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO library (
      id, title, categoryId, url, shortDescription, fullDescription,
      thumbnailURL, icon, badge, isPublished, isFeatured, sortOrder, createdAt, updatedAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    title,
    categoryId || 'cat-other',
    url,
    shortDescription,
    fullDescription || shortDescription,
    thumbnailURL,
    icon,
    badge,
    isPublished ? 1 : 0,
    isFeatured ? 1 : 0,
    sortOrder,
    now,
    now
  );

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'LIBRARY_CREATED',
    description: `Library baru ditambahkan: ${title}${isPublished ? ' (Diterbitkan)' : ' (Draft)'}.`,
  });

  const created = mapLibraryRow(db.prepare('SELECT * FROM library WHERE id = ?').get(id) as Record<string, unknown>);
  res.status(201).json({ item: created });
});

app.put('/api/admin/library/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM library WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Item Library tidak ditemukan.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const title = typeof body.title === 'string' ? body.title.trim() : String(existing.title);
  const categoryId = typeof body.categoryId === 'string' ? body.categoryId.trim() : String(existing.categoryId);
  const url = typeof body.url === 'string' ? body.url.trim() : String(existing.url);
  const shortDescription = typeof body.shortDescription === 'string' ? body.shortDescription.trim() : String(existing.shortDescription);
  const fullDescription = typeof body.fullDescription === 'string' ? body.fullDescription.trim() : String(existing.fullDescription);
  const thumbnailURL = typeof body.thumbnailURL === 'string' ? body.thumbnailURL.trim() : String(existing.thumbnailURL);
  const icon = typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : String(existing.icon);
  const badge = typeof body.badge === 'string' ? body.badge.trim() : String(existing.badge);
  const isPublished = typeof body.isPublished === 'boolean' ? body.isPublished : Boolean(existing.isPublished);
  const isFeatured = typeof body.isFeatured === 'boolean' ? body.isFeatured : Boolean(existing.isFeatured);
  const sortOrder = typeof body.sortOrder === 'number' && Number.isFinite(body.sortOrder)
    ? Math.round(body.sortOrder)
    : Number(existing.sortOrder);

  if (!title || !isValidHttpUrl(url) || !shortDescription) {
    res.status(400).json({ error: 'Judul, URL https/http yang valid, dan deskripsi singkat wajib diisi.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE library SET
      title = ?, categoryId = ?, url = ?, shortDescription = ?, fullDescription = ?,
      thumbnailURL = ?, icon = ?, badge = ?, isPublished = ?, isFeatured = ?, sortOrder = ?, updatedAt = ?
    WHERE id = ?
  `).run(
    title,
    categoryId,
    url,
    shortDescription,
    fullDescription,
    thumbnailURL,
    icon,
    badge,
    isPublished ? 1 : 0,
    isFeatured ? 1 : 0,
    sortOrder,
    now,
    id
  );

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'LIBRARY_UPDATED',
    description: `Library diperbarui: ${title}.`,
  });

  const updated = mapLibraryRow(db.prepare('SELECT * FROM library WHERE id = ?').get(id) as Record<string, unknown>);
  res.json({ item: updated });
});

app.delete('/api/admin/library/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM library WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Item Library tidak ditemukan.' });
    return;
  }

  db.prepare('DELETE FROM library WHERE id = ?').run(id);
  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'LIBRARY_DELETED',
    description: `Library dihapus: ${String(existing.title)}.`,
  });
  res.json({ success: true });
});

app.post('/api/admin/categories', requireAdmin, (req: AuthedRequest, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const categoryName = typeof body.categoryName === 'string' ? body.categoryName.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const icon = typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : 'Layers';
  const sortOrder = typeof body.sortOrder === 'number' ? Math.round(body.sortOrder) : 99;
  const isActive = body.isActive !== false;

  if (categoryName.length < 2 || categoryName.length > 60) {
    res.status(400).json({ error: 'Nama kategori wajib diisi (2-60 karakter).' });
    return;
  }

  const id = `cat-${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO categories (id, categoryName, description, icon, sortOrder, isActive)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, categoryName, description, icon, sortOrder, isActive ? 1 : 0);

  const created = mapCategoryRow(db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown>);
  res.status(201).json({ category: created });
});

app.put('/api/admin/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const categoryName = typeof body.categoryName === 'string' && body.categoryName.trim()
    ? body.categoryName.trim()
    : String(existing.categoryName);
  const description = typeof body.description === 'string' ? body.description.trim() : String(existing.description);
  const icon = typeof body.icon === 'string' && body.icon.trim() ? body.icon.trim() : String(existing.icon);
  const sortOrder = typeof body.sortOrder === 'number' ? Math.round(body.sortOrder) : Number(existing.sortOrder);
  const isActive = typeof body.isActive === 'boolean' ? body.isActive : Boolean(existing.isActive);

  db.prepare(`
    UPDATE categories SET categoryName = ?, description = ?, icon = ?, sortOrder = ?, isActive = ?
    WHERE id = ?
  `).run(categoryName, description, icon, sortOrder, isActive ? 1 : 0, id);

  const updated = mapCategoryRow(db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as Record<string, unknown>);
  res.json({ category: updated });
});

app.delete('/api/admin/categories/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const id = req.params.id;
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ success: true });
});

// ADMIN MEMBER CARDS
app.get('/api/admin/member-cards', requireAdmin, (_req: AuthedRequest, res: Response) => {
  res.json({ cards: getAllMemberCardBundles(), settings: getSettings() });
});

app.put('/api/admin/member-cards/:userId', requireAdmin, (req: AuthedRequest, res: Response) => {
  const userId = req.params.userId;
  const userRow = db.prepare('SELECT * FROM users WHERE uid = ?').get(userId) as DbUserRow | undefined;
  if (!userRow) {
    res.status(404).json({ error: 'Member tidak ditemukan.' });
    return;
  }
  const cleanUser = sanitizeUser(userRow);
  const currentCard = ensureMemberCardForUser(cleanUser);
  const body = (req.body ?? {}) as Record<string, unknown>;

  const templateId =
    body.templateId === 'classic-sky' || body.templateId === 'executive-charcoal' || body.templateId === 'minimal-white'
      ? body.templateId
      : currentCard.templateId;
  const showPhoto = typeof body.showPhoto === 'boolean' ? body.showPhoto : currentCard.showPhoto;
  const showQR = typeof body.showQR === 'boolean' ? body.showQR : currentCard.showQR;
  const cardStatus: MemberStatus =
    body.cardStatus === 'Active' || body.cardStatus === 'Inactive' || body.cardStatus === 'Suspended'
      ? body.cardStatus
      : currentCard.cardStatus;
  const expiryDate = typeof body.expiryDate === 'string' ? body.expiryDate.trim() : currentCard.expiryDate;
  const customNote = typeof body.customNote === 'string' ? body.customNote.trim().slice(0, 120) : currentCard.customNote;
  const memberCategory = typeof body.memberCategory === 'string' && body.memberCategory.trim()
    ? body.memberCategory.trim()
    : cleanUser.memberCategory;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE member_cards SET templateId = ?, showPhoto = ?, showQR = ?, cardStatus = ?, expiryDate = ?, customNote = ?, updatedAt = ?
    WHERE userId = ?
  `).run(templateId, showPhoto ? 1 : 0, showQR ? 1 : 0, cardStatus, expiryDate, customNote, now, userId);

  // Sync user status / category / expiry unless user is current admin trying to disable self
  if (!(userId === req.authUser!.uid && cardStatus !== 'Active')) {
    db.prepare('UPDATE users SET status = ?, expiryDate = ?, memberCategory = ?, updatedAt = ? WHERE uid = ?').run(
      cardStatus,
      expiryDate,
      memberCategory,
      now,
      userId
    );
  }

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'CARD_UPDATED',
    description: `Konfigurasi Member Card ${cleanUser.fullName} (${cleanUser.memberId}) diperbarui.`,
  });

  const updatedUser = sanitizeUser(db.prepare('SELECT * FROM users WHERE uid = ?').get(userId) as unknown as DbUserRow);
  const updatedCard = ensureMemberCardForUser(updatedUser);
  res.json({ bundle: { user: updatedUser, card: updatedCard } });
});

// ADMIN ACTIVITIES & SETTINGS
app.get('/api/admin/activities', requireAdmin, (_req: AuthedRequest, res: Response) => {
  res.json({ activities: getRecentActivities(150) });
});

app.get('/api/admin/settings', requireAdmin, (_req: AuthedRequest, res: Response) => {
  res.json({ settings: getSettings() });
});

app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
  const current = getSettings();
  const body = (req.body ?? {}) as Record<string, unknown>;

  const appName = typeof body.appName === 'string' && body.appName.trim() ? body.appName.trim().slice(0, 80) : current.appName;
  const subtitle = typeof body.subtitle === 'string' && body.subtitle.trim() ? body.subtitle.trim().slice(0, 120) : current.subtitle;
  const portalDescription = typeof body.portalDescription === 'string'
    ? body.portalDescription.trim().slice(0, 500)
    : current.portalDescription;
  const brandName = typeof body.brandName === 'string' && body.brandName.trim()
    ? body.brandName.trim().slice(0, 80)
    : current.brandName;
  const registrationNote = typeof body.registrationNote === 'string'
    ? body.registrationNote.trim().slice(0, 140)
    : current.registrationNote;
  const logoURL =
    typeof body.logoURL === 'string' && body.logoURL.trim()
      ? body.logoURL.trim()
      : OFFICIAL_LOGO_PATH;
  const primaryColor =
    typeof body.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.primaryColor)
      ? body.primaryColor
      : current.primaryColor;
  const accentColor =
    typeof body.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.accentColor)
      ? body.accentColor
      : current.accentColor;
  const defaultCardTemplate =
    body.defaultCardTemplate === 'classic-sky' ||
    body.defaultCardTemplate === 'executive-charcoal' ||
    body.defaultCardTemplate === 'minimal-white'
      ? body.defaultCardTemplate
      : current.defaultCardTemplate;
  const defaultShowQR = typeof body.defaultShowQR === 'boolean' ? body.defaultShowQR : current.defaultShowQR;
  const defaultShowPhoto = typeof body.defaultShowPhoto === 'boolean' ? body.defaultShowPhoto : current.defaultShowPhoto;
  const defaultExpiryMonths =
    typeof body.defaultExpiryMonths === 'number' && Number.isFinite(body.defaultExpiryMonths)
      ? Math.max(0, Math.min(120, Math.round(body.defaultExpiryMonths)))
      : current.defaultExpiryMonths;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE settings SET
      appName = ?, subtitle = ?, portalDescription = ?, brandName = ?, registrationNote = ?,
      logoURL = ?, primaryColor = ?, accentColor = ?, defaultCardTemplate = ?,
      defaultShowQR = ?, defaultShowPhoto = ?, defaultExpiryMonths = ?, updatedAt = ?
    WHERE id = 'global'
  `).run(
    appName,
    subtitle,
    portalDescription,
    brandName,
    registrationNote,
    logoURL,
    primaryColor,
    accentColor,
    defaultCardTemplate,
    defaultShowQR ? 1 : 0,
    defaultShowPhoto ? 1 : 0,
    defaultExpiryMonths,
    now
  );

  logActivity({
    userId: req.authUser!.uid,
    userName: req.authUser!.fullName,
    role: 'admin',
    activityType: 'SETTINGS_UPDATED',
    description: 'Pengaturan aplikasi & branding Autosmart Member Hub diperbarui.',
  });

  res.json({ settings: getSettings() });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      plugins: [
        {
          name: 'disable-vite-hmr-websocket',
          enforce: 'post',
          transform(code: string, id: string) {
            if (id.replace(/\\/g, '/').endsWith('/vite/dist/client/client.mjs')) {
              return {
                code: code.replace(
                  /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
                  'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
                ),
                map: null,
              };
            }
          },
        },
      ],
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`AUTOSMART MEMBER HUB listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
