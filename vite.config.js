import { defineConfig } from 'vite';

// GitHub Pages serves the site from /<repo-name>/, so the deploy workflow sets
// BASE_PATH. Locally (npm run dev / build) it stays at the root.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  build: {
    chunkSizeWarningLimit: 1200,
  },
});
