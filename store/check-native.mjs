import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const file = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const ios = "ios-apps/revant/",
  android = "android-apps/revant/";
const project = file(ios + "project.yml");
assert.match(project, /PRODUCT_BUNDLE_IDENTIFIER: ne\.revant\.marketplace\n/);
assert.match(project, /Release:\s+APS_ENVIRONMENT: production/);
assert.match(project, /MARKETING_VERSION: "1\.0\.0"/);
assert.match(file(ios + "Revant/PrivacyInfo.xcprivacy"), /CA92\.1/);
assert.match(file(ios + "Revant/RevantWebView.swift"), /RevantIOS\//);
assert.match(file(android + "capacitor.config.ts"), /cleartext: false/);
assert.match(file(android + "capacitor.config.ts"), /errorPath: 'offline.html'/);
assert.match(file(android + "www/offline.html"), /https:\/\/revant-v2-ui-premium.onrender.com/);
if (process.argv.includes("--android")) {
  const generated = android + "android/";
  const manifest = file(generated + "app/src/main/AndroidManifest.xml");
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:icon="@drawable\/revant_icon"/);
  const gradle = file(generated + "variables.gradle");
  assert.ok(Number(gradle.match(/targetSdkVersion\s*=\s*(\d+)/)?.[1]) >= 36);
  assert.equal(
    JSON.parse(file(generated + "app/src/main/assets/capacitor.config.json")).server.errorPath,
    "offline.html",
  );
  assert.match(file(generated + "app/src/main/assets/public/offline.html"), /Connexion interrompue/);
}
console.log("Paramètres de distribution Revant vérifiés.");
