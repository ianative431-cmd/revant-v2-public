import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const appId = "ne.revant.marketplace";
const plugin = "@capacitor/push-notifications";

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    // Do not include JSON fragments from the local Firebase file in CI logs.
    throw new Error(
      "Fichier de configuration Android absent ou illisible. Vérifie le projet puis relance la synchronisation.",
    );
  }
}

export function checkPushBuild(root, requirePush = false) {
  const assets = join(root, "src/main/assets");
  const config = readJson(join(assets, "capacitor.config.json"));
  if (config.appId !== appId) throw new Error("Identifiant Android incorrect pour Revant.");
  const entries = readJson(join(assets, "capacitor.plugins.json"));
  const registered = entries.some(
    (entry) => entry.pkg === plugin && entry.classpath?.endsWith(".PushNotificationsPlugin"),
  );
  const included = readFileSync(join(root, "capacitor.build.gradle"), "utf8").includes(
    ":capacitor-push-notifications",
  );
  const filename = join(root, "google-services.json");
  if (!existsSync(filename)) {
    if (registered || included) throw new Error("Module push présent sans Firebase. Relance npm run sync.");
    if (requirePush) throw new Error("La distribution exige la configuration Firebase de Revant.");
    return false;
  }
  const services = readJson(filename);
  const project = services.project_info;
  const client = services.client?.find?.((c) => c.client_info?.android_client_info?.package_name === appId);
  const number = String(project?.project_number ?? "");
  if (
    !project?.project_id ||
    !/^\d+$/.test(number) ||
    !client?.client_info?.mobilesdk_app_id?.startsWith("1:" + number + ":android:") ||
    !client.api_key?.some?.((key) => typeof key.current_key === "string" && key.current_key.trim())
  ) {
    throw new Error(
      "Le fichier Firebase doit contenir le client Android ne.revant.marketplace du projet Revant.",
    );
  }
  if (!registered || !included)
    throw new Error("Module push Android incomplet. Relance npm run sync après ajout de Firebase.");
  return true;
}
