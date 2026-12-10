import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// GitHub Pages serves the site at /<repo>/. Override with BASE_PATH=/ for other hosts.
const base = process.env.BASE_PATH ?? '/3d-map-tool/';

export default defineConfig({
  base,
  plugins: [react()],
  define: {
    // Cesium loads workers and assets relative to this URL.
    CESIUM_BASE_URL: JSON.stringify(`${base}cesium/`),
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
    rollupOptions: {
      input: {
        editor: resolve(import.meta.dirname, 'index.html'),
        viewer: resolve(import.meta.dirname, 'viewer/index.html'),
      },
    },
  },
});
