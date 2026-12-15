// 試し版では Service Worker を使わない（アーティファクトの枠では登録できない）
export function registerSW() { return () => {}; }
