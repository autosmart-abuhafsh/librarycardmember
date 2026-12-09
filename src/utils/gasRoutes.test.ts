import test from 'node:test';
import assert from 'node:assert/strict';
import {
  forwardRequestToGas,
  maskGasWebAppUrl,
  resolveGasActionFromRoute,
} from './gasRoutes';

test('resolveGasActionFromRoute maps all REST endpoints to GAS actions accurately', () => {
  assert.deepEqual(resolveGasActionFromRoute('GET', '/api/public/branding'), {
    action: 'public_branding',
    payload: {},
  });

  assert.deepEqual(
    resolveGasActionFromRoute('POST', '/api/auth/login', {
      identifier: 'muhammad',
      password: 'secret',
      portal: 'admin',
    }),
    {
      action: 'login',
      payload: { identifier: 'muhammad', password: 'secret', portal: 'admin' },
    }
  );

  assert.deepEqual(
    resolveGasActionFromRoute('PUT', '/api/admin/members/usr-123', { status: 'Suspended' }),
    {
      action: 'admin_update_member',
      payload: { status: 'Suspended', uid: 'usr-123' },
    }
  );

  assert.deepEqual(
    resolveGasActionFromRoute('POST', '/api/admin/members/usr-123/reset-password', {
      newPassword: 'newpassword123',
    }),
    {
      action: 'admin_reset_password',
      payload: { newPassword: 'newpassword123', uid: 'usr-123' },
    }
  );

  assert.deepEqual(resolveGasActionFromRoute('DELETE', '/api/admin/library/lib-1'), {
    action: 'admin_delete_library',
    payload: { id: 'lib-1' },
  });

  assert.deepEqual(
    resolveGasActionFromRoute('PUT', '/api/admin/member-cards/usr-1', { templateId: 'executive-charcoal' }),
    {
      action: 'admin_update_card',
      payload: { templateId: 'executive-charcoal', userId: 'usr-1' },
    }
  );

  assert.deepEqual(resolveGasActionFromRoute('GET', '/api/admin/portal-security'), {
    action: 'admin_get_portal_security',
    payload: {},
  });

  assert.deepEqual(
    resolveGasActionFromRoute('PUT', '/api/admin/portal-security', { enabled: true, pin: '123456' }),
    {
      action: 'admin_update_portal_security',
      payload: { enabled: true, pin: '123456' },
    }
  );

  assert.equal(resolveGasActionFromRoute('GET', '/api/unknown/route'), null);
});

test('maskGasWebAppUrl conceals full Apps Script deployment ID', () => {
  const masked = maskGasWebAppUrl(
    'https://script.google.com/macros/s/AKfycbzLongSecretDeploymentId12345/exec'
  );
  assert.equal(masked, 'https://script.google.com/macros/s/AKfycb...2345/exec');
  assert.equal(maskGasWebAppUrl(''), '');
});

test('forwardRequestToGas blocks non-GAS URLs against SSRF and unwraps GAS envelopes', async () => {
  const blocked = await forwardRequestToGas({
    gasUrl: 'https://internal.example.local/secret',
    action: 'login',
  });
  assert.equal(blocked.status, 503);

  const okRes = await forwardRequestToGas({
    gasUrl: 'https://script.google.com/macros/s/AKfycb123/exec',
    action: 'public_branding',
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          ok: true,
          status: 200,
          data: { needsAdminSetup: false, passcodeRequired: false, settings: { appName: 'AUTOSMART' } },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch,
  });

  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.backendMode, 'gas-proxy');
  assert.equal(okRes.body.needsAdminSetup, false);

  const errRes = await forwardRequestToGas({
    gasUrl: 'https://script.google.com/macros/s/AKfycb123/exec',
    action: 'login',
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          ok: false,
          status: 401,
          error: 'ID Member / Username atau Password salah.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch,
  });

  assert.equal(errRes.status, 401);
  assert.equal(errRes.body.error, 'ID Member / Username atau Password salah.');
});

