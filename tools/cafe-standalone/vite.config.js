// 単体版のビルド: npx vite build -c tools/cafe-standalone/vite.config.js
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
export default defineConfig({
  root: here,
  base: './',
  plugins: [svelte()],
  resolve: { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./pwa-stub.js', import.meta.url)) } },
  build: { outDir: fileURLToPath(new URL('../../dist-cafe', import.meta.url)), emptyOutDir: true, chunkSizeWarningLimit: 2000 },
});
