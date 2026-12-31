import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The iPhone and Android apps: a native shell around the live site, so a
 * deploy updates everyone at once. Reminders, haptics, sharing, sign-in and
 * the offline screen are native. CAP_SERVER_URL points a build elsewhere.
 */
const config: CapacitorConfig = {
  appId: "com.repup.app",
  appName: "RepUp",
  webDir: "mobile/www",
  backgroundColor: "#0a0d12",
  server: {
    url: process.env.CAP_SERVER_URL || "https://workout-app-jade-theta.vercel.app",
    errorPath: "offline.html",
    androidScheme: "https",
  },
  ios: { contentInset: "never", preferredContentMode: "mobile", limitsNavigationsToAppBoundDomains: false },
  android: { allowMixedContent: false },
  plugins: {
    SplashScreen: { launchAutoHide: true, launchShowDuration: 1500, backgroundColor: "#0a0d12", showSpinner: false },
    StatusBar: { style: "DARK", overlaysWebView: true },
    LocalNotifications: { smallIcon: "ic_stat_repup", iconColor: "#3D8BFD" },
  },
};
export default config;
