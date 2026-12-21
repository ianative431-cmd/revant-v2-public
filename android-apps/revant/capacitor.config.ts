import { existsSync } from "node:fs";
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ne.revant.marketplace',
  appName: 'Revant',
  webDir: 'www',
  server: {
    url: 'https://revant-v2-ui-premium.onrender.com/?source=android-app',
    errorPath: 'offline.html',
    cleartext: false,
    androidScheme: 'https'
  },
  plugins: { PushNotifications: { presentationOptions: ["alert"] } },
  // A build without a Firebase configuration must never call FirebaseMessaging.
  includePlugins: ["@capacitor/app","@capacitor/browser",...(existsSync("android/app/google-services.json")?["@capacitor/push-notifications"]:[])],
  android: { allowMixedContent: false }
};
export default config;
