import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Builds straight into ../dist so `node app.js` serves it.
// emptyOutDir is false on purpose (dist/ also holds brand files); scripts/clean-dist.cjs removes stale assets after each build.
export default defineConfig({
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: false, target: 'es2019', cssCodeSplit: false, chunkSizeWarningLimit: 400 },
  server: { host: 'localhost', proxy: { '/api': 'http://localhost:3000', '/brand': 'http://localhost:3000', '/manifest.webmanifest': 'http://localhost:3000', '/live': { target: 'ws://localhost:3000', ws: true } } },
})
