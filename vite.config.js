import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // works on the custom domain and under github.io/octopad-web
  build: { chunkSizeWarningLimit: 700 }, // three.js is one lazy chunk
});
