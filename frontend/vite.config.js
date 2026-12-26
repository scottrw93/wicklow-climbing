import { defineConfig } from 'vite';

export default defineConfig({
  // Keep the encoder next to its relative WASM files in the dev server.
  optimizeDeps: { exclude: ['@jsquash/webp'] },
});
