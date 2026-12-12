import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/hf-api': {
        target: 'https://router.huggingface.co',
        changeOrigin: true,
        rewrite: (path: string) => path.replace(/^\/hf-api/, ''),
      }
    }
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192x192.png', 'icon-512x512.png'],
      // Override the strict 2MB default sizing limit to allow Vercel to cache heavy WASM pipelines offline
      workbox: {
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 35000000, // 35 MiB
        globPatterns: [
          '**/*.{js,css,html,ico,png,svg,webp,woff,woff2,json}',
        ],
        // The 21 MB ONNX runtime is intentionally not precached on install.
        // It is cached the first time the Transformers-powered feature is used.
        runtimeCaching: [
          {
            urlPattern: /\.wasm$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'sudarshan-wasm',
              expiration: {
                maxEntries: 4,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
          {
            urlPattern: /\/ml-models\/.*\.(json|bin)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'sudarshan-ml-models',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
            },
          },
        ],
      },
      manifest: {
        name: 'Sudarshan · Disaster Command',
        short_name: 'Sudarshan',
        description: 'A chakra-inspired disaster command centre for India with live feeds, on-device risk models, and the Saarthi copilot.',
        theme_color: '#141a33',
        background_color: '#f7f2e7',
        display: 'standalone',
        orientation: 'portrait',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: '/icon-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: '/icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    env: {
      NODE_ENV: "test",
    },
  },
}));
