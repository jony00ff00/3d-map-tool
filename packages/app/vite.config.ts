import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';
import { servePacks } from './scripts/servePacks';

// GitHub Pages serves the site at /<repo>/. Override with BASE_PATH=/ for other hosts.
const base = process.env.BASE_PATH ?? '/3d-map-tool/';

export default defineConfig({
  base,
  plugins: [
    react(),
    servePacks(resolve(import.meta.dirname, '../../packs'), base),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: '3D Map Tool',
        short_name: '3D Map',
        description: 'Plot planes and ships over a 3D map, offline.',
        display: 'standalone',
        background_color: '#14181c',
        theme_color: '#14181c',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      injectManifest: {
        // App shell, all Cesium runtime files and the world overview pack.
        globPatterns: ['**/*.{html,js,css,json,png,jpg,svg,xml,wasm,pmtiles,geojson}', 'cesium/**/*'],
        maximumFileSizeToCacheInBytes: 60 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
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
