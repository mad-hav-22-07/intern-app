import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@shared': decodeURIComponent(new URL('./shared', import.meta.url).pathname),
      '@': decodeURIComponent(new URL('./src', import.meta.url).pathname),
    },
  },
  // Live, each file is a call to Lambda, which runs only 40 at once. So tiny files are joined.
  build: { rollupOptions: { output: { experimentalMinChunkSize: 5000 } } },
  // `src/lib/engine.ts` and `python.ts` import files in their workers, so those are modules. Tree-shaking drops
  // arguments that TypeScript's compiler needs, and it then fails on every program.
  worker: { format: 'es', rollupOptions: { treeshake: false } },
  // Bundled for `npm run dev`, SQLite can't find its .wasm file. TypeScript is named so that its first use doesn't
  // reload the page.
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'], include: ['typescript'] },
  server: {
    // Not `localhost`: on some machines that listens on IPv6 only and Chrome can't reach it.
    host: '127.0.0.1',
    port: Number(process.env.WEB_PORT ?? 5173),
    proxy: { '/api': `http://127.0.0.1:${process.env.API_PORT ?? 8787}` },
  },
})
