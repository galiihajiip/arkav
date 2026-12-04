/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/icon.svg"],
      manifest: {
        name: "REGAIN — Latihan Pemulihan Stroke",
        short_name: "REGAIN",
        description: "Pendamping latihan pemulihan pasca-stroke di rumah, dengan AI di perangkat Anda.",
        lang: "id",
        theme_color: "#0f5c4d",
        background_color: "#fbfaf7",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallbackDenylist: [/^\/api\//],
        // The app shell is precached; the large MediaPipe runtime (~15 MB) and models (5–9 MB) are cached on first use
        // so exercises keep working offline afterwards without a huge first install.
        globIgnores: ["mediapipe/**", "models/**"],
        runtimeCaching: [
          { urlPattern: /^\/api\//, handler: "NetworkOnly" },
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/mediapipe/") || url.pathname.startsWith("/models/"),
            handler: "CacheFirst",
            options: { cacheName: "regain-ai-models", expiration: { maxEntries: 20 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
  server: { proxy: { "/api": "http://localhost:8000" } },
  test: { environment: "jsdom", globals: false, setupFiles: ["./tests/setup.ts"] },
});
