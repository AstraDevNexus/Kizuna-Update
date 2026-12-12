import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.kizuna.mobile",
  appName: "Kizuna",
  webDir: "../web/dist",
  backgroundColor: "#0c0a24", // no white flash while the web view loads
  server: { androidScheme: "https" },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false, // privacy: no remote inspection of a release build
  },
  plugins: {
    // Edge-to-edge is enforced on modern Android. "native" makes env(safe-area-inset-*) report real values;
    // the web layout already pads itself with those (viewport-fit=cover).
    SystemBars: { insetsHandling: "native", initialViewportFitValueHint: "cover", style: "DARK" },
    LocalNotifications: { smallIcon: "ic_stat_kizuna", iconColor: "#8B5CF6" },
  },
};
export default config;
