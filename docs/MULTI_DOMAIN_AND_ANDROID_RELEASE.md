# ThreadForge Quartz 10.21.0 — Local Install & Multi-Domain Release Runbook

This guide covers local installation, Android builds (`targetSdk=35`, `versionName "10.21.0"`, `versionCode 10210`), and production publishing across **`threadforgeofficial.com`**, **`threadforge.live`**, and **`threadforge.cloud`**.

---

## 1. Domain Boundaries (Aligned with Official Quartz 10.21.0)

| Domain | Role | Core Routes & Assets |
| :--- | :--- | :--- |
| **`threadforgeofficial.com`** | Parent Hub & Core Operational Suite | Web workspace, 20 Operational Desks, 57 deterministic calculators, canonical `/downloads/quartz/` Android installer host, `/.well-known/assetlinks.json` |
| **`threadforge.live`** | Commercial SaaS, Credits & BYOK Gateway | `/api/quartz/stream` (SSE), `/api/quartz/search`, `/api/quartz/imagine`, `/api/auth/me`, `/api/quartz/license`, zero-charge-on-failure credit metering, `/downloads/quartz/` mirror |
| **`threadforge.cloud`** | Open-Core Runtime, Studio & Registry | Titanium-Rust kernel (`forgecore-server` on `127.0.0.1:4173`), COOP/COEP browser sandboxes, Craft Forge WCAG 2.2 AA registry, PostgreSQL 18 memory layer |

---

## 2. Local Installation Options

### Option A: Instant Local Install via Preview / Browser (Android & Desktop)
1. Open the live preview URL in Chrome on Android or desktop.
2. Because `index.html` links `/manifest.webmanifest`, use Chrome's **Install App** / **Add to Home Screen** menu to install ThreadForge Quartz locally as a standalone full-screen app.
3. Use **Mode Tools → Google Drive (OFFICIAL)** to sign in with Google (read-only) and attach excerpts from your official Quartz Drive files directly into any mode.

### Option B: Local Native Android Build & USB Install (`android/`)
1. Open `/android` in **Android Studio** (or build via Gradle CLI with JDK 17 + Android SDK 35 installed):
   ```bash
   cd android
   # Point debug build to your local server (Android emulator uses 10.0.2.2; physical USB uses adb reverse)
   adb reverse tcp:3000 tcp:3000
   ./gradlew assembleDebug -PQUARTZ_API_BASE_URL=http://127.0.0.1:3000
   adb install -r app/build/outputs/apk/debug/app-debug.apk
   ```
2. For a production release APK and Play Store AAB (supplying your local keystore strictly outside Git in `.keys-local/`):
   ```bash
   cd android
   ./gradlew assembleRelease bundleRelease -PQUARTZ_API_BASE_URL=https://threadforge.live
   ```
3. Copy signed artifacts into `release-artifacts/`:
   - `release-artifacts/threadforge-quartz-10.21.0-universal.apk`
   - `release-artifacts/threadforge-quartz-10.21.0-release.aab`
4. Run the staging & secret-gate script:
   ```bash
   npm run build
   node scripts/stage-quartz-release.mjs
   ```
   This verifies zero secret literals, computes SHA-256 digests, and marks `ready: true` inside `public/downloads/quartz/manifest.json` and `dist/downloads/quartz/manifest.json`.

---

## 3. Multi-Domain Publishing (`.com` / `.live` / `.cloud`)

1. **Build & Run Server**:
   - Configure runtime secrets on your host (`GEMINI_API_KEY`, `DATABASE_URL`, optional `FORGECORE_SERVER_URL`, `QUARTZ_OIDC_ISSUER`). Never place secrets in client `VITE_*` variables.
   - Run `npm run build` and start `NODE_ENV=production node server.ts` behind Nginx (or Cloud Run / Cloudflare Tunnel).
2. **Deploy Multi-Domain Routing**:
   - Use `/deploy/nginx-multi-domain.conf` and `/deploy/domains.config.json` as your reverse-proxy blueprint.
   - Sync `dist/downloads/quartz/` to `/var/www/threadforge/downloads/quartz/` so `https://threadforgeofficial.com/downloads/quartz/`, `https://threadforge.live/downloads/quartz/`, and `https://threadforge.cloud/downloads/quartz/` serve the verified APK + `manifest.json` with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment`.
3. **Verify App Links (`/.well-known/assetlinks.json`)**:
   - Copy `/deploy/assetlinks.template.json` to `/var/www/threadforge/assetlinks.json` and replace `REPLACE_WITH_PLAY_APP_SIGNING_SHA256_FINGERPRINT` with your Google Play App Signing SHA-256 certificate digest.

---

## 4. Remaining Manual Steps (External Infrastructure)

1. **DNS & TLS Certificates**: Point `A`/`AAAA`/`CNAME` records for `threadforgeofficial.com`, `threadforge.live`, and `threadforge.cloud` to your production ingress and issue TLS 1.3 certificates (Let's Encrypt / Managed TLS).
2. **Database & ForgeCore Wiring**: Provision PostgreSQL 18 (`docker-compose.yml`) and wire `server.ts` session spend + idempotency locking to `pg_advisory_xact_lock`, plus Ed25519 owner verification for Key ID `fecef81a7f13b2de`.
3. **Google Play Console**: Create the `com.threadforge.quartz` app listing, enroll in Play App Signing, upload the signed `threadforge-quartz-10.21.0-release.aab`, and copy the Play App Signing SHA-256 fingerprint into `/.well-known/assetlinks.json`.
4. **OAuth Authorized Domains**: In Google Cloud Console / Firebase Auth, add `threadforgeofficial.com`, `threadforge.live`, and `threadforge.cloud` to Authorized Domains so Google Drive sign-in works seamlessly on all three production domains.
