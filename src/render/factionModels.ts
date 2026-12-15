import * as THREE from 'three';
import { E, X } from './models';
import {
  B, C, CAMO, CAMO_D, CANVAS, DARK, GLASS, LIGHT, METAL, ORANGE, SKIN, TAN, WHEEL,
  build, tracks, wheel, type P,
} from './unitModels';

export type FactionKey = 'aegis' | 'dominion' | 'militia';
export type SoldierRole = 'rifle' | 'rpg' | 'sniper';

type Vec3 = [number, number, number];
type Side = 1 | -1;

const WOOD = 0x5c381c, CLOTH = 0x7a6848, KHAKI = 0x6b5c40, OLIVE = 0x3b442a, RUST = 0x5a3a26;
const SIDES = [1, -1] as const;

const mirrored = (make: (s: Side) => P): P[] => [make(1), make(-1)];
const navLight = (s: number) => (s > 0 ? { c: 0xff2010, p: 9 } : { c: 0x20ff40, p: 10 });

const KNEE_COLOR: Record<FactionKey, number> = { aegis: 0x2a2e30, dominion: 0x323828, militia: 0x4b4030 };
const BOOT_COLOR: Record<FactionKey, number> = { aegis: 0x1c1a16, dominion: 0x1c1a16, militia: 0x35281c };
const VEST_COLOR: Record<FactionKey, number> = { aegis: 0x2d3234, dominion: 0x353c2a, militia: 0x4e4230 };
const CLOAK_COLOR: Record<FactionKey, number> = { aegis: 0x454a42, dominion: 0x343e28, militia: 0x8a7654 };
const LAUNCHER_TUBE_COLOR: Record<FactionKey, number> = { aegis: 0x3f4739, dominion: 0x3a4430, militia: 0x524634 };
const RIFLE_STOCK_COLOR: Record<FactionKey, number> = { aegis: 0x242622, dominion: 0x242622, militia: WOOD };

function soldierLeg(s: Side, p: number, fac: FactionKey): P[] {
  const bootCol = BOOT_COLOR[fac], kneeCol = KNEE_COLOR[fac];
  return [
    { g: X([[-0.09, 0], [0.22, 0], [0.25, 0.05], [0.18, 0.13], [-0.08, 0.15]], 0.15, 0, 0, s * 0.1), c: bootCol, p },
    { g: B(0.3, 0.02, 0.16, 0.07, 0.01, s * 0.1), c: 0x0e0d0b, p },
    { g: C(0.062, 0.3, 0, 0.27, s * 0.1, 'y', 10, 0.07), c: CAMO_D, m: 0.05, p },
    { g: C(0.07, 0.3, 0, 0.5, s * 0.1, 'y', 10, 0.1), c: CAMO, m: 0.05, p },
    { g: B(0.09, 0.11, 0.11, 0.07, 0.36, s * 0.1), c: kneeCol, p },
    { g: B(0.09, 0.13, 0.05, 0, 0.5, s * 0.19), c: CAMO_D, m: 0.05, p },
  ];
}

function soldierTorso(fac: FactionKey): P[] {
  const vestCol = VEST_COLOR[fac];
  return [
    { g: C(0.19, 0.14, 0, 0.67, 0, 'y', 12), c: CAMO_D, m: 0.05 },
    { g: B(0.27, 0.05, 0.44, 0, 0.72, 0), c: 0x26241e },
    { g: B(0.05, 0.06, 0.07, 0.14, 0.72, 0), c: 0x6a6d70, p: 8 },
    ...mirrored((s) => ({ g: B(0.1, 0.12, 0.07, 0.15, 0.7, 0.2 * s), c: vestCol })),
    { g: E(0.2, 0, 0.93, 0, 0.78, 1.1, 1.2, 12, 8), c: CAMO, m: 0.05 },
    { g: E(0.215, 0.015, 0.95, 0, 0.78, 0.92, 1.17, 12, 8), c: CAMO, m: 0.98 },
    ...mirrored((s) => ({ g: E(0.07, 0, 1.12, 0.27 * s, 1.2, 0.8, 1, 8, 5), c: CAMO_D, m: 0.05 })),
    { g: C(0.05, 0.1, 0, 1.2, 0, 'y', 8), c: SKIN },
    { g: E(0.088, 0.02, 1.3, 0, 0.98, 1.08, 0.92, 10, 8), c: SKIN },
  ];
}

function aegisHeadset(): P[] {
  return [
    { g: E(0.155, 0.01, 1.35, 0, 1.02, 0.7, 1.05, 12, 6, true), c: CAMO, m: 0.48 },
    { g: B(0.045, 0.055, 0.16, 0.11, 1.31, 0), c: GLASS, p: 7 },
    { g: B(0.06, 0.05, 0.06, 0.14, 1.4, 0), c: DARK },
    ...mirrored((s) => ({ g: B(0.03, 0.05, 0.03, 0.01, 1.34, 0.15 * s), c: DARK })),
  ];
}

function aegisGear(role: SoldierRole): P[] {
  const vestCol = VEST_COLOR.aegis;
  return [
    ...[0.11, 0, -0.11].map((z) => ({ g: B(0.07, 0.13, 0.085, 0.17, 0.86, z), c: vestCol })),
    { g: B(0.06, 0.08, 0.16, 0.17, 1.04, 0), c: DARK },
    { g: B(0.18, 0.36, 0.28, -0.24, 0.96, 0), c: 0x34383b },
    { g: B(0.09, 0.24, 0.2, -0.36, 0.92, 0), c: 0x454a4e },
    { g: C(0.01, 0.45, -0.24, 1.3, -0.13, 'y', 5), c: DARK },
    ...(role === 'sniper' ? [] : aegisHeadset()),
  ];
}

