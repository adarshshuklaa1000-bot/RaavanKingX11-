# Security Summary

This security audit and hardening pass secured the RaavanKingX Prep & Activation Hub across backend APIs, secret management, Firestore database rules, file uploads, and frontend link rendering while preserving the existing RaavanKingX branding, Admin Panel, key activation flow, AroLinks integration, books, and announcements.

## Key Risks Identified & Resolved

1. **Plaintext Token Storage & Ephemeral Signing Fallback in Production**
   - *Before*: `.data/raavankingx-store.json` stored AroLinks API credentials in plaintext, and missing `KEY_SIGNING_SECRET` values silently fell back to an ephemeral secret on every startup.
   - *Fix*: `server.ts` now prioritizes server environment variables (`AROLINKS_API_TOKEN`, `AROLINKS_API_BASE_URL`), encrypts stored tokens at rest using AES-256-GCM (`apiTokenEncrypted`) with `0700`/`0600` file permissions when `KEY_SIGNING_SECRET` is configured, and fails closed (`503`) in production if `KEY_SIGNING_SECRET` (< 32 chars) is unset. Updated `.gitignore` to exclude `.data/`, local env files, service-account keys, certificates, and backups, and added a placeholder-only `.env.example`.

2. **Public Disclosure of Internal Infrastructure & Verification State**
   - *Before*: `/api/health`, `/api/public/config`, and session endpoints exposed project identifiers, capability/secret readiness flags, and internal configuration details.
   - *Fix*: `/api/health` now returns only `{ ok, status, timestamp }`, while `/api/public/config` and `/api/key-sessions/*` strip `callbackSecretConfigured`, `completionVerificationMode`, `missingCapabilities`, internal `destinationUrl`, and per-step `nonce` values from unauthenticated responses.

3. **Missing Security Headers, Host/CORS Restrictions, & Request Validation**
   - *Before*: Security headers, strict CORS origin checking, method allowlisting, and unexpected JSON field rejection were missing or inconsistent.
   - *Fix*: Added production HTTPS enforcement, `Strict-Transport-Security`, tailored `Content-Security-Policy` (`object-src 'none'`, `frame-ancestors`), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`. Restricted CORS to same-origin plus `APP_URL`/`ALLOWED_ORIGINS`, rejected unexpected HTTP methods on `/api/*` with `405`, scoped JSON body limits (`64kb` default; `6mb` solely on `/api/admin/upload-image`), added strict schema field allowlisting (`assertAllowedKeys`), and routed errors through a safe error handler with zero stack traces.

4. **Outbound Request (SSRF), Upload Validation, & Distributed Rate Limiting**
   - *Before*: AroLinks outbound URL handling lacked DNS/private-IP checks, image uploads relied only on base64 headers, and rate limits were purely per-instance memory maps.
   - *Fix*: Added private/loopback/link-local IPv4 and IPv6 blocking, DNS resolution validation (`validateOutboundDestination`), `redirect: 'error'` on outbound `fetch()` calls, validated canonical `getPublicBaseUrl(req)` origins, magic-byte file verification (`verifyImageMagicBytes`) + `path.resolve` confinement + `sandbox`/`nosniff` headers on `/uploads`, `req.ip`-keyed sliding-window rate limiting with failed-activation lockouts, and optional free-tier Upstash Redis REST distributed rate limiting.

5. **Firebase App Check, Firestore Link Sanitization, & Frontend XSS Hardening**
   - *Before*: External/banner/social links stored in Firestore or rendered in React components could contain unsafe URI schemes, and Firebase App Check was not integrated.
   - *Fix*: Hardened `firestore.rules` and `DRAFT_firestore.rules` with `isSafeUrlOrEmpty` / `isSafeHttpUrl` protocol validation (and deployed the compiled ruleset), added `safeHref` sanitization across UI link components, and wired Firebase App Check (`ReCaptchaV3Provider` on client + `getAppCheck().verifyToken` middleware supporting `monitor` and `enforce` modes on `/api/*`).

## PoC Verification

All verification checks below were executed after the final code changes against the compiled build, Firestore ruleset, isolated `createApp()` servers (with temporary test secrets and original `.data/raavankingx-store.json` snapshot restored cleanly afterward), and the restarted local server on port `3000`:

- **Build & Type Checking**:
  - `npm run build` (`vite build`) -> **Passed** (clean production `dist/` output).
  - `npm run lint` (`tsc --noEmit`) -> **Passed** (exit code `0`, zero TypeScript errors).
  - `npx eslint firestore.rules` + Firestore rules deployment -> **Passed** (exit code `0`, rules deployed).
- **Automated Security Verification Suite (`createApp()` in production `enforce` and `monitor` modes)**:
  - `safeHref()` blocks `//evil.example`, `javascript:alert(1)`, `data:text/html,...`, and `vbscript:` while preserving `https://` and relative `/` links.
  - `GET /api/health` returns `HTTP 200` with strictly `["ok", "status", "timestamp"]`, no `X-Powered-By`, and `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`.
  - `GET /api/public/config` returns `HTTP 200` without `callbackSecretConfigured`, `completionVerificationMode`, or `missingCapabilities`.
  - Cross-origin `Origin: https://evil-attacker.example` rejected with `HTTP 403`.
  - Unexpected HTTP method `PUT /api/public/config` rejected with `HTTP 405`.
  - Unauthenticated and forged-Bearer requests to `GET /api/admin/overview` rejected with `HTTP 401`.
  - `APP_CHECK_MODE=enforce`: `POST /api/keys/activate` without `X-Firebase-AppCheck` rejected with `HTTP 401`.
  - Malformed JSON rejected with `HTTP 400` (no stack trace); `>64kb` body rejected with `HTTP 413`; extra unexpected JSON property (`role: "admin"`) rejected with `HTTP 400`.
  - `/api/key-sessions/start` omits internal `destinationUrl` and `nonce` from the public step objects; `/api/arolinks/webhook` returns `HTTP 400` on tampered token, `HTTP 403` on bad HMAC signature, `HTTP 200` on valid HMAC signature, and `HTTP 409` when replaying the same token/nonce.
  - Repeated invalid activation attempts hit activation throttling / rate limiting (`HTTP 429` observed from request 9 onward).
  - Production startup without `KEY_SIGNING_SECRET` fails closed (`HTTP 503` on `/api/key-sessions/start`).
- **Bundle & Git Hygiene Checks**:
  - `dist/` scan confirmed zero credential files, private keys, or `apiTokenEncrypted` values in the compiled client bundle.
  - `.gitignore` excludes `.data/`, `.env*` (except `.env.example`), service account files, and backups.
- **Live Server Smoke Check (`http://127.0.0.1:3000`)**:
  - `GET /api/health` -> `HTTP 200` with full security headers.
  - `GET /api/public/config` -> `HTTP 200`.
  - `GET /api/admin/overview` (unauthenticated) -> `HTTP 401`.
  - `GET /` and `GET /admin` -> `HTTP 200`.
