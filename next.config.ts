import type { NextConfig } from 'next';

const isProd = process.env.NODE_ENV === 'production';

// The browser only talks to this origin: /api/oja/* is a server-side proxy to the API (lib/bff.ts) that keeps the session in
// httpOnly cookies. The API's address is read on the server at runtime and must be present in production.
if (isProd && !process.env.OJA_API_URL) {
  throw new Error('OJA_API_URL must be set for a production build/start (the Oja API base URL incl. /api/v1; see .env.example)');
}

// Next.js needs inline bootstrap scripts (no nonce pipeline here); eval is dev-only (React refresh).
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isProd ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  ...(isProd ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }] : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  transpilePackages: ['motion'],
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // Admin screens must never be cached by a shared proxy or the browser's back/forward cache.
      { source: '/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
};

export default nextConfig;