function dominionGear(role: SoldierRole): P[] {
  const vestCol = VEST_COLOR.dominion;
  return [
    ...mirrored((s) => ({ g: B(0.08, 0.14, 0.1, 0.17, 0.87, 0.1 * s), c: vestCol })),
    { g: C(0.03, 0.1, 0.16, 0.84, 0.21, 'y', 6), c: OLIVE },
    { g: B(0.2, 0.4, 0.32, -0.26, 0.96, 0), c: 0x3b402c },
    { g: C(0.068, 0.36, -0.3, 1.2, 0, 'z', 10), c: CANVAS },
    { g: B(0.04, 0.24, 0.14, -0.38, 0.9, 0), c: METAL, p: 8 },
    ...(role === 'sniper' ? [] : [
      { g: E(0.165, 0, 1.35, 0, 1.04, 0.78, 1.08, 12, 6, true), c: CAMO, m: 0.55 },
      { g: C(0.172, 0.04, 0, 1.35, 0, 'y', 12), c: CAMO, m: 0.98 },
      { g: B(0.04, 0.04, 0.14, 0.1, 1.3, 0), c: DARK },
    ]),
  ];
}

function militiaGear(role: SoldierRole): P[] {
  return [
    ...mirrored((s) => ({ g: B(0.06, 0.38, 0.07, 0.15, 0.96, 0, 0.48 * s), c: KHAKI })),
    ...mirrored((s) => ({ g: B(0.07, 0.12, 0.08, 0.16, 0.85, 0.11 * s), c: CLOTH })),
    { g: B(0.16, 0.34, 0.28, -0.24, 0.93, 0.03), c: CLOTH },
    { g: C(0.06, 0.32, -0.26, 1.15, 0, 'z', 8), c: TAN },
    { g: C(0.1, 0.08, 0.01, 1.18, 0, 'y', 10), c: 0x8f7c5c },
    ...(role === 'sniper' ? [] : [
      { g: C(0.145, 0.13, 0, 1.39, 0, 'y', 12, 0.13), c: 0x8a7452 },
      { g: C(0.155, 0.055, 0.01, 1.35, 0, 'y', 12), c: CAMO, m: 0.95 },
      { g: B(0.08, 0.14, 0.16, -0.1, 1.28, 0), c: 0x7c6848 },
      { g: B(0.05, 0.06, 0.16, 0.09, 1.25, 0), c: 0x3b3024 },
    ]),
  ];
}

const FACTION_GEAR: Record<FactionKey, (role: SoldierRole) => P[]> = {
  aegis: aegisGear,
  dominion: dominionGear,
  militia: militiaGear,
};

function sniperCloak(fac: FactionKey): P[] {
  const cloak = CLOAK_COLOR[fac];
  return [
    { g: E(0.175, 0, 1.36, 0, 1.05, 0.95, 1.1, 10, 6, true), c: cloak },
    { g: B(0.24, 0.14, 0.56, -0.02, 1.14, 0), c: cloak },
    { g: B(0.07, 0.56, 0.44, -0.24, 0.85, 0, 0, 0, 0.18), c: cloak },
    { g: B(0.14, 0.08, 0.48, 0.02, 1.2, 0), c: CAMO_D, m: 0.35 },
  ];
}

function rpgBackTubes(): P[] {
  return [
    ...mirrored((s) => ({ g: C(0.05, 0.56, -0.34, 1.08, 0.08 * s, 'y', 8), c: OLIVE })),
    ...mirrored((s) => ({ g: C(0.07, 0.14, -0.34, 1.38, 0.08 * s, 'y', 8, 0.01), c: 0x4a5234 })),
  ];
}

const SHOULDER_Y = 1;

function soldierArm(side: Side, p: number): P[] {
  const reachesInward = side < 0;
  return [
    { g: C(0.058, 0.3, 0.02, SHOULDER_Y, side * 0.26, 'y', 8, 0.065), c: CAMO, m: 0.05, p },
    { g: E(0.065, 0.02, SHOULDER_Y - 0.15, side * 0.26, 1, 1, 1, 8, 5), c: CAMO, m: 0.05, p },
    { g: C(0.05, 0.28, reachesInward ? 0.17 : 0.13, SHOULDER_Y - 0.1, side * (reachesInward ? 0.17 : 0.18), 'x', 8, 0.055), c: CAMO, m: 0.05, p },
    { g: B(0.08, 0.075, 0.075, reachesInward ? 0.34 : 0.14, SHOULDER_Y - 0.1, side * (reachesInward ? 0.16 : 0.08)), c: 0x1c1b18, p },
  ];
}

function rpgLauncher(fac: FactionKey): P[] {
  return [
    { g: C(0.055, 1.35, 0.22, 1.18, 0.24, 'x', 10), c: LAUNCHER_TUBE_COLOR[fac], p: 4 },
    { g: C(0.078, 0.16, -0.45, 1.18, 0.24, 'x', 10, 0.055), c: DARK, p: 4 },
    { g: B(0.07, 0.14, 0.04, 0.28, 1.08, 0.24), c: DARK, p: 4 },
    { g: B(0.06, 0.08, 0.06, 0.38, 1.24, 0.17), c: DARK, p: 4 },
    ...(fac === 'militia' ? [
      { g: C(0.095, 0.24, 0.96, 1.18, 0.24, 'x', 10, 0.03), c: OLIVE, p: 4 },
      { g: C(0.055, 0.16, 0.82, 1.18, 0.24, 'x', 8, 0.095), c: OLIVE, p: 4 },
    ] : [
      { g: C(0.075, 0.16, 0.9, 1.18, 0.24, 'x', 10), c: DARK, p: 4 },
      { g: C(0.065, 0.08, 0.72, 1.18, 0.24, 'x', 10), c: ORANGE, p: 4 },
    ]),
  ];
}

function sniperRifle(fac: FactionKey): P[] {
  return [
    { g: B(0.28, 0.1, 0.05, -0.06, 0.9, 0.09), c: RIFLE_STOCK_COLOR[fac], p: 4 },
    { g: B(0.56, 0.08, 0.055, 0.32, 0.93, 0.08), c: 0x1a1c1e, p: 4 },
    { g: C(0.018, 0.92, 1.02, 0.94, 0.08, 'x', 8), c: 0x101112, p: 4 },
    { g: C(0.032, 0.22, 1.46, 0.94, 0.08, 'x', 8), c: DARK, p: 4 },
    { g: C(0.026, 0.38, 0.36, 1.02, 0.08, 'x', 8), c: 0x151718, p: 4 },
    { g: C(0.03, 0.03, 0.56, 1.02, 0.08, 'x', 8), c: GLASS, p: 4 },
    { g: B(0.025, 0.16, 0.025, 0.78, 0.85, 0.12, 0.35), c: DARK, p: 4 },
    { g: B(0.025, 0.16, 0.025, 0.78, 0.85, 0.04, -0.35), c: DARK, p: 4 },
  ];
}

