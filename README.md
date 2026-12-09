# Oja Admin Portal

Staff console for the Oja marketplace: verification queue, disputes and escrow rulings, payouts, user moderation, categories and commission, analytics and the audit log. It has **no data of its own** — everything comes from the Oja API, and every action is authorised and audited server-side.

## Run

```bash
cp .env.example .env.local     # set OJA_API_URL (server-side)
npm ci
npm run dev                    # http://localhost:3000
```

Sign in with an admin account (the API seeds one from `ADMIN_EMAIL` / `ADMIN_PASSWORD`). Customer and worker accounts are rejected.

## Security model

- Staff sign in with email + password, plus an authenticator code if 2FA is on (turn it on under Settings).
- Access tokens last 15 minutes and refresh transparently; refresh tokens rotate on every use. Suspending an admin locks them out on their next request.
- What each tier may do is enforced by the API (`super_admin`, `finance`, `moderator`, `support_agent`); the UI only hides what the API would refuse.
- A strict Content-Security-Policy and clickjacking/HSTS headers are set in `next.config.ts`. Sessions live in `httpOnly; SameSite=Lax` cookies set by the same-origin `/api/oja/*` proxy (`lib/bff.ts`): no token ever reaches page JavaScript. Unsafe requests need an `X-Oja-Client` header and a same-origin `Origin` (CSRF).
- `OJA_API_URL` is read on the server at runtime by the `/api/oja` proxy (the browser only ever talks to this app's own origin, so no CORS entry is needed). It is required in production.

## Deploy

`npm run build && npm start` (output is `standalone`, so it also runs from a minimal container). Serve it only over HTTPS, ideally behind an IP allow-list or VPN.
