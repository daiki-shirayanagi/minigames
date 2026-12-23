// ゲーム画面を離れる前に確認をはさむための入口。
// ゲームが leave.guard に関数を入れると、ブラウザの「戻る」などで別の画面へ移ろうとしたとき App.svelte が呼ぶ。
// true を返すと移動を取り消して、今の画面にとどまる。
export const leave = { guard: null };
