import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// These two headers let the counter use several processor cores. vercel.json sets the same ones for the real site.
const isolated = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}
const api = { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8000', changeOrigin: false } }

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'icon-192.png', 'shed.svg'],
      manifest: {
        name: 'Hen counter',
        short_name: 'Hens',
        description: 'Count your hens and eggs with your phone.',
        display: 'standalone',
        start_url: '/',
        background_color: '#0f3d2a',
        theme_color: '#0f3d2a',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      workbox: {
        // The app itself is saved at once. The counting model and its engine are large, so they are saved when first used.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\.(onnx|wasm)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'hen-model', expiration: { maxEntries: 6 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  server: { headers: isolated, proxy: api },
  preview: { headers: isolated, proxy: api },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
})
