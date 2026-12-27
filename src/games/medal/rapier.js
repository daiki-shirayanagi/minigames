// 物理エンジン。計算が速い SIMD 版を使い、対応していない古い端末では通常版にする
export async function loadPhysics() {
  // v128 を1つ使うだけの最小の wasm が通るかで判定する
  const simd = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]));
  const R = (simd ? await import('@dimforge/rapier3d-simd-compat') : await import('@dimforge/rapier3d-compat')).default;
  await R.init();
  return R;
}
