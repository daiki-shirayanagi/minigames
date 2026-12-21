import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// 入口は2つ:
//   index.html … ミニゲーム集（いつもの一覧）
//   frost.html … 極寒キャンプ単体版。ホーム画面に追加すると「極寒キャンプ」として起動する（frost.webmanifest）
// どちらも同じ Service Worker（sw.js）でオフライン対応・更新する。
// `vite build --mode portal` は itch.io / ふりーむ! 用の単体版（frost.html だけ、Service Worker なし）。
// zip にするのは tools/build-portal.mjs（npm run build:portal）。

// 単体版のページには、PWA プラグインが自動で入れるゲーム集の manifest ではなく、極寒キャンプの manifest を付ける
const frostManifest = (portal) => ({
  name: 'frost-manifest',
  enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler(html, ctx) {
      if (!ctx.path.endsWith('frost.html')) return html;
      html = html.replace(/<link rel="manifest"[^>]*>/g, '');
      return html.replace(/<link rel="frost-manifest"[^>]*>/, portal ? '' : '<link rel="manifest" href="./frost.webmanifest">');
    },
  },
});

export default defineConfig(({ mode }) => {
  const portal = mode === 'portal';
  return {
    base: './', // GitHub Pages のサブパスでも動くよう相対指定
    resolve: portal ? { alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/frost-app/pwa-stub.js', import.meta.url)) } } : {},
    build: {
      outDir: portal ? 'dist-portal' : 'dist',
      rollupOptions: {
        input: portal
          ? { frost: fileURLToPath(new URL('./frost.html', import.meta.url)) }
          : {
              main: fileURLToPath(new URL('./index.html', import.meta.url)),
              frost: fileURLToPath(new URL('./frost.html', import.meta.url)),
            },
      },
    },
    plugins: [
      svelte(),
      !portal && VitePWA({
        registerType: 'prompt', // 新しい版は「アップデートしますか？」で承諾されたときだけ切り替える
        // 教習所ドライブの物理エンジン(Rapier, wasm 同梱)が大きいので上限を上げる
        workbox: { globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,glb}'], globIgnores: ['og/**'], maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
          runtimeCaching: [
            // てのひら釣り堀の手の認識（MediaPipe の wasm とモデル、計20MB超）は同梱せず、初回に CDN から取って保存する
            {
              urlPattern: /^https:\/\/(cdn\.jsdelivr\.net\/npm\/@mediapipe\/|storage\.googleapis\.com\/mediapipe-models\/)/,
              handler: 'CacheFirst',
              options: { cacheName: 'mediapipe', expiration: { maxEntries: 12 }, cacheableResponse: { statuses: [0, 200] } },
            },
            // 箱庭の写真テクスチャ・モデルは重いので先読みせず、初めて開いた時に保存する
            { urlPattern: /\.(?:webp|gltf\.json)$/, handler: 'CacheFirst', options: { cacheName: 'diorama-assets', expiration: { maxEntries: 40 } } },
          ],
        },
        manifest: {
          name: 'Mini Games',
          short_name: 'MiniGames',
          description: '暇つぶし用の自作ミニゲーム集（オフライン対応）',
          lang: 'ja',
          start_url: './',
          scope: './',
          display: 'standalone',
          background_color: '#17143a',
          theme_color: '#17143a',
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
      frostManifest(portal), // PWA プラグインが manifest を入れた後に差し替える（順番が大事）
    ].filter(Boolean),
  };
});
