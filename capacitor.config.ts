import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The iPhone and Android apps. Their screens are built into the app
 * (`npm run app` → mobile/www); only data comes from the server, so the app
 * opens and trains without reception. A change to a screen reaches phones
 * with the next app version; a change on the server reaches them at once.
 */
const config: CapacitorConfig = {
  appId: "com.repup.app",
  appName: "RepUp",
  webDir: "mobile/www",
  backgroundColor: "#0a0d12",
  server: { androidScheme: "https", errorPath: "update.html" },
  ios: { contentInset: "never", preferredContentMode: "mobile", limitsNavigationsToAppBoundDomains: false },
  android: { allowMixedContent: false, minWebViewVersion: 105 },
  plugins: {
    SplashScreen: { launchAutoHide: true, launchShowDuration: 1500, backgroundColor: "#0a0d12", showSpinner: false },
    StatusBar: { style: "DARK", overlaysWebView: true },
    LocalNotifications: { smallIcon: "ic_stat_repup", iconColor: "#3D8BFD" },
  },
};
export default config;
