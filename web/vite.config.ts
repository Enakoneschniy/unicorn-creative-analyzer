import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// why: this config lives in web/ — Vite's `root` defaults to the config dir.
// Run `vite` from web/ (via `cd web && vite`) so root resolution works without
// extra flags. outDir is resolved against root, so '../dist' becomes <repo>/dist
// which wrangler.toml's [assets] points at.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    sourcemap: true,
  },
  server: {
    port: 5173,
    proxy: {
      // why: dev-only proxy. In prod the Worker serves /api/* itself.
      '/api': 'http://localhost:8787',
    },
  },
});
