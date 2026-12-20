// 著作権表示と、公式に配布している場所。権利者の表示名はここだけで変える
export const HOLDER = 'daiki-shirayanagi';
export const COPYRIGHT = `© 2026 ${HOLDER}`;
export const HOME_URL = 'https://daiki-shirayanagi.github.io/minigames/';

// 公式の配布先（github.io、itch.io、ふりーむ!）と手元の開発環境。
// これ以外のサイトで動いていたら「公式版はこちら」を出す（ファイルを直接開いたときは出さない）
const OFFICIAL = [
  /^daiki-shirayanagi\.github\.io$/,
  /(^|\.)itch\.io$/, /(^|\.)itch\.zone$/, /(^|\.)hwcdn\.net$/,
  /(^|\.)freem\.ne\.jp$/,
  /^localhost$/, /^127\.0\.0\.1$/, /^\[::1\]$/,
];
export const unofficial = typeof location !== 'undefined' && /^https?:$/.test(location.protocol) &&
  !OFFICIAL.some((r) => r.test(location.hostname));

const K = 'mg-d5a578d72916';
if (typeof document !== 'undefined') document.documentElement.dataset.k = K;
