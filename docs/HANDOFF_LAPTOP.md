# ThreadForge Quartz — Laptop Handoff (`OFFICIAL/handoff-backup-2026-12-02`)

- **Target:** `com.threadforge.quartz` (`10.21.0` / `10210`, `targetSdk=35`) across `threadforgeofficial.com`, `threadforge.live`, `threadforge.cloud` (`Policy Key ID: fecef81a7f13b2de`).
- **Staged / Verified (Non-Secret):** Quartz 5-mode workspace + Kotlin/Compose Android project (`android/`), `deploy/{domains.config.json,nginx-multi-domain.conf,assetlinks.template.json}`, `scripts/{verify-preflight.mjs,smoke-test-production.mjs,stage-quartz-release.mjs,build-android-aab.{sh,ps1}}`, `.gitignore` hardening (`.env*`, `.keys-local/`, `*.jks`), `tsc --noEmit`, `vite build`, and `npm run smoke:local` (`6/6`).
- **HOLD (NO-GO):** `G1–G10` / `E01–E10` / `P1–P4` — local `./quartz-staging/` & `./quartz-recovery/` sync, 12 `.env` values (`<MISSING_SECRET>`), `.keys-local/` keystore, `<PLAY_APP_SIGNING_SHA256>` in canonical `/.well-known/assetlinks.json` (and deleting duplicate `apps/official-web/.well-known/assetlinks.json`), signed `.aab`, Cloudflare `Full (strict)` TLS + `COOP`/`COEP`, Firebase/GCP OAuth domains, `npx wrangler deploy`, PostgreSQL 18 + `forgecore-server` (`127.0.0.1:4173`), and live `smoke:prod` + 5-mode check.
- **Backup Contents (Zero Secrets):** Copy non-secret configs, `apply-local.sh`/`.ps1`, canonical `assetlinks.json` (`<PLAY_APP_SIGNING_SHA256>` placeholder), `.env.template` (`<MISSING_SECRET>` placeholders only), and this `HANDOFF_LAPTOP.md` into Drive `OFFICIAL/handoff-backup-2026-12-02`.

## Laptop Resume Commands
```bash
# 1) Sync staged patches, populate 12 .env values & place keystore in .keys-local/quartz-release.jks
./quartz-staging/apply-local.sh && ./quartz-recovery/apply-local.sh
rm -f apps/official-web/.well-known/assetlinks.json
# Put real Play App Signing SHA-256 into public/.well-known/assetlinks.json, then verify:
git check-ignore -v .env .keys-local/ && node scripts/verify-preflight.mjs --strict

# 2) Build & sign com.threadforge.quartz .aab (credentials via shell env vars only)
bash scripts/build-android-aab.sh   # or: pwsh -File scripts/build-android-aab.ps1

# 3) Deploy edge & start PostgreSQL 18 + forgecore-server (127.0.0.1:4173)
npx wrangler deploy
docker compose -f apps/quartz-core/docker-compose.yml up -d
FORGECORE_HOST=127.0.0.1 FORGECORE_PORT=4173 cargo run --release --bin forgecore-server

# 4) Verify local + live (.com / .live / .cloud) and stage /downloads/quartz/
npm run smoke:local && npm run smoke:prod && npm run release:stage
```
