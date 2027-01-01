import { defineConfig } from 'vite';

// base: './' — build działa też z pliku (file://), bez serwera.
// --mode single: wszystko w jednym pliku JS (Rapier też), dla wersji jednoplikowej.
export default defineConfig(({ mode }) => ({
  base: './',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    ...(mode === 'single' ? { outDir: 'dist-single', modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } } : {}),
  },
}));
