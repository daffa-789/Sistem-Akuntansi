import { defineConfig, loadEnv } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import path from 'node:path'

// Hasil build ditulis ke internal/web/dist supaya bisa disajikan oleh server
// Bun (lihat server/index.ts & server/http/router.ts). Folder ini juga menjadi
// folder kerja default ketika server berjalan dari repo.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Port API Bun dipilih scripts/dev.mjs setelah backend benar-benar bind; tanpa
  // nilai itu tidak ada proxy yang masuk akal, jadi lebih baik diberi tahu.
  const apiPort = Number(env.VITE_API_PORT || env.PORT || 0)
  if (!apiPort) {
    console.log('[vite] VITE_API_PORT kosong: /api tidak diproksikan. Jalankan `npm run dev`.')
  }
  return {
    plugins: [svelte()],
    resolve: {
      // Test Vitest (jsdom) butuh runtime client Svelte, bukan server.
      conditions: ['browser'],
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
        '@shared': path.resolve(import.meta.dirname, './shared')
      }
    },
    server: {
      // 0 = sistem yang memilih port, jadi `npm run dev` tidak lagi merebut 3000
      // yang merupakan port default semua proyek Vite lain di mesin ini.
      port: Number(env.VITE_PORT || 0),
      strictPort: false,
      proxy: apiPort
        ? { '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: true } }
        : undefined
    },
    build: {
      outDir: 'internal/web/dist',
      emptyOutDir: true
    },
    test: { environment: 'node', globals: true, include: ['src/**/*.test.{ts,tsx,js}'] }
  } as any
})
