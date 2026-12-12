import { buildTerrain, type MapDef } from '../sim/maps';

export function renderPreview(def: MapDef, seed: number, px = 200): HTMLCanvasElement {
  const t = buildTerrain(def, seed, def.maxPlayers), S = def.size, n = t.n, cv = document.createElement('canvas');
  cv.width = cv.height = px; const g = cv.getContext('2d')!, img = g.createImageData(px, px);
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const x = (i / px) * S | 0, z = (j / px) * S | 0, k = z * n + x, h = t.h[k], l = Math.max(0.5, Math.min(1.5, (t.h[k + 1] - t.h[k + n]) * 0.5 + 1)), pv = t.paved[k], o = (j * px + i) * 4;
    let r: number, gg: number, b: number;
    if (h < t.waterLevel) { r = 24; gg = 70 + h * 6; b = 110; }
    else if (pv > 0.55) { r = 62; gg = 64; b = 70; }
    else if (pv > 0.3) { r = 120; gg = 118; b = 108; }
    else if (def.biome === 'desert') { r = 168 + h * 2; gg = 130 + h; b = 84; }
    else if (def.biome === 'urban') { r = 74 + h; gg = 96 + h; b = 62; }
    else { r = 66 + h * 2; gg = 100 + h * 1.5; b = 52 + h; }
    img.data[o] = r * l; img.data[o + 1] = gg * l; img.data[o + 2] = b * l; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const sc = px / S;
  for (const [k, x, z] of def.points) { g.fillStyle = k === 'rig' ? '#222' : '#f2b33d'; g.fillRect(x * sc - 2, z * sc - 2, 4, 4); }
  def.slots.forEach(([x, z], i) => { g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x * sc, z * sc, 5, 0, 6.3); g.stroke(); g.fill(); g.fillStyle = '#000'; g.font = 'bold 8px sans-serif'; g.textAlign = 'center'; g.fillText(String(i + 1), x * sc, z * sc + 3); });
  return cv;
}
