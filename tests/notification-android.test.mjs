import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkPushBuild } from "../android-apps/revant/scripts/verify-push.mjs";

test("l’APK sans Firebase reste réservé aux essais et la distribution vérifie le client et le module", (t) => {
  const root = mkdtempSync(join(tmpdir(), "revant-fixture-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const assets = join(root, "src/main/assets");
  mkdirSync(assets, { recursive: true });
  const appId = "ne.revant.marketplace";
  const save = (file, value) => writeFileSync(file, JSON.stringify(value));
  save(join(assets, "capacitor.config.json"), { appId });
  const plugins = join(assets, "capacitor.plugins.json");
  const gradle = join(root, "capacitor.build.gradle");
  save(plugins, []);
  writeFileSync(gradle, "");
  assert.equal(checkPushBuild(root), false);
  assert.throws(() => checkPushBuild(root, true), /distribution/);
  const file = join(root, "google-services.json");
  const config = {
    project_info: { project_number: "123", project_id: "local-only" },
    client: [
      {
        client_info: {
          android_client_info: { package_name: appId },
          mobilesdk_app_id: "1:123:android:local",
        },
        api_key: [{ current_key: "fixture" }],
      },
    ],
  };
  save(file, config);
  assert.throws(() => checkPushBuild(root), /incomplet/);
  save(plugins, [
    {
      pkg: "@capacitor/push-notifications",
      classpath: "com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin",
    },
  ]);
  assert.throws(() => checkPushBuild(root), /incomplet/);
  writeFileSync(gradle, "implementation project(':capacitor-push-notifications')");
  assert.equal(checkPushBuild(root, true), true);
  config.client[0].client_info.android_client_info.package_name = "other.app";
  save(file, config);
  assert.throws(() => checkPushBuild(root, true), /ne.revant.marketplace/);
  writeFileSync(file, "invalid fixture");
  assert.throws(
    () => checkPushBuild(root, true),
    (err) => !err.message.includes("fixture"),
  );
});
