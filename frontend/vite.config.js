import { duplicatePhotos } from './scripts/duplicates.mjs';
import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    __DUPLICATE_PHOTOS__: JSON.stringify(
      duplicatePhotos(process.env.VITE_GUIDE_PREVIEW ? '../build/preview-input/photos' : 'public/photos'),
    ),
  },
  esbuild: { jsx: 'automatic' },
  // Keep the encoder next to its relative WASM files in the dev server.
  optimizeDeps: { exclude: ['@jsquash/webp'] },
});
