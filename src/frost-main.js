// 極寒キャンプ単体版（frost.html）の入口。ホーム画面に追加すると「極寒キャンプ」として起動する。
// セーブ（localStorage）は同じサイトのミニゲーム集と共通なので、どちらから遊んでも続きから遊べる。
import { mount } from 'svelte';
import './ds.css';
import { initInstall } from './frost-app/install.svelte.js';
import { pwa } from './pwa.svelte.js';
import FrostApp from './frost-app/FrostApp.svelte';
import './wakelock.js';
import { initStats } from './stats.js';

initInstall({ frostOnly: true });
initStats({ frostOnly: true });
pwa.frostOnly = true; // 単体版ではタイトル画面でだけアップデートを確認する
mount(FrostApp, { target: document.getElementById('app') });
