$ErrorActionPreference = "Stop"

# ThreadForge Quartz Android (com.threadforge.quartz) — Signed .aab Release Builder (PowerShell)
# Requires keystore and signing credentials strictly from environment variables (never hardcoded).

foreach ($varName in @("QUARTZ_KEYSTORE_FILE", "QUARTZ_KEYSTORE_PASSWORD", "QUARTZ_KEY_ALIAS", "QUARTZ_KEY_PASSWORD")) {
  if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($varName))) {
    throw "Required environment variable '$varName' is not set."
  }
}

$ApiBaseUrl = if ($env:QUARTZ_API_BASE_URL) { $env:QUARTZ_API_BASE_URL } else { "https://threadforge.live" }

if (-not (Test-Path $env:QUARTZ_KEYSTORE_FILE)) {
  throw "Keystore not found at $env:QUARTZ_KEYSTORE_FILE"
}

node scripts/verify-preflight.mjs

Push-Location .\android
try {
  .\gradlew.bat clean bundleRelease `
    "-PQUARTZ_API_BASE_URL=$ApiBaseUrl" `
    "-Pandroid.injected.signing.store.file=$env:QUARTZ_KEYSTORE_FILE" `
    "-Pandroid.injected.signing.store.password=$env:QUARTZ_KEYSTORE_PASSWORD" `
    "-Pandroid.injected.signing.key.alias=$env:QUARTZ_KEY_ALIAS" `
    "-Pandroid.injected.signing.key.password=$env:QUARTZ_KEY_PASSWORD"
} finally {
  Pop-Location
}

$AabPath = "android\app\build\outputs\bundle\release\app-release.aab"
if (-not (Test-Path $AabPath)) {
  throw "Expected signed bundle missing at $AabPath"
}

jarsigner -verify -verbose -certs $AabPath | Select-Object -Last 10
Get-FileHash -Algorithm SHA256 $AabPath
Write-Host "PASS: Signed com.threadforge.quartz .aab ready for Google Play Console upload."
