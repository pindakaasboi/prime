import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  // Firebase is one lazy-loaded chunk (~190 kB gzipped), cached by the service worker.
  build: { chunkSizeWarningLimit: 700 },
});