function aegisRifle(): P[] {
  return [
    { g: B(0.2, 0.1, 0.05, -0.04, 0.9, 0.09), c: 0x222426, p: 4 },
    { g: B(0.48, 0.085, 0.05, 0.29, 0.93, 0.08), c: 0x17181a, p: 4 },
    { g: B(0.32, 0.065, 0.055, 0.63, 0.935, 0.08), c: 0x252729, p: 4 },
    { g: C(0.018, 0.34, 0.9, 0.935, 0.08, 'x', 6), c: 0x0f0f10, p: 4 },
    { g: B(0.05, 0.17, 0.045, 0.37, 0.82, 0.08, 0, 0, 0.18), c: 0x17181a, p: 4 },
    { g: B(0.14, 0.06, 0.045, 0.28, 1.01, 0.08), c: DARK, p: 4 },
    { g: B(0.03, 0.03, 0.045, 0.21, 1.03, 0.08), c: GLASS, p: 4 },
  ];
}

function dominionRifle(): P[] {
  return [
    { g: B(0.62, 0.11, 0.055, 0.24, 0.92, 0.08), c: 0x1c1e1d, p: 4 },
    { g: B(0.055, 0.17, 0.045, 0.05, 0.81, 0.08, 0, 0, -0.18), c: 0x151716, p: 4 },
    { g: B(0.3, 0.055, 0.04, 0.28, 1.01, 0.08), c: DARK, p: 4 },
    { g: C(0.016, 0.32, 0.7, 0.93, 0.08, 'x', 6), c: 0x0f0f10, p: 4 },
  ];
}

function militiaRifle(): P[] {
  return [
    { g: B(0.24, 0.11, 0.05, -0.06, 0.9, 0.09), c: WOOD, p: 4 },
    { g: B(0.46, 0.085, 0.05, 0.28, 0.93, 0.08), c: 0x1c1b19, p: 4 },
    { g: B(0.26, 0.065, 0.055, 0.58, 0.93, 0.08), c: WOOD, p: 4 },
    { g: C(0.017, 0.36, 0.86, 0.935, 0.08, 'x', 6), c: 0x101010, p: 4 },
    { g: B(0.055, 0.2, 0.045, 0.36, 0.8, 0.08, 0, 0, 0.32), c: 0x3b2c1e, p: 4 },
  ];
}

const RIFLE: Record<FactionKey, () => P[]> = { aegis: aegisRifle, dominion: dominionRifle, militia: militiaRifle };

function soldierWeapon(fac: FactionKey, role: SoldierRole): P[] {
  if (role === 'rpg') return rpgLauncher(fac);
  if (role === 'sniper') return sniperRifle(fac);
  return RIFLE[fac]();
}

function soldierParts(fac: FactionKey, role: SoldierRole): P[] {
  return [
    ...soldierLeg(1, 1, fac),
    ...soldierLeg(-1, 2, fac),
    ...soldierTorso(fac),
    ...FACTION_GEAR[fac](role),
    ...(role === 'sniper' ? sniperCloak(fac) : []),
    ...(role === 'rpg' ? rpgBackTubes() : []),
    ...soldierArm(-1, 3),
    ...soldierArm(1, 4),
    ...soldierWeapon(fac, role),
  ];
}

export const soldierFaction = (fac: FactionKey, role: SoldierRole = 'rifle') => build(soldierParts(fac, role), 0, 1.4, 0.7);

function tankGlacisEra(): P[] {
  return [-0.65, -0.22, 0.22, 0.65].map((z) => ({ g: B(0.55, 0.12, 0.34, 1.68, 1.24, z, 0, 0, -0.32), c: CAMO_D, m: 0.3 }));
}

function tankSideEra(): P[] {
  return SIDES.flatMap((s) => [-1.1, -0.35, 0.4, 1.15].map((x) => ({ g: B(0.66, 0.36, 0.1, x, 0.92, s * 1.36), c: CAMO_D, m: 0.32 })));
}

function tankEngineLouvers(): P[] {
  return [-0.6, -0.2, 0.2, 0.6].map((z) => ({ g: B(0.95, 0.04, 0.14, -1.25, 1.4, z), c: DARK }));
}

export function tankHullDominion() {
  const o: P[] = [];
  tracks(o, 4.3, 2.65, 6, true);
  o.push(
    { g: X([[-1.95, 0.32], [1.7, 0.32], [2.18, 0.72], [2.18, 0.94], [-1.95, 0.94]], 1.65), c: CAMO_D, m: 0.28 },
    { g: X([[-1.95, 0.9], [1.55, 0.9], [2.15, 1.12], [2.15, 1.18], [1.45, 1.38], [-1.95, 1.38]], 2.15), c: CAMO, m: 0.34 },
    ...tankGlacisEra(),
    { g: B(0.16, 0.08, 1.85, 2.12, 1.12, 0), c: DARK },
    ...tankSideEra(),
    ...mirrored((s) => ({ g: C(0.24, 0.9, -2.25, 1.15, 0.56 * s, 'z', 12), c: OLIVE })),
    { g: C(0.13, 2.1, -2.18, 0.82, 0, 'z', 10), c: WOOD },
    ...tankEngineLouvers(),
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 2.15, 1.05, 0.82 * s), c: LIGHT, p: 11 })),
    ...mirrored((s) => ({ g: B(0.08, 0.08, 0.14, -1.96, 1.12, 0.9 * s), c: 0xff2010, p: 9 })),
  );
  return build(o, 0, 1.45);
}

function tankTurretCheekEra(): P[] {
  return mirrored((s) => ({ g: B(0.95, 0.44, 0.45, 0.72, 0.06, 0.76 * s, 0, -0.52 * s), c: CAMO_D, m: 0.34 }));
}

function tankRearBustle(): P[] {
  return [
    { g: B(0.55, 0.34, 1.55, -1.2, 0.06, 0), c: CAMO_D, m: 0.3 },
    { g: B(0.6, 0.04, 0.7, -0.2, 0.38, 0), c: CAMO, m: 1 },
  ];
}

