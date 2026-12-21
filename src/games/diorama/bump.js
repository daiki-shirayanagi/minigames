// 画面空間の微分で凹凸を付ける（手続きテクスチャ用）。h はワールド単位の高さ
import { positionView, normalView } from 'three/tsl';

export function screenBump(h, scale) {
  const n = normalView;
  const dpx = positionView.dFdx(), dpy = positionView.dFdy();
  const dhx = h.dFdx().mul(scale), dhy = h.dFdy().mul(scale);
  const r1 = dpy.cross(n), r2 = n.cross(dpx);
  const det = dpx.dot(r1);
  const grad = det.sign().mul(dhx.mul(r1).add(dhy.mul(r2)));
  return det.abs().mul(n).sub(grad).normalize();
}
