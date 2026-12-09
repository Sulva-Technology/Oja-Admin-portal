# Oja Admin Portal

Staff console for the Oja marketplace: verification queue, disputes and escrow rulings, payouts, user moderation, categories and commission, analytics and the audit log. It has **no data of its own** — everything comes from the Oja API, and every action is authorised and audited server-side.

## Run

```bash
cp .env.example .env.local     # set NEXT_PUBLIC_API_URL
npm ci
npm run dev                    # http://localhost:3000
```

Sign in with an admin account (the API seeds one from `ADMIN_EMAIL` / `ADMIN_PASSWORD`). Customer and worker accounts are rejected.

## Security model

- Staff sign in with email + password, plus an authenticator code if 2FA is on (turn it on under Settings).
- Access tokens last 15 minutes and refresh transparently; refresh tokens rotate on every use. Suspending an admin locks them out on their next request.
- What each tier may do is enforced by the API (`super_admin`, `finance`, `moderator`, `support_agent`); the UI only hides what the API would refuse.
- A strict Content-Security-Policy and clickjacking/HSTS headers are set in `next.config.ts`. Tokens are kept in `localStorage`, which is why the CSP matters; moving them to httpOnly cookies behind a thin BFF is the next hardening step.
- `NEXT_PUBLIC_API_URL` is baked in at build time and must be added to the API's `CORS_ORIGINS`.

## Deploy

`npm run build && npm start` (output is `standalone`, so it also runs from a minimal container). Serve it only over HTTPS, ideally behind an IP allow-list or VPN.
