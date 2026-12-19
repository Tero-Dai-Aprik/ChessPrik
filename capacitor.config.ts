import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.chessdark.app",
  appName: "Chess Rush",
  webDir: "dist",
  server: { androidScheme: "https", cleartext: true },
};

export default config;
