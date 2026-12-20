// itch.io / ふりーむ! 用のビルドでは Service Worker を使わない（配布先のサイトが更新を配る）
export function registerSW() { return () => {}; }
