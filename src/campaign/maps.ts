import { MAPS, type MapDef } from '../sim/maps';
import { smooth } from '../sim/rng';
import type { Terrain } from '../sim/terrain';
import './maps2';

type P = [number, number];
const seg = (x: number, z: number, [ax, az]: P, [bx, bz]: P) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
  return Math.hypot(x - ax - dx * k, z - az - dz * k);
};
const line = (pts: P[], x: number, z: number) => { let d = 1e9; for (let i = 1; i < pts.length; i++) d = Math.min(d, seg(x, z, pts[i - 1], pts[i])); return pts.length === 1 ? Math.hypot(x - pts[0][0], z - pts[0][1]) : d; };
const each = (t: Terrain, fn: (x: number, z: number, k: number) => void) => { for (let j = 0; j < t.n; j++) for (let i = 0; i < t.n; i++) fn(i, j, j * t.n + i); };

// Generator hills are damped to gentle rolling ground so hand-laid features read clearly.
const damp = (t: Terrain) => each(t, (_x, _z, k) => { t.h[k] = Math.max(t.waterLevel + 2.2, 8 + (t.h[k] - 11) * 0.3); });
const raise = (t: Terrain, pts: P[], hw: number, h: number, soft = 0.6) => each(t, (x, z, k) => { const d = line(pts, x, z); if (d < hw) t.h[k] += h * (1 - smooth(hw * soft, hw, d)); });
const level = (t: Terrain, pts: P[], hw: number, h: number, edge = 6) => each(t, (x, z, k) => { const d = line(pts, x, z); if (d < hw + edge) t.h[k] += (h - t.h[k]) * (1 - smooth(hw, hw + edge, d)); });
const pave = (t: Terrain, pts: P[], hw: number, v = 0.42) => each(t, (x, z, k) => { if (line(pts, x, z) < hw && t.paved[k] < v) t.paved[k] = v; });
const river = (t: Terrain, pts: P[], hw: number, crossings: P[]) => {
  const bed = t.waterLevel - 1.3, deck = t.waterLevel + 0.7;
  each(t, (x, z, k) => {
    const d = line(pts, x, z); if (d > hw + 7) return;
    const c = Math.min(1e9, ...crossings.map(([cx, cz]) => Math.hypot(x - cx, z - cz))), target = bed + (deck - bed) * (1 - smooth(5, 8, c));
    t.h[k] += (target - t.h[k]) * (1 - smooth(hw, hw + 7, d));
  });
};
// Everything is lifted by h except the open mask (canyon floors, bases, points): sheer walls the nav treats as impassable.
const mesa = (t: Terrain, h: number, channels: P[][], hw: number, open: [number, number, number][]) => each(t, (x, z, k) => {
  let m = 0;
  for (const c of channels) m = Math.max(m, 1 - smooth(hw, hw + 5, line(c, x, z)));
  for (const [ox, oz, r] of open) m = Math.max(m, 1 - smooth(r, r + 6, Math.hypot(x - ox, z - oz)));
  t.h[k] += h * (1 - m);
});
const ring = (t: Terrain, cx: number, cz: number, r0: number, r1: number) => each(t, (x, z, k) => {
  const d = Math.hypot(x - cx, z - cz), w = (1 - smooth(r1, r1 + 8, d)) * smooth(r0 - 8, r0, d);
  t.h[k] += (t.waterLevel - 1.6 - t.h[k]) * w;
});