function tankCommanderStation(): P[] {
  return [
    { g: C(0.28, 0.18, -0.25, 0.46, -0.38, 'y', 12), c: CAMO_D, m: 0.3 },
    { g: C(0.03, 0.85, 0.15, 0.62, -0.38, 'x', 6), c: DARK },
    { g: B(0.22, 0.22, 0.22, -0.2, 0.5, 0.42), c: DARK },
    { g: B(0.04, 0.16, 0.16, -0.08, 0.5, 0.42), c: GLASS, p: 7 },
  ];
}

function tankCannon(v: Vec3): P[] {
  return [
    { g: C(0.075, 2.95, 2.45, 0.08, 0, 'x', 12), c: METAL, p: 5, v },
    { g: C(0.125, 0.7, 1.95, 0.08, 0, 'x', 12), c: CAMO_D, m: 0.25, p: 5, v },
    { g: C(0.11, 0.3, 1.15, 0.08, 0, 'x', 10), c: DARK, p: 5, v },
  ];
}

export function tankTurretDominion() {
  const v: Vec3 = [0.95, 0.08, 1];
  const o: P[] = [
    { g: C(0.86, 0.16, 0, -0.18, 0, 'y', 16), c: DARK },
    { g: X([[-1.0, -0.2], [0.75, -0.2], [1.15, 0.02], [0.75, 0.36], [-0.9, 0.36], [-1.05, 0.14]], 1.78), c: CAMO, m: 0.34 },
    ...tankTurretCheekEra(),
    ...tankRearBustle(),
    ...tankCommanderStation(),
    ...mirrored((s) => ({ g: C(0.05, 0.26, 0.35, 0.22, s * 0.96, 'x', 6), c: DARK })),
    { g: C(0.016, 1.65, -1.35, 1.05, 0.6, 'y', 5), c: DARK },
    ...tankCannon(v),
  ];
  return build(o, -0.25, 0.65, 0.7);
}

export function tankHullMilitia() {
  const o: P[] = [];
  tracks(o, 3.9, 2.45, 5, false);
  o.push(
    { g: X([[-1.75, 0.3], [1.45, 0.3], [1.95, 0.7], [1.95, 0.9], [-1.75, 0.9]], 1.5), c: CAMO_D, m: 0.28 },
    { g: X([[-1.75, 0.86], [1.35, 0.86], [1.9, 1.08], [1.35, 1.32], [-1.75, 1.32]], 1.95), c: CAMO, m: 0.32 },
    ...[-0.5, 0, 0.5].map((z) => ({ g: B(0.32, 0.08, 0.26, 1.62, 1.18, z, 0, 0, -0.35), c: METAL, p: 8 })),
    { g: B(1.2, 0.26, 0.32, -0.3, 1.06, 1.05), c: CAMO_D, m: 0.3 },
    { g: B(1.2, 0.26, 0.32, -0.3, 1.06, -1.05), c: TAN },
    { g: C(0.18, 1.5, -1.88, 1.12, 0, 'z', 10), c: RUST },
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.16, 1.92, 1.02, 0.75 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 1.4);
}

export function tankTurretMilitia() {
  const v: Vec3 = [0.8, 0.05, 1];
  const o: P[] = [
    { g: C(0.84, 0.14, 0, -0.18, 0, 'y', 16), c: DARK },
    { g: E(0.95, -0.05, -0.14, 0, 1.1, 0.62, 0.96, 14, 8, true), c: CAMO, m: 0.34 },
    { g: C(0.28, 0.16, -0.25, 0.44, 0.32, 'y', 12), c: CAMO_D, m: 0.34 },
    { g: B(0.45, 0.05, 0.68, -0.2, 0.42, -0.15), c: CAMO, m: 1 },
    { g: C(0.18, 1.15, -1.02, 0.14, 0, 'z', 10), c: CLOTH },
    { g: C(0.12, 0.2, 0.9, 0.14, 0.42, 'x', 10), c: DARK },
    { g: C(0.1, 0.03, 1.01, 0.14, 0.42, 'x', 10), c: GLASS, p: 7 },
    { g: C(0.03, 0.85, 0.1, 0.62, 0.32, 'x', 6), c: DARK },
    { g: B(0.18, 0.12, 0.08, -0.18, 0.6, 0.42), c: OLIVE },
    { g: C(0.072, 2.55, 2.15, 0.05, 0, 'x', 12), c: METAL, p: 5, v },
    { g: C(0.115, 0.55, 2.5, 0.05, 0, 'x', 12), c: CAMO_D, m: 0.25, p: 5, v },
    { g: B(0.32, 0.3, 0.52, 0.88, 0.06, 0), c: CAMO_D, m: 0.3 },
  ];
  return build(o, -0.25, 0.65, 0.7);
}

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

export function howitzerHullMilitia() {
  const o: P[] = [];
  for (const x of [-1.85, -0.65, 0.65, 1.85]) {
    for (const s of [1, -1]) wheel(o, 0.56, 0.42, x, 0.56, s * 1.18, 12);
  }
  o.push(
    { g: B(5.0, 0.48, 1.65, 0, 0.84, 0), c: DARK },
    { g: B(5.1, 0.26, 2.45, 0, 1.16, 0), c: CAMO_D, m: 0.3 },
    ...[-0.78, 0.78].flatMap((z) => [
      { g: X([[0.95, 1.24], [2.45, 1.24], [2.45, 1.72], [2.15, 2.08], [0.95, 2.08]], 0.78, 0, 0, z), c: CAMO, m: 0.34 },
      { g: B(0.06, 0.36, 0.62, 2.32, 1.82, z, 0, 0, 0.4), c: GLASS, p: 7 },
    ]),
    { g: B(1.5, 0.42, 0.72, 1.45, 1.46, 0), c: DARK },
    { g: B(0.8, 0.05, 0.72, 1.45, 1.69, 0), c: CAMO, m: 1 },
    ...SIDES.map((s) => ({
      g: B(0.32, 0.85, 0.32, -2.25, 0.52, s * 1.3), c: METAL, p: 17, v: [s, 1.05, s * 1.05] as Vec3,
    })),
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 2.48, 1.38, 0.95 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 2.15);
}