test('Vercel serverless handler returns 503 JSON when GAS_WEB_APP_URL is unset and proxies when set', async () => {
  const { default: handler } = await import('../../api/[...route]');
  const { EventEmitter } = await import('node:events');

  const createMockReqRes = (method: string, url: string, bodyObj?: unknown, headers: Record<string, string> = {}) => {
    const req = new EventEmitter() as InstanceType<typeof EventEmitter> & {
      method: string;
      url: string;
      headers: Record<string, string>;
      body?: unknown;
    };
    req.method = method;
    req.url = url;
    req.headers = headers;
    req.body = bodyObj;

    let responseBody = '';
    const responseHeaders: Record<string, string> = {};
    const res = {
      statusCode: 200,
      setHeader(name: string, val: string) {
        responseHeaders[name.toLowerCase()] = val;
      },
      end(chunk?: string) {
        if (chunk) responseBody += chunk;
      },
    };
    return {
      req,
      res,
      getResult: () => ({
        status: res.statusCode,
        headers: responseHeaders,
        json: responseBody ? JSON.parse(responseBody) : null,
      }),
    };
  };

  const prevGas = process.env.GAS_WEB_APP_URL;
  const prevViteGas = process.env.VITE_GAS_WEB_APP_URL;
  const prevPortalPasscode = process.env.ADMIN_PORTAL_PASSCODE;
  const prevPortalPin = process.env.ADMIN_PORTAL_PIN;
  const prevFetch = globalThis.fetch;

  try {
    delete process.env.GAS_WEB_APP_URL;
    delete process.env.VITE_GAS_WEB_APP_URL;
    delete process.env.ADMIN_PORTAL_PASSCODE;
    delete process.env.ADMIN_PORTAL_PIN;

    // 1. Health check without GAS_WEB_APP_URL
    const healthCall = createMockReqRes('GET', '/api/health');
    await handler(healthCall.req as never, healthCall.res as never);
    const healthResult = healthCall.getResult();
    assert.equal(healthResult.status, 200);
    assert.equal(healthResult.json.gasConfigured, false);
    assert.equal(healthResult.json.adminPortalPasscodeRequired, false);
    assert.equal(healthResult.json.adminPortalPinRequired, false);

    // 2. Public branding without GAS_WEB_APP_URL returns clean 200 unconfigured payload
    const unconfiguredBranding = createMockReqRes('GET', '/api/public/branding');
    await handler(unconfiguredBranding.req as never, unconfiguredBranding.res as never);
    const unconfiguredBrandingResult = unconfiguredBranding.getResult();
    assert.equal(unconfiguredBrandingResult.status, 200);
    assert.equal(unconfiguredBrandingResult.json.backendMode, 'unconfigured');

    // 3. Login without GAS_WEB_APP_URL returns clean 503 JSON
    const unconfiguredLogin = createMockReqRes('POST', '/api/auth/login', {
      identifier: 'muhammad',
      password: 'secret',
      portal: 'admin',
    });
    await handler(unconfiguredLogin.req as never, unconfiguredLogin.res as never);
    const unconfiguredResult = unconfiguredLogin.getResult();
    assert.equal(unconfiguredResult.status, 503);
    assert.equal(
      unconfiguredResult.json.error,
      'Layanan autentikasi belum terhubung. Silakan hubungi Administrator.'
    );

    // 4. Login WITH GAS_WEB_APP_URL forwards to GAS and returns Admin session
    process.env.GAS_WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbTestDeploy/exec';
    const capture: { body: Record<string, unknown> | null } = { body: null };
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      capture.body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      if (capture.body.action === 'portal_unlock') {
        return new Response(
          JSON.stringify({
            ok: true,
            status: 200,
            data: { unlocked: true, portalToken: 'gas-portal-tok' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          status: 200,
          data: {
            token: 'gas-token-123',
            user: { uid: 'usr-1', username: 'muhammad', role: 'admin', fullName: 'Muhammad' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as typeof fetch;

    const configuredLogin = createMockReqRes('POST', '/api/auth/login', {
      identifier: 'Muhammad',
      password: 'secret-password',
      portal: 'admin',
    });
    await handler(configuredLogin.req as never, configuredLogin.res as never);
    const configuredResult = configuredLogin.getResult();
    assert.equal(configuredResult.status, 200);
    assert.equal(configuredResult.json.token, 'gas-token-123');
    assert.equal(configuredResult.json.user.role, 'admin');
    assert.deepEqual(capture.body, {
      action: 'login',
      token: '',
      payload: {
        identifier: 'Muhammad',
        password: 'secret-password',
        portal: 'admin',
      },
    });

    // 5. Dual MFA Passcode + Security PIN enforcement
    process.env.ADMIN_PORTAL_PASSCODE = 'test-passcode';
    process.env.ADMIN_PORTAL_PIN = '123456';

    const lockedLogin = createMockReqRes('POST', '/api/auth/login', {
      identifier: 'Muhammad',
      password: 'secret-password',
      portal: 'admin',
    });
    await handler(lockedLogin.req as never, lockedLogin.res as never);
    assert.equal(lockedLogin.getResult().status, 403);

    const wrongPinUnlock = createMockReqRes('POST', '/api/admin/portal-unlock', {
      passcode: 'test-passcode',
      pin: '000000',
    });
    await handler(wrongPinUnlock.req as never, wrongPinUnlock.res as never);
    assert.equal(wrongPinUnlock.getResult().status, 401);

    const goodUnlock = createMockReqRes('POST', '/api/admin/portal-unlock', {
      passcode: 'test-passcode',
      pin: '123456',
    });
    await handler(goodUnlock.req as never, goodUnlock.res as never);
    const unlockResult = goodUnlock.getResult();
    assert.equal(unlockResult.status, 200);
    assert.equal(unlockResult.json.unlocked, true);
    assert.ok(typeof unlockResult.json.portalToken === 'string' && unlockResult.json.portalToken.length > 10);

    const unlockedLogin = createMockReqRes(
      'POST',
      '/api/auth/login',
      {
        identifier: 'Muhammad',
        password: 'secret-password',
        portal: 'admin',
      },
      { 'x-portal-token': String(unlockResult.json.portalToken) }
    );
    await handler(unlockedLogin.req as never, unlockedLogin.res as never);
    assert.equal(unlockedLogin.getResult().status, 200);
    assert.equal((capture.body?.payload as Record<string, unknown> | undefined)?.portalToken, 'gas-portal-tok');

    // 6. Legacy GAS deployment returning 404 "Action API tidak dikenali: portal_unlock" still unlocks after server verification
    globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
      const reqBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
      if (reqBody.action === 'portal_unlock') {
        return new Response(
          JSON.stringify({
            ok: false,
            status: 404,
            error: 'Action API tidak dikenali: portal_unlock',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({ ok: true, status: 200, data: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    const legacyUnlock = createMockReqRes('POST', '/api/admin/portal-unlock', {
      passcode: 'test-passcode',
      pin: '123456',
    });
    await handler(legacyUnlock.req as never, legacyUnlock.res as never);
    const legacyResult = legacyUnlock.getResult();
    assert.equal(legacyResult.status, 200);
    assert.equal(legacyResult.json.unlocked, true);
    assert.ok(typeof legacyResult.json.portalToken === 'string' && legacyResult.json.portalToken.length > 10);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevGas === undefined) delete process.env.GAS_WEB_APP_URL;
    else process.env.GAS_WEB_APP_URL = prevGas;
    if (prevViteGas === undefined) delete process.env.VITE_GAS_WEB_APP_URL;
    else process.env.VITE_GAS_WEB_APP_URL = prevViteGas;
    if (prevPortalPasscode === undefined) delete process.env.ADMIN_PORTAL_PASSCODE;
    else process.env.ADMIN_PORTAL_PASSCODE = prevPortalPasscode;
    if (prevPortalPin === undefined) delete process.env.ADMIN_PORTAL_PIN;
    else process.env.ADMIN_PORTAL_PIN = prevPortalPin;
  }
});
