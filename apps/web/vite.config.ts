/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import pkg from "./package.json" with { type: "json" };

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(`${pkg.version}+${process.env.REGAIN_BUILD ?? "local"}`) },
  plugins: [
    react(),
    VitePWA({
      // Custom service worker (src/sw.ts): precache + model cache + Background Sync for the offline outbox.
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png", "icons/badge-96.png", "favicon.ico", "brand/regain-wordmark-green.svg"],
      injectManifest: {
        // The large MediaPipe runtime (~15 MB), models (5–40 MB) and ONNX Runtime are cached on first use instead.
        globIgnores: ["mediapipe/**", "models/**", "ort/**"],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest}"],
      },
      manifest: {
        id: "/",
        name: "REGAIN — Latihan Pemulihan Stroke",
        short_name: "REGAIN",
        description: "Pendamping latihan pemulihan pasca-stroke di rumah, dengan AI di perangkat Anda.",
        lang: "id",
        dir: "ltr",
        theme_color: "#366452",
        background_color: "#fbfaf7",
        display: "standalone",
        orientation: "any",
        start_url: "/",
        scope: "/",
        categories: ["health", "medical", "lifestyle"],
        icons: [
          { src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml" },
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Darurat / Emergency", url: "/#/darurat", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
          { name: "Mulai latihan / Start exercise", url: "/#/latihan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
  // Module workers (vision, speech); the speech worker lazy-loads transformers.js, which needs code splitting.
  worker: { format: "es" },
  server: { proxy: { "/api": "http://localhost:8000" } },
  test: { environment: "jsdom", globals: false, setupFiles: ["./tests/setup.ts"], exclude: ["**/node_modules/**", "e2e/**"] },
});