export function howitzerGunMilitia() {
  const o: P[] = [
    { g: B(3.6, 0.2, 0.92, -0.2, -0.05, 0), c: DARK },
    { g: B(0.24, 0.62, 0.96, -1.9, 0.22, 0), c: METAL, p: 8 },
    { g: C(0.36, 3.2, -0.15, 0.46, 0, 'x', 14), c: 0xd6d2c4 },
    { g: C(0.36, 1.35, 2.12, 0.46, 0, 'x', 14, 0.03), c: OLIVE },
    { g: C(0.38, 0.28, 0.6, 0.46, 0, 'x', 14), c: CAMO, m: 1 },
    { g: C(0.34, 0.22, -1.84, 0.46, 0, 'x', 12, 0.24), c: DARK },
    { g: B(0.68, 0.06, 1.18, -1.45, 0.46, 0), c: DARK },
    { g: B(0.68, 1.18, 0.06, -1.45, 0.46, 0), c: DARK },
  ];
  return build(o, -0.25, 1.15, 0.72);
}

function jeepCabin(): P[] {
  return [
    { g: X([[-1.55, 0.74], [1.65, 0.74], [1.65, 1.16], [0.7, 1.28], [-1.55, 1.28]], 1.68), c: CAMO, m: 0.34 },
    { g: B(0.08, 0.34, 1.25, 1.69, 0.96, 0), c: DARK },
    { g: B(0.18, 0.28, 1.65, 1.76, 0.86, 0), c: METAL, p: 8 },
  ];
}

export function jeepDominion() {
  const o: P[] = [];
  for (const x of [-1.1, 1.15]) for (const s of [1, -1]) wheel(o, 0.44, 0.3, x, 0.44, s * 0.88, 10);
  o.push(
    { g: B(3.2, 0.26, 1.5, 0, 0.64, 0), c: DARK },
    ...jeepCabin(),
    { g: B(0.08, 0.62, 1.48, 0.56, 1.56, 0, 0, 0, 0.22), c: GLASS, p: 7 },
    { g: B(1.75, 0.08, 1.5, -0.35, 1.9, 0), c: CAMO, m: 1 },
    ...[[-1.2, 0.72], [-1.2, -0.72], [0.46, 0.72], [0.46, -0.72]].map(([x, z]) => ({ g: B(0.07, 0.66, 0.07, x, 1.58, z), c: DARK })),
    { g: C(0.36, 0.22, -1.68, 1.05, 0.28, 'x', 10), c: WHEEL },
    { g: B(0.22, 0.38, 0.3, -1.66, 1.08, -0.45), c: OLIVE },
    { g: C(0.32, 0.08, -0.25, 1.96, 0, 'y', 10), c: DARK },
    { g: B(0.06, 0.44, 0.58, 0.05, 2.22, 0), c: CAMO_D, m: 0.3 },
    { g: C(0.035, 1.15, 0.42, 2.25, 0, 'x', 6), c: METAL, p: 8 },
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.16, 1.67, 1.05, 0.62 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 2.35);
}

