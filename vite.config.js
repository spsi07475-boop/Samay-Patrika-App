import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => {
  const appMode = mode === "admin" ? "admin" : "user";
  return {
    plugins: [react()],
    define: {
      "import.meta.env.VITE_APP_MODE": JSON.stringify(appMode),
    },
    // base './' is required for Capacitor — makes all asset paths relative
    // so the WebView inside the APK can load them from the local filesystem.
    base: "./",
    build: {
      outDir: mode === "admin" ? "dist-admin" : "dist-user",
      // Increase chunk size warning limit for Capacitor bundling
      chunkSizeWarningLimit: 800,
    },
  };
});
