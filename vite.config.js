import { defineConfig } from 'vite';

export default defineConfig({
  root: 'frontend',
  server: {
    port: 5173,
    strictPort: false,
    host: true,
  },
  build: {
    outDir: '../dist',
    emptyOutDir: true,
  },
});
