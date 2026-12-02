import { defineConfig } from 'vite';

export default defineConfig({
  base: '/Calligraphy-Bobbin/',
  build: {
    outDir: 'dist',
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
