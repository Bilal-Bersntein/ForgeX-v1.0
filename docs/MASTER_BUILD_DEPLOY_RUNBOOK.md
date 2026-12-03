# ThreadForge Quartz — Master Build & Deploy Runbook

**Scope:** Multi-mode workspace (`Chat`, `Code`, `Media`, `Apps`, `Games`) & Android package `com.threadforge.quartz` across `threadforgeofficial.com`, `threadforge.live`, and `threadforge.cloud`.  
**Security Policy:** Zero hardcoded secrets, API keys, keystore passwords, or SHA-256 fingerprints. All live production checks remain **Pending Execution** until run against your target hosts.

---

## 1. Readiness Scorecard & Gap Audit

Benchmarked against frontier platforms (**Claude, ChatGPT, Grok, Qwen, Kimi, Gemini, Cursor, Codex, Antigravity**):

| # | Criterion | Current Status | Score | Remaining Action |
| :-- | :--- | :--- | :---: | :--- |
| 1 | Core Engine & 5 Mode Runners | **Verified / Staged** (`Chat`, `Code`, `Media`, `Apps`, `Games`, shared router, session memory, versioned asset store, deterministic templates) | **8.5 / 10** | Run `apply-local.sh` / `.ps1` to sync `./quartz-staging/` & `./quartz-recovery/` |
| 2 | Automated Unit & Integration Tests | **Verified (Local)** (40/40 local tests passing) | **8.0 / 10** | Run `npm run smoke:prod` after live deployment |
| 3 | Routing, Resilience & Self-Fix Safety | **Verified / Staged** (capability routing + fallback chains, 5-category error taxonomy, stream disconnect recovery, tool/connector quarantine, preview-to-host error bridge, bounded self-fix with snapshot rollback & 3-retry cap) | **9.0 / 10** | Verify SSE disconnect recovery behind Cloudflare |
| 4 | Credit Metering & BYOK Guardrails | **Verified / Staged** (idempotent credit/BYOK metering, `0n` credit waivers on retries/failures) | **8.5 / 10** | Populate 12 `.env` values & verify PostgreSQL 18 ledger |
| 5 | Secret Hygiene & Ed25519 Ownership | **Hardened Locally / Pending Keys** (`.gitignore` blocks `.env` & `.keys-local/`; Key ID `fecef81a7f13b2de` wired) | **6.5 / 10** | Place keystore in `.keys-local/`, populate 12 `.env` values, verify live Ed25519 check |
| 6 | Edge Security, TLS & Domain Isolation | **Partially Active / Pending Deploy** (`threadforgeofficial.com` Cloudflare Active + `Full (strict)` TLS + `Always Use HTTPS`) | **6.5 / 10** | Run `npx wrangler deploy`; confirm `COOP`/`COEP` on `threadforge.cloud` and routes on `threadforge.live` |
| 7 | Runtime & PostgreSQL 18 Stack | **Staged / Pending Startup** (`apps/quartz-core/docker-compose.yml` + `forgecore-server` on `127.0.0.1:4173`) | **5.5 / 10** | Start PostgreSQL 18 container & `forgecore-server` |
| 8 | OAuth & Identity Console Setup | **Pending Console** | **4.5 / 10** | Allowlist `.com`, `.live`, `.cloud` in Firebase Auth & Google Cloud OAuth |
| 9 | Android Release (`.aab`) & App Links | **Pending Local / Console** | **4.5 / 10** | Remove duplicate `apps/official-web/.well-known/assetlinks.json`, inject `<PLAY_APP_SIGNING_SHA256>`, build/sign `.aab` |
| 10 | Commercial Launch Verification | **Pending Live Gate** | **5.5 / 10** | Pass all 10 Go/No-Go gates below |

---

## 2. Phase 1 — Repo Sync, Secrets & Android Release (`.aab`)

1. **Sync Staged Packages:**
   - Bash: `./quartz-staging/apply-local.sh` (or `./quartz-recovery/apply-local.sh`)
   - PowerShell: `.\quartz-staging\apply-local.ps1` (or `.\quartz-recovery\apply-local.ps1`)
2. **Run Local Preflight Gate (Gitignore, Secret Scan & Duplicate `assetlinks.json` Check):**
   ```bash
   npm run verify:preflight
   ```
3. **Remove Duplicate `assetlinks.json` & Inject `<PLAY_APP_SIGNING_SHA256>`:**
   - Delete `apps/official-web/.well-known/assetlinks.json` if present.
   - Write your real Google Play App Signing SHA-256 fingerprint into the canonical `public/.well-known/assetlinks.json` for package `com.threadforge.quartz`.
