import { defineConfig } from 'vite';

// base: './' — build działa też z pliku (file://), bez serwera.
export default defineConfig({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
  },
});