export const CAMPAIGN_MAPS: MapDef[] = [
  { id: 'm_ashford', name: 'Ashford Crossing', desc: 'A river valley with a single stone bridge.', size: 288, maxPlayers: 2, biome: 'temperate', hidden: true,
    slots: [[48, 144], [240, 144]], points: [['rig', 204, 92], ['rig', 96, 214], ['supply', 116, 54]],
    sculpt(t) {
      damp(t);
      river(t, [[148, -10], [140, 60], [154, 120], [151, 170], [142, 230], [150, 300]], 9, [[152, 144]]);
      level(t, [[132, 144], [172, 144]], 4, t.waterLevel + 0.9, 3); pave(t, [[60, 144], [232, 144]], 3.2); pave(t, [[204, 92], [204, 144]], 2.4);
    } },
  { id: 'm_irongate', name: 'Iron Gate Pass', desc: 'Two mountain walls and the pass between them.', size: 288, maxPlayers: 2, biome: 'temperate', hidden: true,
    slots: [[144, 250], [144, 38]], points: [['rig', 64, 114], ['rig', 226, 232], ['supply', 144, 150]],
    sculpt(t) {
      damp(t);
      raise(t, [[10, 64], [64, 114], [90, 190]], 34, 20); raise(t, [[278, 64], [222, 118], [198, 190]], 34, 22);
      pave(t, [[144, 60], [144, 236]], 3);
    } },
  { id: 'm_viper', name: 'Viper Canyon', desc: 'Sheer mesas cut by narrow dry canyons.', size: 320, maxPlayers: 2, biome: 'desert', hidden: true,
    slots: [[44, 276], [276, 44]], points: [['rig', 118, 100], ['rig', 252, 188]],
    sculpt(t) {
      damp(t);
      const A: P[] = [[44, 276], [110, 230], [150, 182], [210, 140], [276, 44]], Bc: P[] = [[150, 182], [118, 100], [66, 56]], C: P[] = [[210, 140], [252, 188], [290, 270]];
      mesa(t, 13, [A, Bc, C], 9, [[44, 276, 52], [276, 44, 52], [150, 182, 18], [252, 188, 28], [118, 100, 22], [66, 56, 20], [196, 184, 14], [158, 132, 14]]);
      pave(t, A, 2.6, 0.32);
    } },
  { id: 'm_hollow', name: 'Hollow Plateau', desc: 'A fortified table-land ringed by cliffs and two ramps.', size: 320, maxPlayers: 2, biome: 'temperate', hidden: true,
    slots: [[48, 272], [272, 48]], points: [['rig', 128, 150], ['rig', 176, 104], ['supply', 236, 236], ['supply', 84, 84]],
    sculpt(t) {
      damp(t);
      const cx = 168, cz = 148, R = 74, ramps = [Math.atan2(272 - cz, 48 - cx), Math.atan2(48 - cz, 272 - cx)];
      each(t, (x, z, k) => {
        const d = Math.hypot(x - cx, z - cz), a = Math.atan2(z - cz, x - cx);
        const ramp = Math.max(...ramps.map((r) => 1 - smooth(0.12, 0.24, Math.abs(Math.atan2(Math.sin(a - r), Math.cos(a - r))))));
        const steep = 1 - smooth(R * 0.78, R, d), gentle = 1 - smooth(R * 0.6, R * 1.55, d);
        t.h[k] += 15 * (steep * (1 - ramp) + gentle * ramp);
      });
    } },
  { id: 'm_isles', name: 'Lotus Isles', desc: 'An island fortress in a lake, reached by two causeways.', size: 320, maxPlayers: 2, biome: 'temperate', hidden: true,
    slots: [[56, 264], [228, 92]], points: [['rig', 228, 236], ['rig', 96, 150], ['supply', 120, 250]],
    sculpt(t) {
      damp(t);
      ring(t, 228, 92, 62, 112);
      for (const c of [[[96, 92], [176, 92]], [[228, 220], [228, 146]]] as P[][]) { level(t, c, 4.5, t.waterLevel + 0.9, 3); pave(t, c, 3.4); }
    } },
  { id: 'm_quarter', name: 'The Old Quarter', desc: 'A walled market district between four desert camps.', size: 320, maxPlayers: 4, biome: 'desert', hidden: true,
    slots: [[44, 44], [276, 44], [44, 276], [276, 276]], points: [['plant', 160, 160], ['rig', 122, 160], ['rig', 198, 160]],
    sculpt(t) {
      damp(t);
      each(t, (x, z, k) => { const d = Math.max(Math.abs(x - 160), Math.abs(z - 160)); if (d < 62) { t.h[k] += (8 - t.h[k]) * (1 - smooth(54, 62, d)); if (d < 54) t.paved[k] = Math.max(t.paved[k], 0.3); } });
    } },
];
// Registered into the shared map table so getMap/World/preview resolve campaign ids; hidden keeps them out of the lobby.
for (const m of CAMPAIGN_MAPS) if (!MAPS.some((x) => x.id === m.id)) MAPS.push(m);

export const blow = (t: Terrain, x: number, z: number, r: number) => { each(t, (i, j, k) => { const d = Math.hypot(i - x, j - z); if (d < r + 4) t.h[k] += (t.waterLevel - 1.4 - t.h[k]) * (1 - smooth(r, r + 4, d)); }); t.markDirty(); };
