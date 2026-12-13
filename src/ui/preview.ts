import { buildTerrain, type MapDef } from '../sim/maps';

const previewCache = new Map<string, HTMLCanvasElement>();
const BASE_PX = 320;

function buildPreviewCanvas(def: MapDef, seed: number): HTMLCanvasElement {
  const key = `${def.id}:${seed}`, hit = previewCache.get(key);
  if (hit) return hit;
  const px = BASE_PX, t = buildTerrain(def, seed, def.maxPlayers), S = def.size, n = t.n, cv = document.createElement('canvas');
  cv.width = cv.height = px; const g = cv.getContext('2d')!, img = g.createImageData(px, px), band = new Int16Array(px * px), STEP = 6;
  const at = (i: number, j: number) => ((j / px) * S | 0) * n + ((i / px) * S | 0);
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) { const k = at(i, j); band[j * px + i] = t.h[k] < t.waterLevel ? -1 : t.paved[k] > 0.3 ? -2 : Math.floor(t.h[k] / STEP); }
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const k = at(i, j), q = j * px + i, bd = band[q], h = bd >= 0 ? bd * STEP + STEP / 2 : t.h[k], sl = (t.h[k + 1] - t.h[k + n]) * 0.5 + 1, l = sl > 1.12 ? 1.2 : sl < 0.88 ? 0.76 : 1, pv = t.paved[k], o = q * 4;
    const nbR = i + 1 < px ? band[q + 1] : bd, nbD = j + 1 < px ? band[q + px] : bd;
    if (bd !== -2 && ((nbR !== bd && nbR !== -2) || (nbD !== bd && nbD !== -2))) { img.data[o] = 16; img.data[o + 1] = 18; img.data[o + 2] = 14; img.data[o + 3] = 255; continue; }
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
  previewCache.set(key, cv);
  return cv;
}

export function renderPreview(def: MapDef, seed: number, px = 200): HTMLCanvasElement {
  const src = buildPreviewCanvas(def, seed), cv = document.createElement('canvas');
  cv.width = cv.height = px;
  cv.getContext('2d')!.drawImage(src, 0, 0, px, px);
  return cv;
}
