#!/usr/bin/env bash
set -euo pipefail

# ThreadForge Quartz Android (com.threadforge.quartz) — Signed .aab Release Builder
# Requires keystore and signing credentials strictly from environment variables (never hardcoded).

: "${QUARTZ_KEYSTORE_FILE:?Set QUARTZ_KEYSTORE_FILE (e.g. $(pwd)/.keys-local/quartz-release.jks)}"
: "${QUARTZ_KEYSTORE_PASSWORD:?Set QUARTZ_KEYSTORE_PASSWORD}"
: "${QUARTZ_KEY_ALIAS:?Set QUARTZ_KEY_ALIAS}"
: "${QUARTZ_KEY_PASSWORD:?Set QUARTZ_KEY_PASSWORD}"

API_BASE_URL="${QUARTZ_API_BASE_URL:-https://threadforge.live}"

if [ ! -f "$QUARTZ_KEYSTORE_FILE" ]; then
  echo "ERROR: Keystore not found at $QUARTZ_KEYSTORE_FILE" >&2
  exit 1
fi

node scripts/verify-preflight.mjs

(
  cd android
  ./gradlew clean bundleRelease \
    -PQUARTZ_API_BASE_URL="$API_BASE_URL" \
    -Pandroid.injected.signing.store.file="$QUARTZ_KEYSTORE_FILE" \
    -Pandroid.injected.signing.store.password="$QUARTZ_KEYSTORE_PASSWORD" \
    -Pandroid.injected.signing.key.alias="$QUARTZ_KEY_ALIAS" \
    -Pandroid.injected.signing.key.password="$QUARTZ_KEY_PASSWORD"
)

AAB_PATH="android/app/build/outputs/bundle/release/app-release.aab"
if [ ! -f "$AAB_PATH" ]; then
  echo "ERROR: Expected signed bundle missing at $AAB_PATH" >&2
  exit 1
fi

jarsigner -verify -verbose -certs "$AAB_PATH" | tail -n 10
sha256sum "$AAB_PATH"
echo "PASS: Signed com.threadforge.quartz .aab ready for Google Play Console upload."
