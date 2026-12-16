import { E, X } from './models';
import {
  B, C, CAMO, CAMO_D, DARK, GLASS, LIGHT, METAL, ORANGE, TAN,
  build, tracks, wheel, type P,
} from './unitModels';

export type FactionKey = 'aegis' | 'dominion' | 'militia';

type Vec3 = [number, number, number];
type Side = 1 | -1;

const WOOD = 0x5c381c, OLIVE = 0x3b442a;
const SIDES = [1, -1] as const;

const mirrored = (make: (s: Side) => P): P[] => [make(1), make(-1)];

export function howitzerHullDominion() {
  const o: P[] = [];
  tracks(o, 4.6, 2.65, 6, true);
  o.push(
    { g: X([[-2.15, 0.36], [1.9, 0.36], [2.25, 0.82], [2.25, 1.25], [-2.15, 1.25]], 2.15), c: CAMO, m: 0.32 },
    { g: X([[0.45, 1.22], [2.15, 1.22], [1.95, 1.98], [0.45, 1.98]], 2.05), c: CAMO_D, m: 0.32 },
    { g: B(0.06, 0.42, 1.55, 2.07, 1.66, 0, 0, 0, 0.24), c: GLASS, p: 7 },
    { g: B(0.9, 0.05, 1.3, 1.15, 2.0, 0), c: CAMO, m: 1 },
    { g: C(0.75, 0.24, -0.85, 1.38, 0, 'y', 16), c: DARK },
    { g: B(0.18, 0.75, 2.1, -2.32, 0.55, 0), c: METAL, p: 16, v: [-2.18, 0.9, 0] },
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 2.26, 1.05, 0.8 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 2.05);
}

export function howitzerGunDominion() {
  const o: P[] = [
    { g: B(0.9, 0.36, 1.2, -0.25, -0.1, 0), c: DARK },
    { g: B(2.65, 0.92, 1.48, -0.1, 0.48, 0), c: CAMO, m: 0.34 },
    { g: B(2.7, 0.1, 1.54, -0.1, 0.96, 0), c: CAMO, m: 1 },
    { g: B(0.14, 0.86, 1.4, -1.46, 0.48, 0), c: DARK },
  ];
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 4; k++) {
      const y = 0.22 + r * 0.26, z = -0.45 + k * 0.3;
      o.push(
        { g: C(0.11, 2.8, 0.02, y, z, 'x', 8), c: METAL, p: 8 },
        { g: C(0.09, 0.08, 1.42, y, z, 'x', 8, 0.02), c: 0xc84020 },
      );
    }
  }
  return build(o, -0.3, 1.05, 0.7);
}

export function aaHullAegis() {
  const o: P[] = [];
  for (const x of [-1.25, 1.25]) for (const s of [1, -1]) wheel(o, 0.46, 0.34, x, 0.46, s * 0.98, 10);
  o.push(
    { g: B(3.6, 0.28, 1.7, 0, 0.66, 0), c: DARK },
    { g: X([[-1.75, 0.78], [1.85, 0.78], [1.85, 1.18], [0.85, 1.28], [-1.75, 1.28]], 1.92), c: CAMO, m: 0.34 },
    { g: X([[0.05, 1.24], [0.85, 1.24], [0.65, 1.88], [0.05, 1.88]], 1.78), c: CAMO_D, m: 0.34 },
    { g: B(0.06, 0.46, 1.5, 0.77, 1.58, 0, 0, 0, 0.3), c: GLASS, p: 7 },
    { g: B(0.55, 0.05, 1.3, 0.35, 1.9, 0), c: CAMO, m: 1 },
    { g: C(0.65, 0.14, -0.82, 1.32, 0, 'y', 14), c: DARK },
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 1.87, 1.02, 0.72 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 1.95);
}

function aaStingerPods(): P[] {
  const v: Vec3 = [-0.65, 0.68, 0.5];
  return SIDES.flatMap((s) => [
    { g: B(1.38, 0.5, 0.46, -0.45, 0.68, s * 0.72), c: CAMO_D, m: 0.32, p: 5, v },
    { g: B(0.06, 0.42, 0.38, 0.25, 0.68, s * 0.72), c: DARK, p: 5, v },
    { g: C(0.07, 0.1, 0.28, 0.78, s * 0.62, 'x', 6), c: ORANGE, p: 5, v },
    { g: C(0.07, 0.1, 0.28, 0.78, s * 0.82, 'x', 6), c: ORANGE, p: 5, v },
  ]);
}

export function aaTurretAegis() {
  const o: P[] = [
    { g: C(0.55, 0.2, -0.65, 0.18, 0, 'y', 12), c: DARK },
    { g: B(0.95, 0.72, 0.78, -0.65, 0.62, 0), c: CAMO, m: 0.34 },
    { g: B(0.06, 0.44, 0.64, -0.15, 0.68, 0), c: GLASS, p: 7 },
    { g: B(0.75, 0.05, 0.68, -0.65, 1.0, 0), c: CAMO, m: 1 },
    ...aaStingerPods(),
    { g: E(0.16, -0.1, 0.42, 0.55, 1, 1, 1, 10, 6), c: DARK },
  ];
  return build(o, 0, 1.15, 0.72);
}

export function aaHullMilitia() {
  const o: P[] = [];
  for (const x of [-1.55, -0.5, 1.45]) for (const s of [1, -1]) wheel(o, 0.46, 0.32, x, 0.46, s * 0.98, 10);
  o.push(
    { g: B(4.3, 0.3, 1.65, 0, 0.72, 0), c: DARK },
    { g: B(1.25, 0.65, 1.68, 1.65, 1.12, 0), c: CAMO_D, m: 0.3 },
    { g: B(1.05, 1.15, 1.82, 0.68, 1.45, 0), c: CAMO, m: 0.34 },
    { g: B(0.05, 0.46, 1.5, 1.22, 1.68, 0), c: GLASS, p: 7 },
    { g: B(0.95, 0.05, 1.5, 0.68, 2.04, 0), c: CAMO, m: 1 },
    { g: B(2.45, 0.16, 2.05, -1.08, 0.95, 0), c: WOOD },
    ...mirrored((s) => ({ g: B(2.45, 0.36, 0.08, -1.08, 1.18, 1.0 * s), c: WOOD })),
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 2.28, 1.12, 0.65 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 2.1);
}

export function aaTurretMilitia() {
  const v: Vec3 = [-0.9, 0.5, 0.6];
  const o: P[] = [
    { g: C(0.45, 0.35, -0.95, 0.1, 0, 'y', 10), c: DARK },
    { g: B(0.85, 0.45, 0.85, -0.95, 0.42, 0), c: OLIVE },
    ...mirrored((s) => ({ g: B(0.45, 0.32, 0.24, -0.88, 0.62, 0.58 * s), c: TAN })),
    ...[-0.18, 0.18].flatMap((z) => [
      { g: C(0.045, 2.2, 0.32, 0.55, z, 'x', 8), c: METAL, p: 5, v },
      { g: C(0.075, 0.24, 1.44, 0.55, z, 'x', 8, 0.045), c: DARK, p: 5, v },
    ]),
    { g: B(0.06, 0.58, 0.72, -0.5, 0.65, 0), c: CAMO_D, m: 0.32 },
  ];
  return build(o, -0.1, 1.05, 0.7);
}

