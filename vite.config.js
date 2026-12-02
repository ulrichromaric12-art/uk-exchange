import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: null,
      includeAssets: ["favicon.svg", "favicon.ico", "icons/*.png", "manifest.json"],
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,ico,woff2,json}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/assets\//, /^\/icons\//],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        // Ne pas mettre en cache Supabase ni CoinGecko : données privées et cours « en direct ».
        runtimeCaching: [],
      },
    }),
  ],
  test: {
    environment: "node",
    include: ["src/**/*.test.js"],
  },
});
