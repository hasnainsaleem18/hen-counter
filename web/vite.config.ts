import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

// These two headers let the counter use several processor cores. vercel.json sets the same ones for the real site.
const isolated = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}
/** The finished app on a laptop gets every header of the real site, so that the browser tests notice a rule that is too strict. */
function realHeaders(): Record<string, string> {
  const site = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const everywhere = site.headers.find((rule) => rule.source === '/(.*)')!
  return Object.fromEntries(everywhere.headers.map(({ key, value }) => [key, value]))
}
const api = { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8000', changeOrigin: false } }

export default defineConfig(({ isPreview }) => ({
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
        // The app itself is saved at once, with the small .mjs file that starts the counting engine. The model and the
        // engine (.onnx, .wasm) are large: src/counter/saved-file.ts alone saves them, when they are first used.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2}'],
        // Only other sites show this picture, and only Google reads the file that proves whose site this is.
        globIgnores: ['share.png', 'google*.html'],
        navigateFallbackDenylist: [/^\/api\//],
        // On the very first visit too, the open page gets its files from the phone when the internet goes away.
        clientsClaim: true,
      },
    }),
  ],
  define: {
    // Vercel says which site this is and which commit it was made from.
    'import.meta.env.VITE_SITE': JSON.stringify(process.env.VERCEL_ENV === 'production' ? 'production' : 'test'),
    'import.meta.env.VITE_RELEASE': JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA ?? 'laptop'),
  },
  // With these a report about a problem shows the real lines. The code is public anyway. Phones do not load them.
  build: { sourcemap: true },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  worker: { format: 'es' },
  server: { headers: isolated, proxy: api },
  preview: { headers: isPreview ? realHeaders() : isolated, proxy: api },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
}))
