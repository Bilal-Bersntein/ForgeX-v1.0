# ThreadForge Quartz Android 10.21.0 — Production Wiring & Release Handoff

**Release:** `ThreadForge Quartz 10.21.0 — Pioneer Legacy Build`  
**Android Coordinates:** `versionName "10.21.0"` · `versionCode 10210` · `targetSdk 35`  
**Unified Surfaces:** `threadforgeofficial.com` · `threadforge.cloud` · `threadforge.live`

---

## 1. Backend & Connector Wiring

The Express gateway in `server.ts` defines the clean client-to-server contract. Zero API keys, signing keystores, or payment placeholders live in client code.

### Current Preview Routes (`server.ts`)
| Route | Method | Purpose | Credit Protection |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Liveness + server key presence (boolean only) | Free |
| `/api/auth/me` | `GET` | Principal & entitlement mode (`guest_preview`, `oidc_verified`, `owner_passkey`) | Free |
| `/api/quartz/license` | `GET` | Policy Key ID (`fecef81a7f13b2de`), session spend (`microUsd`), `zeroChargeOnFailure` | Free |
| `/api/quartz/stream` | `POST` | SSE streaming across all 5 modes (`requestId` idempotency guard) | `$0` on failure/abort |
| `/api/quartz/search` | `POST` | Grounded web search via `googleSearch` tool returning verified source links | `$0` on failure |
| `/api/quartz/imagine` | `POST` | Structured Media Asset Spec JSON schema (safe vector preview + export spec) | `$0` on failure |

### Connecting `forgecore-server` (`127.0.0.1:4173`) & `threadforge.live`
1. Set `FORGECORE_SERVER_URL=http://127.0.0.1:4173` (or your TLS ingress URL) in server runtime secrets.
2. In `server.ts`, forward `/api/quartz/stream` to `forgecore-server` or `threadforge.live` (`forgecore-spark-1` .. `forgecore-titan-1`) when `FORGECORE_SERVER_URL` / `THREADFORGE_LIVE_API_URL` is configured, keeping the exact SSE event envelope (`meta`, `delta`, `done`, `error`) and `requestId` idempotency header.
3. For raster image rendering on `/api/quartz/imagine`, connect a billing-enabled key and swap the structured spec generator for `gemini-nano-banana-2.1` or your `forgecore-server` media pipeline on the server side only.

### Connecting PostgreSQL 18 (`docker-compose.yml`)
1. Run `docker compose up -d postgres18` to initialize `0001_initial_10_20.sql` and `0002_upgrade_10_21_0_pg18.sql` (`pgvector`, `pg_trgm`, Row-Level Security).
2. Set `DATABASE_URL` in the server environment (never in `VITE_*` client vars).
3. Replace the in-memory `sessionSpentMicroUsd` ledger and idempotency map in `server.ts` with PostgreSQL advisory-locked transactions (`pg_advisory_xact_lock`) keyed by `(tenant_id, request_id)` so retries across replicas remain strictly idempotent.

---

## 2. Owner & License Entitlement Hooks (Zero Hardcoded Secrets)

- **Ed25519 Policy Verification**: Verify signed owner entitlement manifests against Key ID `fecef81a7f13b2de` on the server (`crates/owner-entitlements` or Node `crypto.verify('ed25519', ...)`), exposing only the verified boolean/tier via `GET /api/quartz/license`.
- **OIDC / WebAuthn Passkey Sign-In**: Terminate OIDC (`verified_email=true`) or WebAuthn Passkey (`UP` + `UV` flags) assertions server-side and set an `HttpOnly; Secure; SameSite=Lax` session cookie read by `GET /api/auth/me`.
- **Billing / Merchant-of-Record**: Connect `packages/billing-mor` server-side via webhook-verified ledger entries. Never embed bank account numbers, routing numbers, or placeholder card numbers in frontend or repository files.

---

## 3. Android Packaging (`targetSdk=35`, `versionName "10.21.0"`)

### Option A: Trusted Web Activity (TWA) / Capacitor WebView Shell (Fastest Release)
1. Build production web assets: `npm run build` (`dist/`).
2. Configure `android/app/build.gradle.kts`:
   - `compileSdk = 35`
   - `targetSdk = 35`
   - `minSdk = 26`
   - `versionCode = 10210`
   - `versionName = "10.21.0"`
   - Enable `isMinifyEnabled = true` and `isShrinkResources = true` (R8) with ProGuard mapping export.
3. Host `/.well-known/assetlinks.json` on `threadforgeofficial.com` / `threadforge.live` referencing the Play App Signing SHA-256 fingerprint (keep local `.jks` / `.p12` keystores strictly inside `.keys-local/` as enforced by `.gitignore`).
4. Enforce HTTPS-only `network_security_config.xml` (no cleartext traffic in release builds).

### Option B: Native Kotlin + Jetpack Compose Shell
- Map `src/store/useQuartzStore.ts` 1:1 to a `ViewModel` exposing `StateFlow<QuartzUiState>` (`Idle`, `Loading`, `Streaming`, `Error`).
- Keep `src/core/deterministicTools.ts` rules mirrored in shared Rust (`crates/titanium-policy`) via UniFFI/JNI or Kotlin `BigInteger` cents.
- Store OIDC refresh tokens exclusively in Android Keystore-backed `EncryptedSharedPreferences` and pass Bearer tokens to `/api/*` over TLS 1.3.

---

## 4. Pre-Ship Verification Checklist
- [ ] `npm run lint` (`tsc --noEmit`) and `npm run build` pass with zero errors.
- [ ] All 5 modes (`Chat`, `Code`, `Media`, `Apps`, `Games`) preserve separate histories, drafts, and quick actions.
- [ ] Network drop, 429 rate limit, 403 auth error, and mid-stream disconnect show `$0.0000` charged and working Retry / Local Fallback / Switch Mode recovery.
- [ ] Deterministic tools report honest `PASS` / `FAIL` / `BLOCKED` states without greenwashing broken inputs.
- [ ] No secrets, keystores, or legacy payment placeholders exist in tracked files (`git status` + Titanium Secret Gate pass).
