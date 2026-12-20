// itch.io / ふりーむ! に置く極寒キャンプ単体版の zip を作る。
//   npm run build:portal → dist-portal/frost-camp-web.zip
// ・中身は frost.html を index.html にしたもの（Service Worker なし、更新は配布先に zip を上げ直す）
// ・タイトル画面の「📲 アプリ版をホーム画面に追加」は github.io の単体版へ案内する
//   （配布先のサイトとはセーブが別になるため、続けて遊ぶならアプリ版を、という導線）
import { build } from 'vite';
import { rmSync, renameSync, existsSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const out = 'dist-portal';
rmSync(out, { recursive: true, force: true });
await build({ mode: 'portal', logLevel: 'warn' });
renameSync(join(out, 'frost.html'), join(out, 'index.html'));
// ミニゲーム集用の public/ の中身（ゲーム集のアイコン・manifest）は不要
for (const f of ['manifest.webmanifest', 'frost.webmanifest', 'og']) rmSync(join(out, f), { recursive: true, force: true });
for (const f of readdirSync(join(out, 'icons'))) if (!f.startsWith('frost-')) rmSync(join(out, 'icons', f));
const zip = 'frost-camp-web.zip';
if (existsSync(join(out, zip))) rmSync(join(out, zip));
execFileSync('zip', ['-qr', zip, '.', '-x', zip], { cwd: out });
const size = (statSync(join(out, zip)).size / 1024 / 1024).toFixed(1);
console.log(`${out}/${zip} (${size} MB)`);
