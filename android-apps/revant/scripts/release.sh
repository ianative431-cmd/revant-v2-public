#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${REVANT_BUILD_NUMBER:?Numéro Play supérieur au dernier envoi requis}"
: "${REVANT_KEYSTORE:?Chemin absolu du keystore d’envoi requis}"
: "${REVANT_KEY_ALIAS:?Alias de la clé d’envoi requis}"
: "${REVANT_STORE_PASSWORD:?Mot de passe du keystore requis}"
: "${REVANT_KEY_PASSWORD:?Mot de passe de la clé requis}"
test -r "$REVANT_KEYSTORE"
test -f android/app/google-services.json || { echo "Configuration Firebase Revant requise" >&2; exit 1; }
node -e 'const cfg=require("./android/app/google-services.json"); if(!cfg.client.some(c=>c.client_info?.android_client_info?.package_name==="ne.revant.marketplace"))throw Error("Firebase ne correspond pas à Revant")'
npm run sync
npm run configure:deep-link
grep -q 'capacitor-push-notifications' android/app/capacitor.build.gradle
(cd android && ./gradlew --no-daemon clean bundleRelease)
bundle="android/app/build/outputs/bundle/release/app-release.aab"
test -s "$bundle"
jarsigner -keystore "$REVANT_KEYSTORE" -storepass:env REVANT_STORE_PASSWORD -keypass:env REVANT_KEY_PASSWORD "$bundle" "$REVANT_KEY_ALIAS"
jarsigner -verify -verbose -certs "$bundle" > /dev/null
echo "Bundle signé à contrôler dans Play Console · $bundle"
