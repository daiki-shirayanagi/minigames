# Mini Games

自作ミニゲームの PWA（オフライン対応）。Svelte 5 + Vite + vite-plugin-pwa。

```bash
npm install
npm run dev      # 開発
npm run build    # dist/ に出力
```

## ゲームの追加
1. `src/games/Foo.svelte` を作る（`let { game } = $props()` で色などを受け取れる）
2. `src/games/index.js` に1件追加:
   `{ id: 'foo', genre: 'puzzle', title: 'Foo', desc: '説明', emoji: '🎲', color: '#7cc4ff', load: () => import('./Foo.svelte') }`
   `genre` は同ファイル先頭の `genres` の id（トップページのジャンル分けに使う）
   自作のオリジナル作品は `original: true` を付けるとトップ最上段に常時表示（それ以外は「定番ゲーム」として折りたたみ）
3. 「←」のすぐ後に `<ShareButton {game} />`（`src/ShareButton.svelte`）を置く
4. タイトル画面があるゲームは、`titled: true` を付けて、始めたときに `countPlay(game)`（`src/stats.js`）を呼ぶ。ないゲームは開いたときに自動で数える
5. 遊ぶ前のホーム画面（タイトルやメニュー）があるゲームは、`home: true` を付けて、`askAtHome(() => ホーム画面にいるか)`（`src/pwa.svelte.js`）を呼ぶ。アップデートの確認がそこに出る。ないゲームは、始まる前に自動で出る
6. push（Service Worker はビルド時に自動生成・自動更新）

## ドライブシミュレーターのコース・車両の追加
- コース: `src/games/driving/` に場所を作る関数を書き、`courses.js` の `COURSES` に1件足す（見本は `school.js` `mountain.js` `warehouse.js`）
- 車両: `src/games/driving/vehicles.js` の `VEHICLES` に諸元、`builders` にモデルを足し、コースの `vehicles` に id を書く

## デザインシステム
`src/ds.css` に色・文字・余白・角丸のトークンと共通部品（`.btn` `.pill` `.cart` `.topbar`）。
ショーケースは公開サイトの `#/design`（ランチャー下部のリンク）で見られる。

## 公開（GitHub Pages）
Settings → Pages → Source を **GitHub Actions** にする。`main` への push で
`.github/workflows/deploy.yml` がビルドして配信する。全パスが相対指定なのでサブパスでも動く。

## 機内で遊ぶには
搭乗前に一度オンラインで開く（「オフラインで遊べます」と出ればキャッシュ済み）。
一覧や極寒キャンプのタイトル画面の「📲 アプリをインストール」から。iPhone: Safari → 共有 → ホーム画面に追加 / Android: Chrome → インストール。

## 著作権・転載について
© 2026 daiki-shirayanagi. All rights reserved.
このリポジトリのゲーム（極寒キャンプほか）とソースコードはオープンソースではありません。
無断での転載・再配布・改変版の公開・販売を禁じます。詳しくは [LICENSE](LICENSE)。
公式の配布先は https://daiki-shirayanagi.github.io/minigames/ と、itch.io・ふりーむ! の公式ページだけです。
