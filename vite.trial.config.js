// 極寒キャンプ 軽量化テスト版のビルド（npx vite build -c vite.trial.config.js → dist-trial/）
import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('./trial', import.meta.url)),
  base: './',
  plugins: [svelte()],
  resolve: { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./trial/pwa-stub.js', import.meta.url)) } },
  build: { outDir: fileURLToPath(new URL('./dist-trial', import.meta.url)), emptyOutDir: true },
});
