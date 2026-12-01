import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The dashboard calls the API on the same origin (`/v1/...`): Vite proxies it in
// development, and a reverse proxy does the same in docker compose. No CORS needed.
const API_URL = process.env.API_URL ?? 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@iot/shared': fileURLToPath(new URL('../../packages/shared/src/index.ts', import.meta.url)),
    },
  },
  build: {
    // Recharts is most of the bundle (~200 kB gzipped in total). Splitting it into more
    // chunks would not reduce what a first visit downloads, so the limit is raised instead.
    chunkSizeWarningLimit: 800,
  },
  server: {
    port: 5173,
    proxy: {
      '/v1': { target: API_URL, ws: true },
      '/health': API_URL,
      '/docs': API_URL,
    },
  },
});
