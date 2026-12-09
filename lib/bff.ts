/**
 * Session proxy ("backend for frontend") for this portal.
 *
 * The browser never sees an access or refresh token. They live in httpOnly cookies set here, so a script injected
 * into the page (XSS) cannot read or exfiltrate them. The browser talks to this origin under /api/oja/*; this
 * module attaches the access token and forwards to the Oja API (OJA_API_URL, server-side only).
 *
 *  - /auth/login, /auth/register, /auth/change-password: tokens in the API response become cookies and are stripped
 *    from what the browser receives. A sign-in for the wrong kind of account is revoked immediately.
 *  - /auth/refresh: rotates using the refresh cookie (the browser client calls this once, single-flight, on a 401).
 *  - /auth/logout: revokes the refresh token server-side and clears the cookies.
 *  - CSRF: cookies are SameSite=Lax, every unsafe request must carry `X-Oja-Client: web`, and a cross-origin
 *    `Origin` header is refused.
 */
import { NextRequest, NextResponse } from 'next/server';

export interface BffConfig {
  /** Cookie namespace; portals on the same host (e.g. localhost) must not share cookies. */
  portal: 'buyer' | 'worker' | 'admin';
  /** Roles allowed to hold a session in this portal. */
  roles: string[];
  /** Message for someone who signs in with the wrong kind of account. */
  wrongPortal: (role: string) => string;
}

const MAX_BODY_BYTES = 6 * 1024 * 1024;
const REFRESH_COOKIE_DAYS = 30;

function apiBase(): string {
  const url = process.env.OJA_API_URL ?? process.env.NEXT_PUBLIC_API_URL;
  if (!url) {
    if (process.env.NODE_ENV === 'production') throw new Error('OJA_API_URL must be set');
    return 'http://localhost:3001/api/v1';
  }
  return url.replace(/\/+$/, '');
}

const json = (status: number, body: unknown) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

function isHttps(req: NextRequest): boolean {
  return req.headers.get('x-forwarded-proto') === 'https' || req.nextUrl.protocol === 'https:';
}

function cookieNames(cfg: BffConfig) {
  return { access: `oja_${cfg.portal}_at`, refresh: `oja_${cfg.portal}_rt` };
}

function setSession(res: NextResponse, req: NextRequest, cfg: BffConfig, tokens: { accessToken: string; refreshToken: string; expiresIn?: number }) {
  const names = cookieNames(cfg);
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: isHttps(req) };
  res.cookies.set(names.access, tokens.accessToken, { ...base, path: '/', maxAge: tokens.expiresIn ?? 900 });
  // The refresh token is only ever needed by the auth endpoints, so it is not even sent with other requests.
  res.cookies.set(names.refresh, tokens.refreshToken, { ...base, path: '/api/oja/auth', maxAge: REFRESH_COOKIE_DAYS * 86400 });
}

function clearSession(res: NextResponse, req: NextRequest, cfg: BffConfig) {
  const names = cookieNames(cfg);
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: isHttps(req), maxAge: 0 };
  res.cookies.set(names.access, '', { ...base, path: '/' });
  res.cookies.set(names.refresh, '', { ...base, path: '/api/oja/auth' });
}

async function upstream(path: string, init: RequestInit & { token?: string }): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.token) headers.set('Authorization', `Bearer ${init.token}`);
  return fetch(`${apiBase()}${path}`, { ...init, headers, cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(30_000) });
}

async function revoke(refreshToken: string) {
  await upstream('/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) }).catch(() => undefined);
}

export function makeHandler(cfg: BffConfig) {
  const names = cookieNames(cfg);

  return async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }): Promise<NextResponse> {
    const { path: segments } = await ctx.params;
    if (!segments?.length || segments.some((s) => s === '.' || s === '..' || s.includes('/') || s.includes('\\') || s.includes('\0'))) {
      return json(400, { message: 'Bad request' });
    }
    const sub = '/' + segments.map(encodeURIComponent).join('/');
    const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);

    if (unsafe) {
      if (req.headers.get('x-oja-client') !== 'web') return json(403, { message: 'Forbidden' });
      const origin = req.headers.get('origin');
      const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
      if (origin && new URL(origin).host !== host) return json(403, { message: 'Forbidden' });
    }

    // ── refresh: cookie in, cookie out ──
    if (sub === '/auth/refresh') {
      const refreshToken = req.cookies.get(names.refresh)?.value;
      if (!refreshToken) return json(401, { message: 'Signed out' });
      const r = await upstream('/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }) }).catch(() => null);
      if (!r) return json(502, { message: 'The service is unavailable. Please try again.' });
      const data = await r.json().catch(() => null);
      if (!r.ok || !data?.accessToken) {
        const res = json(401, { message: 'Signed out' });
        if (r.status === 401 || r.status === 403) clearSession(res, req, cfg);
        return res;
      }
      const res = json(200, { ok: true });
      setSession(res, req, cfg, data);
      return res;
    }

    // ── logout: revoke server-side, then forget ──
    if (sub === '/auth/logout') {
      const refreshToken = req.cookies.get(names.refresh)?.value;
      if (refreshToken) await revoke(refreshToken);
      const res = json(200, { message: 'Logged out' });
      clearSession(res, req, cfg);
      return res;
    }

    // ── everything else: forward with the access token ──
    const headers = new Headers();
    const ct = req.headers.get('content-type');
    if (ct) headers.set('Content-Type', ct);
    const accept = req.headers.get('accept');
    if (accept) headers.set('Accept', accept);
    const ua = req.headers.get('user-agent');
    if (ua) headers.set('User-Agent', ua);
    const ip = req.headers.get('x-forwarded-for');
    if (ip) headers.set('X-Forwarded-For', ip);

    let body: ArrayBuffer | undefined;
    if (unsafe) {
      const len = Number(req.headers.get('content-length') ?? 0);
      if (len > MAX_BODY_BYTES) return json(413, { message: 'Request body is too large' });
      body = await req.arrayBuffer();
      if (body.byteLength > MAX_BODY_BYTES) return json(413, { message: 'Request body is too large' });
    }

    const r = await upstream(sub + req.nextUrl.search, { method: req.method, headers, body, token: req.cookies.get(names.access)?.value }).catch(() => null);
    if (!r) return json(502, { message: 'The service is unavailable. Please try again.' });

    // Token-bearing auth responses: move tokens into cookies, never to the browser.
    if (sub.startsWith('/auth/') && r.ok && (r.headers.get('content-type') ?? '').includes('application/json')) {
      const data = await r.json().catch(() => null);
      if (data?.accessToken && data?.refreshToken) {
        if (!cfg.roles.includes(data.role)) {
          await revoke(data.refreshToken);
          return json(403, { message: cfg.wrongPortal(String(data.role)), code: 'WRONG_PORTAL' });
        }
        const res = json(r.status, { user: data.user, role: data.role });
        setSession(res, req, cfg, data);
        return res;
      }
      return json(r.status, data ?? {});
    }

    const out = new Headers({ 'Cache-Control': 'no-store' });
    for (const h of ['content-type', 'content-disposition']) {
      const v = r.headers.get(h);
      if (v) out.set(h, v);
    }
    return new NextResponse(r.status === 204 || r.status === 304 ? null : r.body, { status: r.status, headers: out });
  };
}
