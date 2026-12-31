import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import path from "node:path";

export default defineConfig({
  server: { host: "::", port: 8080 },
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Stamply · Fidelidade digital",
        short_name: "Stamply",
        description: "Selos digitais e recompensas nos seus restaurantes e cafés favoritos.",
        lang: "pt-BR",
        // id fixo: quem já instalou continua com o mesmo app
        id: "/",
        start_url: "/app",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#1F2A44",
        theme_color: "#FF7A00",
        categories: ["food", "lifestyle", "shopping"],
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ],
        shortcuts: [
          { name: "Escanear QR", url: "/app/escanear", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
          { name: "Meus selos", url: "/app/selos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }
        ]
      },
      workbox: {
        navigateFallback: "/index.html",
        // handlers de push e de clique na notificação (public/sw-push.js)
        importScripts: ["sw-push.js"],
        // nunca guardar em cache as chamadas ao Supabase: saldos e QRs precisam ser sempre atuais
        runtimeCaching: [
          { urlPattern: ({ url }) => url.hostname.endsWith("supabase.co"), handler: "NetworkOnly" },
          {
            urlPattern: ({ url }) => url.origin === "https://fonts.gstatic.com" || url.origin === "https://fonts.googleapis.com",
            handler: "CacheFirst",
            options: { cacheName: "fonts", expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } }
          }
        ]
      }
    })
  ]
});
