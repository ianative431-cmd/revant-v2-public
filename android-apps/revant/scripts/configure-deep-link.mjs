import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const APP_SCHEME = "ne.revant.marketplace";
const androidRoot = resolve(process.cwd(), "android");
const stringsPath = resolve(androidRoot, "app/src/main/res/values/strings.xml");
const manifestPath = resolve(androidRoot, "app/src/main/AndroidManifest.xml");

let strings = await readFile(stringsPath, "utf8");
const stringPattern = /<string\s+name=["']custom_url_scheme["']>[^<]*<\/string>/;
const stringEntry = `    <string name="custom_url_scheme">${APP_SCHEME}</string>`;

if (stringPattern.test(strings)) {
  strings = strings.replace(stringPattern, stringEntry);
} else {
  strings = strings.replace(/<\/resources>/, `  ${stringEntry}\n</resources>`);
  if (!strings.includes(stringEntry)) {
    throw new Error("Could not register custom_url_scheme in strings.xml");
  }
}
await writeFile(stringsPath, strings);

let manifest = await readFile(manifestPath, "utf8");
const schemeFilterPresent = manifest.includes('android:scheme="@string/custom_url_scheme"');

if (!schemeFilterPresent) {
  const activityTags = [...manifest.matchAll(/<activity\b[^>]*>/g)];
  const activity =
    activityTags.find((match) => /MainActivity|BridgeActivity/.test(match[0])) ?? activityTags[0];
  if (!activity) throw new Error("Main Android activity not found in AndroidManifest.xml");

  const closingTagIndex = manifest.indexOf("</activity>", activity.index + activity[0].length);
  if (closingTagIndex < 0) throw new Error("Main Android activity closing tag not found");

  const intentFilter = `      <intent-filter>
        <action android:name="android.intent.action.VIEW" />
        <category android:name="android.intent.category.DEFAULT" />
        <category android:name="android.intent.category.BROWSABLE" />
        <data android:scheme="@string/custom_url_scheme" android:host="auth" android:path="/callback" />
      </intent-filter>
`;
  manifest = manifest.slice(0, closingTagIndex) + intentFilter + manifest.slice(closingTagIndex);
}
await writeFile(manifestPath, manifest);

if (!strings.includes(`<string name="custom_url_scheme">${APP_SCHEME}</string>`)) {
  throw new Error("Deep-link scheme verification failed in strings.xml");
}
if (!manifest.includes('android:scheme="@string/custom_url_scheme"')) {
  throw new Error("Deep-link intent filter verification failed in AndroidManifest.xml");
}

process.stdout.write("Revant OAuth deep link registered: " + APP_SCHEME + "://auth/callback\n");

// Capacitor regenerates the native folder. Package the official Revant logo and
// release metadata every time, including on clean CI runners.
const appRoot = resolve(androidRoot, "app");
const manifestWithIcon = manifest.replace(
  /android:(icon|roundIcon)="[^"]+"/g,
  'android:$1="@drawable/revant_icon"',
);
await writeFile(manifestPath, manifestWithIcon.replace('android:allowBackup="true"', 'android:allowBackup="false"'));
const stylesPath = resolve(appRoot, "src/main/res/values/styles.xml");
const styles = await readFile(stylesPath, "utf8");
await writeFile(stylesPath, styles.replace('<item name="android:background">@drawable/splash</item>',
  '<item name="windowSplashScreenBackground">#F7F8F5</item>\n        <item name="windowSplashScreenAnimatedIcon">@drawable/revant_icon</item>\n        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>'));
const vars = await readFile(resolve(androidRoot,"variables.gradle"),"utf8");
if (Number(vars.match(/targetSdkVersion\s*=\s*(\d+)/)?.[1]??0)<36) throw new Error("La cible Play doit être Android 16 (API 36) ou supérieure.");
await writeFile(
  resolve(appRoot, "src/main/res/drawable/revant_icon.png"),
  await readFile(resolve(process.cwd(), "../../public/images/logo-revant-officiel-512.png")),
);
const code = process.env.REVANT_BUILD_NUMBER ?? "2";
if (!/^[1-9]\d{0,9}$/.test(code) || Number(code) > 2100000000) throw new Error("Numéro de build invalide.");
const { version } = JSON.parse(await readFile("package.json", "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Version invalide.");
const path = resolve(appRoot, "build.gradle");
const gradle = (await readFile(path, "utf8"))
  .replace(/versionCode \d+/, "versionCode " + code)
  .replace(/versionName "[^"]+"/, 'versionName "' + version + '"');
if (!gradle.includes('versionName "' + version + '"') || !gradle.includes("versionCode " + code))
  throw new Error("Version Gradle absente.");
await writeFile(path, gradle);

const { checkPushBuild } = await import("./verify-push.mjs");
const hasPush = checkPushBuild(appRoot, process.argv.includes("--require-push"));
console.log(hasPush
  ? "Android · Firebase et module push intégrés. La réception doit être testée sur téléphone."
  : "Android · APK de test sans Firebase. Les alertes restent disponibles dans le navigateur.");