4. **Build & Sign `com.threadforge.quartz` `.aab`:**
   - Place your release keystore in `.keys-local/quartz-release.jks` (gitignored).
   - Export `QUARTZ_KEYSTORE_FILE`, `QUARTZ_KEYSTORE_PASSWORD`, `QUARTZ_KEY_ALIAS`, `QUARTZ_KEY_PASSWORD` in your local shell.
   - Bash: `bash scripts/build-android-aab.sh`
   - PowerShell: `pwsh -File scripts/build-android-aab.ps1`
   - Upload `android/app/build/outputs/bundle/release/app-release.aab` to Play Console Internal Testing.

---

## 3. Phase 2 — Cloudflare, Worker Routes, Headers & OAuth

1. **Cloudflare Zones (`threadforgeofficial.com`, `threadforge.live`, `threadforge.cloud`):**
   - SSL/TLS mode: `Full (strict)` + `Always Use HTTPS` enabled.
2. **Deploy Cloudflare Worker:**
   ```bash
   npx wrangler whoami
   npx wrangler secret list
   npx wrangler deploy
   ```
3. **Domain Route & Header Contracts:**
   - `threadforgeofficial.com`: Parent/release hub + canonical `/.well-known/assetlinks.json`.
   - `threadforge.live`: `/api/quartz/*` (unbuffered SSE), `/downloads/quartz/`, and `/forgecore/` -> `127.0.0.1:4173`.
   - `threadforge.cloud`: `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`.
4. **Firebase Auth & Google Cloud OAuth:**
   - Add `threadforgeofficial.com`, `threadforge.live`, and `threadforge.cloud` under Authorized Domains, Authorized JavaScript Origins, and Authorized Redirect URIs.

---

## 4. Phase 3 — Backend Startup & End-to-End Smoke Tests

1. **Start PostgreSQL 18 & `forgecore-server` (`127.0.0.1:4173`):**
   ```bash
   docker compose -f apps/quartz-core/docker-compose.yml up -d
   docker compose -f apps/quartz-core/docker-compose.yml ps
   FORGECORE_HOST=127.0.0.1 FORGECORE_PORT=4173 cargo run --release --bin forgecore-server
   ```
2. **Run Automated Local & Production Smoke Tests:**
   ```bash
   # Local preview verification (http://127.0.0.1:3000)
   npm run smoke:local

   # Live multi-domain verification (.com / .live / .cloud)
   npm run smoke:prod
   ```
3. **Strict Go/No-Go Gate:** Promote to public release **only** when `verify:preflight`, `smoke:prod`, Play Console `.aab` upload, `assetlinks.json` SHA-256 verification, and Ed25519 owner verification (`fecef81a7f13b2de`) all report **PASS**.

---

## 5. Laptop Handoff Snapshot
- **Target Drive Folder:** `OFFICIAL/handoff-backup-2026-12-02` (sync non-secret configs, `apply-local.sh`/`.ps1`, canonical `assetlinks.json`, `.env.template`, and `docs/HANDOFF_LAPTOP.md` via Antigravity/local Drive — AI Studio holds `drive.readonly` only).
- **Release Coordinates:** `com.threadforge.quartz`, `versionName "10.21.0"`, `versionCode 10210`, `targetSdk 35`, Policy Key ID `fecef81a7f13b2de`.
- **Verified Locally:** Workspace build (`vite build`), TypeScript (`tsc --noEmit`), `npm run smoke:local` (`6/6`), secret hygiene & `.gitignore` hardening (`.env*`, `.keys-local/`, `*.jks`).
- **Still in HOLD (NO-GO):** `G1–G10` / `E01–E10` / `P1–P4` (local `.env` 12 values, `.keys-local/` keystore, `<PLAY_APP_SIGNING_SHA256>`, signed `.aab`, Cloudflare/OAuth/`wrangler deploy`, PostgreSQL 18 + `forgecore-server` on `127.0.0.1:4173`, `smoke:prod`).
- **Resume Order on Laptop:** Pull backup → populate `.env` & `.keys-local/` → run `apply-local.{sh,ps1}` + `verify-preflight --strict` → `build-android-aab.{sh,ps1}` → `wrangler deploy` + `docker compose` + `forgecore-server` → `smoke:prod` + 5-mode check.
- **Security Rule:** Zero secrets, keystores, or private keys in Drive backup or Git; match `https://threadforgeofficial.com/.well-known/assetlinks.json` to Play Console App Signing SHA-256 before Production promotion.