export function jeepMilitia() {
  const o: P[] = [];
  for (const x of [-1.2, 1.2]) for (const s of [1, -1]) wheel(o, 0.42, 0.28, x, 0.42, s * 0.86, 10);
  o.push(
    { g: B(3.45, 0.24, 1.45, 0, 0.58, 0), c: DARK },
    { g: X([[0.85, 0.68], [1.85, 0.68], [1.85, 1.12], [0.85, 1.22]], 1.64), c: 0xb0a48c },
    { g: B(1.0, 0.56, 1.64, 0.35, 0.96, 0), c: 0xa89b82 },
    { g: B(0.95, 0.62, 1.54, 0.32, 1.54, 0), c: 0x9e927a },
    { g: B(0.05, 0.44, 1.38, 0.82, 1.54, 0, 0, 0, 0.2), c: GLASS, p: 7 },
    ...mirrored((s) => ({ g: B(0.9, 0.42, 0.06, 0.35, 1.0, 0.85 * s), c: RUST })),
    { g: B(0.85, 0.05, 1.2, 0.32, 1.86, 0), c: CAMO, m: 1 },
    { g: B(1.7, 0.12, 1.64, -1.0, 0.74, 0), c: 0x6a5c48 },
    ...mirrored((s) => ({ g: B(1.7, 0.46, 0.08, -1.0, 1.02, 0.78 * s), c: CAMO, m: 0.32 })),
    { g: B(0.08, 0.46, 1.64, -1.82, 1.02, 0), c: CAMO_D, m: 0.32 },
    ...mirrored((s) => ({ g: B(0.08, 0.9, 0.08, -0.22, 1.48, 0.72 * s), c: DARK })),
    { g: B(0.08, 0.08, 1.52, -0.22, 1.9, 0), c: DARK },
    { g: C(0.06, 1.05, -0.88, 1.32, 0, 'y', 8), c: METAL, p: 8 },
    { g: B(0.45, 0.2, 0.2, -0.82, 1.92, 0), c: DARK },
    { g: C(0.036, 1.25, -0.25, 1.94, 0, 'x', 8), c: METAL, p: 8 },
    { g: B(0.36, 0.28, 0.46, -1.45, 0.94, 0.38), c: OLIVE },
    ...mirrored((s) => ({ g: B(0.07, 0.1, 0.18, 1.86, 0.96, 0.62 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 2.15);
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

export function apcHullDominion() {
  const o: P[] = [];
  tracks(o, 4.1, 2.55, 6, true);
  o.push(
    { g: X([[-1.95, 0.32], [1.65, 0.32], [2.15, 0.78], [2.15, 1.06], [1.35, 1.48], [-1.95, 1.48]], 2.2), c: CAMO, m: 0.34 },
    { g: B(0.08, 0.38, 1.9, 2.12, 1.08, 0, 0, 0, -0.45), c: CAMO_D, m: 0.3 },
    ...mirrored((s) => ({ g: C(0.18, 0.28, -2.06, 0.72, 0.65 * s, 'x', 10), c: DARK })),
    { g: B(0.8, 0.05, 1.2, -0.95, 1.5, 0), c: CAMO, m: 1 },
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 2.14, 1.04, 0.8 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 1.55);
}

export function apcTurretDominion() {
  const v: Vec3 = [0.6, 0.1, 0.7];
  const o: P[] = [
    { g: X([[-0.65, -0.18], [0.55, -0.18], [0.75, 0.04], [0.45, 0.32], [-0.55, 0.32]], 1.2), c: CAMO_D, m: 0.34 },
    { g: C(0.045, 1.75, 1.45, 0.08, 0, 'x', 8), c: METAL, p: 5, v },
    { g: C(0.08, 0.2, 2.32, 0.08, 0, 'x', 8), c: DARK, p: 5, v },
    { g: C(0.09, 0.95, 0.05, 0.24, 0.74, 'x', 8), c: OLIVE },
    { g: B(0.45, 0.04, 0.55, -0.1, 0.34, 0), c: CAMO, m: 1 },
  ];
  return build(o, -0.2, 0.45, 0.72);
}

export function apcHullMilitia() {
  const o: P[] = [];
  for (const x of [-1.6, -0.5, 1.45]) for (const s of [1, -1]) wheel(o, 0.48, 0.34, x, 0.48, s, 10);
  o.push(
    { g: B(4.4, 0.32, 1.65, 0, 0.74, 0), c: DARK },
    { g: B(1.2, 0.72, 1.7, 1.7, 1.15, 0), c: CAMO_D, m: 0.3 },
    { g: B(1.05, 1.2, 1.88, 0.72, 1.48, 0), c: CAMO, m: 0.34 },
    { g: B(0.05, 0.46, 1.56, 1.26, 1.72, 0), c: GLASS, p: 7 },
    { g: B(0.95, 0.05, 1.5, 0.72, 2.1, 0), c: CAMO, m: 1 },
    { g: B(2.55, 0.65, 2.08, -1.08, 1.2, 0), c: CAMO_D, m: 0.32 },
    { g: C(1.02, 2.52, -1.08, 1.55, 0, 'x', 12), c: CLOTH },
    ...[-2.0, -1.4, -0.8, -0.2].map((x) => ({ g: C(1.05, 0.08, x, 1.55, 0, 'x', 12), c: 0x5c4e38 })),
    ...mirrored((s) => ({ g: B(0.08, 0.1, 0.18, 2.32, 1.15, 0.68 * s), c: LIGHT, p: 11 })),
  );
  return build(o, 0, 2.6);
}

export function apcTurretMilitia() {
  const v: Vec3 = [0.7, 0.55, 0.4];
  const o: P[] = [
    { g: C(0.32, 0.08, 0.72, 0.46, 0, 'y', 10), c: DARK },
    { g: B(0.06, 0.38, 0.52, 0.96, 0.68, 0), c: CAMO_D, m: 0.32 },
    { g: C(0.035, 1.05, 1.32, 0.7, 0, 'x', 6), c: METAL, p: 5, v },
  ];
  return build(o, 0.35, 0.95, 0.72);
}

function tailRotorHub(): P {
  return { g: C(0.07, 0.26, -4.78, 0.95, 0.12, 'z', 8), c: METAL, p: 8 };
}

function heliAegisStubWings(): P[] {
  return [
    { g: B(0.75, 0.1, 3.25, -0.15, -0.02, 0), c: CAMO_D, m: 0.32 },
    ...SIDES.flatMap((s) => [
      { g: C(0.17, 1.0, 0.05, -0.26, s * 1.32, 'x', 10), c: 0x2a2e28 },
      { g: B(0.12, 0.26, 0.26, 0.0, -0.24, s * 0.85), c: DARK },
      { g: C(0.055, 1.05, 0.08, -0.34, s * 0.92, 'x', 6), c: 0x222424 },
      { g: C(0.055, 1.05, 0.08, -0.34, s * 0.78, 'x', 6), c: 0x222424 },
    ]),
  ];
}

export function heliAegis() {
  const o: P[] = [
    { g: X([[-1.7, -0.35], [1.25, -0.35], [2.1, -0.05], [1.65, 0.3], [0.55, 0.72], [-1.5, 0.72], [-1.85, 0.25]], 0.98), c: CAMO, m: 0.32 },
    { g: X([[0.45, 0.32], [1.6, 0.32], [1.15, 0.66], [0.45, 0.66]], 0.84), c: GLASS, p: 7 },
    { g: X([[-0.25, 0.52], [0.75, 0.52], [0.5, 0.88], [-0.25, 0.88]], 0.88), c: GLASS, p: 7 },
    { g: C(0.18, 0.32, 2.08, -0.1, 0, 'x', 10), c: DARK },
    { g: C(0.1, 0.05, 2.25, -0.1, 0, 'x', 8), c: GLASS, p: 7 },
    { g: C(0.14, 0.22, 1.05, -0.46, 0, 'y', 8), c: DARK },
    { g: C(0.04, 1.15, 1.55, -0.52, 0, 'x', 8), c: METAL, p: 8 },
    ...SIDES.flatMap((s) => [
      { g: C(0.24, 1.6, -0.45, 0.52, s * 0.62, 'x', 10), c: CAMO_D, m: 0.32 },
      { g: C(0.18, 0.26, -1.32, 0.52, s * 0.62, 'x', 8), c: DARK },
    ]),
    ...heliAegisStubWings(),
    ...SIDES.flatMap((s) => [
      { g: B(0.1, 0.52, 0.1, 0.55, -0.58, s * 0.62, s * 0.45), c: DARK },
      { g: C(0.22, 0.18, 0.55, -0.82, s * 0.76, 'z', 10), c: WHEEL },
    ]),
    { g: C(0.32, 3.5, -3.1, 0.22, 0, 'x', 10, 0.14), c: CAMO, m: 0.32 },
    { g: B(0.78, 1.25, 0.09, -4.65, 0.76, 0, 0, 0, 0.38), c: CAMO, m: 1 },
    { g: B(0.45, 0.07, 1.55, -4.4, 0.16, 0), c: CAMO_D, m: 0.32 },
    tailRotorHub(),
    { g: C(0.12, 0.46, 0, 0.98, 0, 'y', 10), c: METAL, p: 8 },
    { g: C(0.24, 0.14, 0, 1.22, 0, 'y', 10), c: DARK },
    { g: C(0.42, 0.24, 0, 1.48, 0, 'y', 14, 0.36), c: CAMO_D, m: 0.35 },
    ...mirrored((s) => ({ g: B(0.08, 0.08, 0.08, -0.15, 0, 1.62 * s), ...navLight(s) })),
    { g: B(0.08, 0.08, 0.08, -4.85, 1.25, 0), c: 0xffffff, p: 11 },
  ];
  return build(o, -0.95, 1.6, 0.7);
}

function heliDominionTurbines(): P[] {
  return [
    { g: B(2.15, 0.52, 1.15, -0.35, 0.72, 0), c: CAMO_D, m: 0.34 },
    ...SIDES.flatMap((s) => [
      { g: C(0.3, 1.5, -0.3, 0.62, s * 0.72, 'x', 10), c: CAMO_D, m: 0.34 },
      { g: B(0.4, 0.24, 0.24, -1.18, 0.64, s * 0.72), c: DARK },
    ]),
  ];
}

function heliDominionWings(): P[] {
  return SIDES.flatMap((s) => [
    { g: B(0.88, 0.12, 1.75, -0.15, 0.05, s * 1.15, s * 0.22), c: CAMO_D, m: 0.34 },
    { g: C(0.2, 1.15, 0.05, -0.28, s * 1.15, 'x', 10), c: OLIVE },
    { g: C(0.18, 1.15, 0.05, -0.38, s * 1.72, 'x', 10), c: 0x262a24 },
    { g: B(0.08, 0.08, 0.08, -0.15, -0.12, s * 1.98), ...navLight(s), },
  ]);
}

function heliDominionGear(): P[] {
  return SIDES.flatMap((s) => [
    { g: B(0.1, 0.48, 0.1, 0.45, -0.68, s * 0.56), c: DARK },
    { g: C(0.2, 0.18, 0.45, -0.9, s * 0.56, 'z', 10), c: WHEEL },
  ]);
}

export function heliDominion() {
  const o: P[] = [
    { g: E(1, -0.1, 0.05, 0, 1.55, 0.62, 0.72, 14, 9), c: CAMO, m: 0.34 },
    { g: X([[0.55, -0.45], [1.75, -0.3], [1.95, 0.05], [1.25, 0.42], [0.55, 0.42]], 1.05), c: CAMO_D, m: 0.34 },
    { g: E(0.55, 1.05, 0.38, 0, 1.05, 0.65, 0.85, 12, 8), c: GLASS, p: 7 },
    { g: E(0.55, 0.35, 0.62, 0, 1.05, 0.65, 0.9, 12, 8), c: GLASS, p: 7 },
    ...heliDominionTurbines(),
    { g: E(0.2, 1.72, -0.35, 0, 1, 0.8, 1, 8, 6), c: DARK },
    { g: C(0.05, 0.85, 2.15, -0.38, 0, 'x', 6), c: METAL, p: 8 },
    ...heliDominionWings(),
    ...heliDominionGear(),
    { g: C(0.36, 3.6, -3.05, 0.24, 0, 'x', 12, 0.16), c: CAMO, m: 0.34 },
    { g: B(0.85, 1.25, 0.1, -4.6, 0.76, 0, 0, 0, 0.32), c: CAMO, m: 1 },
    { g: B(0.55, 0.08, 1.65, -4.15, 0.28, 0), c: CAMO_D, m: 0.34 },
    tailRotorHub(),
    { g: C(0.13, 0.42, 0, 1.0, 0, 'y', 10), c: METAL, p: 8 },
    { g: C(0.26, 0.16, 0, 1.22, 0, 'y', 10), c: DARK },
    { g: B(0.08, 0.08, 0.08, -4.85, 1.25, 0), c: 0xffffff, p: 11 },
  ];
  return build(o, -0.95, 1.3, 0.7);
}

function heliMilitiaWeaponPods(): P[] {
  return SIDES.flatMap((s) => [
    { g: B(0.32, 0.08, 0.78, 0.0, -0.28, s * 0.86), c: METAL, p: 8 },
    { g: C(0.16, 0.92, 0.12, -0.32, s * 1.05, 'x', 10), c: OLIVE },
    { g: C(0.05, 0.95, 0.35, -0.44, s * 0.76, 'x', 6), c: DARK },
    { g: B(0.08, 0.08, 0.08, 0.0, -0.24, s * 1.24), ...navLight(s) },
  ]);
}

function heliMilitiaSkids(): P[] {
  return SIDES.flatMap((s) => [
    { g: B(0.06, 0.56, 0.06, 0.45, -0.72, s * 0.6, s * 0.35), c: METAL, p: 8 },
    { g: B(0.06, 0.56, 0.06, -0.55, -0.72, s * 0.6, s * 0.35), c: METAL, p: 8 },
    { g: C(0.05, 2.35, -0.05, -0.96, s * 0.72, 'x', 6), c: METAL, p: 8 },
  ]);
}

export function heliMilitia() {
  const o: P[] = [
    { g: E(0.82, 0.35, -0.05, 0, 1.28, 0.78, 0.82, 12, 8), c: CAMO, m: 0.34 },
    { g: E(0.76, 0.62, 0.14, 0, 1.02, 0.68, 0.84, 12, 8), c: GLASS, p: 7 },
    { g: B(1.25, 0.14, 1.15, -0.25, -0.45, 0), c: DARK },
    { g: B(1.3, 0.5, 0.9, -0.4, 0.56, 0), c: CAMO_D, m: 0.34 },
    { g: C(0.2, 0.75, -1.15, 0.56, 0, 'x', 8), c: RUST },
    ...heliMilitiaWeaponPods(),
    ...heliMilitiaSkids(),
    { g: C(0.12, 3.6, -3.0, 0.28, 0, 'x', 8, 0.08), c: CAMO_D, m: 0.34 },
    { g: C(0.06, 3.5, -2.95, 0.52, 0, 'x', 6), c: METAL, p: 8 },
    { g: B(0.62, 1.05, 0.08, -4.65, 0.76, 0, 0, 0, 0.25), c: CAMO, m: 1 },
    { g: B(0.4, 0.06, 1.25, -4.3, 0.32, 0), c: CAMO_D, m: 0.34 },
    tailRotorHub(),
    { g: C(0.11, 0.45, 0, 0.98, 0, 'y', 8), c: METAL, p: 8 },
    { g: C(0.22, 0.14, 0, 1.22, 0, 'y', 8), c: DARK },
    { g: B(0.08, 0.08, 0.08, -4.82, 1.2, 0), c: 0xffffff, p: 11 },
  ];
  return build(o, -0.98, 1.3, 0.7);
}

function wingPrism(pts: [number, number][], thickness: number, y = 0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth: thickness, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  g.translate(0, y + thickness / 2, 0);
  return g;
}

export function bomberAegis() {
  const wing = wingPrism([
    [5.2, 0], [0.4, 7.6], [-2.2, 7.6], [-1.0, 4.4], [-2.8, 2.2], [-1.6, 0],
    [-2.8, -2.2], [-1.0, -4.4], [-2.2, -7.6], [0.4, -7.6],
  ], 0.45, 0);
  const o: P[] = [
    { g: wing, c: 0x35393e, m: 0.22 },
    { g: E(1, 1.6, 0.36, 0, 2.6, 0.52, 1.4, 14, 8, true), c: 0x2c3035, m: 0.22 },
    { g: E(1, 2.8, 0.42, 0, 1.05, 0.36, 0.78, 10, 6, true), c: GLASS, p: 7 },
    ...mirrored((s) => ({ g: B(1.3, 0.06, 2.2, 0.2, 0.26, 3.8 * s, 0, -0.55 * s), c: CAMO, m: 1 })),
    ...SIDES.flatMap((s) => [
      { g: B(1.8, 0.34, 0.75, 0.8, 0.44, s * 1.65), c: 0x222528 },
      { g: B(0.28, 0.16, 0.7, -2.15, 0.28, s * 1.7), c: 0x60b8ff, p: 12 },
      { g: B(0.2, 0.12, 0.2, -0.9, 0.12, s * 7.5), ...navLight(s) },
    ]),
  ];
  return build(o, -0.4, 1.0, 0.75);
}

export function bomberDominion() {
  const wings = wingPrism([
    [1.6, 0.6], [-2.2, 8.2], [-3.8, 8.2], [-1.4, 0.6],
    [-1.4, -0.6], [-3.8, -8.2], [-2.2, -8.2], [1.6, -0.6],
  ], 0.28, 0.1);
  const tail = wingPrism([
    [-4.2, 0.2], [-5.8, 3.2], [-6.6, 3.2], [-5.6, 0.2],
    [-5.6, -0.2], [-6.6, -3.2], [-5.8, -3.2], [-4.2, -0.2],
  ], 0.18, 0.2);
  const o: P[] = [
    { g: C(0.68, 10.6, -0.4, 0, 0, 'x', 14), c: 0x7a807e, m: 0.25 },
    { g: C(0.68, 1.8, 5.7, -0.05, 0, 'x', 14, 0.18), c: 0x666c6a, m: 0.25 },
    { g: E(0.55, 5.9, -0.04, 0, 1.4, 0.75, 0.75, 10, 6), c: GLASS, p: 7 },
    { g: E(0.58, 3.4, 0.56, 0, 1.8, 0.55, 0.78, 10, 6, true), c: GLASS, p: 7 },
    { g: wings, c: 0x6d7472, m: 0.25 },
    { g: tail, c: 0x6d7472, m: 0.25 },
    { g: X([[-6.4, 0.2], [-4.2, 0.2], [-5.4, 2.75], [-6.6, 2.75]], 0.22), c: CAMO, m: 1 },
    ...SIDES.flatMap((s) => [
      { g: C(0.52, 4.2, 0.1, -0.05, s * 1.12, 'x', 12), c: 0x4f5553 },
      { g: C(0.42, 0.2, 2.25, -0.05, s * 1.12, 'x', 10), c: DARK },
      { g: C(0.38, 0.35, -2.08, -0.05, s * 1.12, 'x', 10, 0.28), c: 0xff8c28, p: 12 },
      { g: B(0.2, 0.12, 0.2, -3.0, 0.15, s * 8.1), ...navLight(s) },
    ]),
  ];
  return build(o, -0.8, 2.8, 0.75);
}

export function bomberMilitia() {
  const wings = wingPrism([
    [1.4, 0.5], [-1.4, 6.8], [-3.0, 6.8], [-1.2, 0.5],
    [-1.2, -0.5], [-3.0, -6.8], [-1.4, -6.8], [1.4, -0.5],
  ], 0.26, 0.05);
  const tail = wingPrism([
    [-3.8, 0.2], [-5.1, 2.7], [-5.8, 2.7], [-5.0, 0.2],
    [-5.0, -0.2], [-5.8, -2.7], [-5.1, -2.7], [-3.8, -0.2],
  ], 0.16, 0.25);
  const o: P[] = [
    { g: C(0.62, 9.2, -0.3, 0, 0, 'x', 12), c: 0x8e8064, m: 0.3 },
    { g: C(0.62, 2.1, 5.2, -0.05, 0, 'x', 12, 0.12), c: 0x7a6d54, m: 0.3 },
    { g: E(0.54, 2.9, 0.5, 0, 1.9, 0.6, 0.75, 10, 6, true), c: GLASS, p: 7 },
    { g: wings, c: 0x84765b, m: 0.3 },
    { g: tail, c: 0x84765b, m: 0.3 },
    { g: X([[-5.7, 0.25], [-3.6, 0.25], [-4.8, 2.45], [-5.9, 2.45]], 0.2), c: CAMO, m: 1 },
    ...SIDES.flatMap((s) => [
      { g: C(0.38, 3.2, -0.1, -0.45, s * 2.25, 'x', 10), c: 0x524c42 },
      { g: C(0.3, 0.3, -1.78, -0.45, s * 2.25, 'x', 10, 0.22), c: 0xff7820, p: 12 },
      { g: C(0.18, 1.5, -0.4, -0.38, s * 3.85, 'x', 8), c: OLIVE },
      { g: C(0.18, 1.5, -0.7, -0.38, s * 4.75, 'x', 8), c: OLIVE },
      { g: B(0.18, 0.12, 0.18, -2.2, 0.12, s * 6.7), ...navLight(s) },
    ]),
  ];
  return build(o, -0.8, 2.5, 0.75);
}
