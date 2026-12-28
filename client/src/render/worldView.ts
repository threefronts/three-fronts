import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SimClient, ViewUnit, ViewWreck } from '../client/client';
import { BTYPES, P_STRIDE, UF } from '../host/protocol';
import { FLOW_CELL, flowTexture } from './flow';
import { buildCrossings } from './crossings';
import { getMap } from '../sim/maps';
import { buildingMaterial, ghostify, inkScenery, PROP_TIME, propMaterial, roofMaterial, SHARED, terrainDepthMaterial, terrainMaterial, waterMaterial } from './materials';
import { SPOT, SPOTS, updateFog, withFog } from './fog';
import { PointView, Puffs } from './points';
import { cloneBalance, floorH, GRAV, isHero } from '../sim/config';
import { daylight } from '../sim/daycycle';
import { hullSize } from '../sim/hull';
import { Rng } from '../sim/rng';
import { turretAt } from './turretToss';
import { bakeCity, blankTex, type CityBake } from './roads';
import { BridgeView } from './bridges';
import * as BM from './buildingModels';
import { Vegetation } from './vegetation';
import { footStyle, TrackMarks, treadStyle } from './trackMarks';
import { PanelTiles } from './tiles';
import type { ViewBuilding } from '../client/client';
import * as M from './models';
import { infantry, skinnedDepthMaterial, UNIT_SCALE, type InfantryKind } from './infantry';
import { vehicles } from './vehicles';
import { BuildingLayers, buildingModels } from './buildingGlb';
import type { Stage } from './stage';
import { bakeDetailTexture, makeNoiseTexture } from './textures';
import { CHINOOK_GEAR, CHINOOK_HINGE, CHINOOK_RAMP_OPEN, CHINOOK_ROTORS, dragonHull, dragonTurret, ironsideHull, ironsideTurret, makeUnitEnv, rotorMaterial, titanHull, titanTurret, unitMaterial, UNIT_TIME } from './unitModels';
import {
  aaHullAegis, aaHullMilitia, aaTurretAegis, aaTurretMilitia,
  type FactionKey,
} from './factionModels';

const PLASTER = [0xd9c9a8, 0xc9a77a, 0xb9c4c8, 0xcf9f86, 0xe3dfd3, 0xa9b59a], BRICKS = [0x9a4a38, 0xb0764f, 0x8a6a58, 0xa8543f];
const CONCR = [0xb5b5b0, 0x9fa0a0, 0xc2c0b8], METALS = [0x6f8794, 0x8b9a7a, 0xa39a86, 0x7a8a9a], TILES = [0x8a3b2a, 0x6b3a2e, 0x5a4f48, 0x7a4a30], STONE = [0xb8ad98, 0xa89f8c];
type RoofKind = 'gable' | 'metal' | 'flat' | 'pad' | 'arch' | 'tiered' | 'sawtooth';
const STYLE: Record<string, Style> = {
  hq: { walls: [0xa9adaf, 0xb7b8b4], roof: 'flat', roofs: [0x56606c], props: ['dish', 'flag', 'bulk', 'antenna'] },
  tunnel: { walls: [0x9a7a52, 0x8a6e4a], roof: 'arch', roofs: [0x7a6646, 0x6e5c40], props: ['tunnelMouth', 'camo', 'sandbags'] },
  turret: { walls: CONCR, roof: 'flat', roofs: [0x5c5c50], props: ['gunHead', 'hesco', 'hesco'] },
  bunker: { walls: [0x7a7866, 0x6e6c5c], roof: 'flat', roofs: [0x4a4a40], props: ['mgHead', 'hedgehog', 'sandbags', 'hedgehog'] },
  rocketpit: { walls: [0xb39a6d, 0xa88f64], roof: 'flat', roofs: [0x5a4c38], props: ['rocketHead', 'sandbags', 'camo', 'crates'] },
  barracks: { walls: [0x7d8a6a, 0x8a8f6a, 0x8a846a], roof: 'gable', roofs: [0x4e5c30, 0x56622f], props: ['flag', 'ac', 'sandbags', 'camo'] },
  factory: { walls: METALS, roof: 'metal', roofs: [0x8a5a3a, 0x7a4e34], props: ['stack', 'vent', 'vent', 'bay', 'gantry'] },
  helipad: { walls: CONCR, roof: 'pad', roofs: [0x44464a], props: ['light'] },
  house: { walls: PLASTER, roof: 'gable', roofs: TILES, props: ['chimney', 'canopy'] },
  hall: { walls: STONE, roof: 'gable', roofs: [0x4a4f58, 0x5a4f48], props: ['chimney', 'chimney'] },
  apartment: { walls: BRICKS, roof: 'flat', roofs: [0x6e6c68, 0x7a756c], props: ['tank', 'ac', 'bulk', 'dish'] },
  tower: { walls: [0x9ea4a8, 0x8e9498], roof: 'flat', roofs: [0x6e6c68, 0x7a756c], props: ['antenna', 'dish', 'ac'] },
  shop: { walls: PLASTER, roof: 'flat', roofs: [0x6e6c68, 0x7a756c], props: ['ac', 'vent', 'tank'] },
  warehouse: { walls: METALS, roof: 'metal', roofs: [0x5d6a74, 0x7a6a5a, 0x6a7a6a], props: ['vent', 'vent', 'vent', 'ac'] },
  supplycenter: { walls: [0x8c949a, 0x9a8f7a, 0x7f8c84], roof: 'metal', roofs: [0xc09a3a, 0xb08c34], props: ['sign', 'ac', 'vent', 'bay', 'cargo', 'gantry'] },
  techlab: { walls: [0xd6dade, 0xc4cad0, 0xe2e2dc], roof: 'flat', roofs: [0xd4dade], props: ['radarBase', 'dome', 'array', 'blink', 'ac'] },
  radar: { walls: [0x8c949a, 0x9aa0a4], roof: 'flat', roofs: [0x3e6a8a], props: ['radarBase', 'array', 'ac'], facade: 'techlab' },
  dropzone: { walls: [0x8a8f7a, 0x7a806a], roof: 'pad', roofs: [0x44464a], props: ['dropPad', 'light', 'sign'], facade: 'supplycenter' },
  flak: { walls: [0x7a7866, 0x6e6c5c], roof: 'flat', roofs: [0x4a4a40], props: ['flakHead', 'sandbags', 'sandbags'], facade: 'turret' },
  emplacement: { walls: [0x6e6a58, 0x62604e], roof: 'flat', roofs: [0x4a4a40], props: ['heavyGun', 'sandbags', 'sandbags', 'camo'], facade: 'bunker' },
  market: { walls: [0xd9b98a, 0xc9a77a, 0xe0c9a0], roof: 'flat', roofs: [0xa8583a], props: ['coin', 'stall', 'stall', 'dish', 'ac'], facade: 'shop' },
  uplink: { walls: [0x8fa0ae, 0x9aa9b6], roof: 'flat', roofs: [0x2e4a66], props: ['antenna', 'array', 'dish', 'blink'], facade: 'techlab' },
  recoverybay: { walls: [0x7f8f9c, 0x8a98a4], roof: 'metal', roofs: [0x4e6a86, 0x5a7896], props: ['bay', 'gantry', 'light', 'light', 'cargo'], facade: 'warehouse' },
  farm: { walls: [0xb5884e, 0xa67c46], roof: 'gable', roofs: [0x7a2a22, 0x8a3a2a], props: ['flag', 'barrels', 'crates', 'tent'], facade: 'house' },
  speaker: { walls: [0xa53e30, 0x983a2c], roof: 'flat', roofs: [0x6a2620], props: ['pagoda', 'antenna', 'flag'], facade: 'tower' },
  cache: { walls: [0x9a7a52, 0x8a6e4a], roof: 'arch', roofs: [0x6a5a40], props: ['camo', 'crates', 'barrels'], facade: 'tunnel' },
};
const VILLAGE = new Set(['house', 'hall', 'shop', 'apartment', 'tower']), LOD_ZOOM = 55;
const BIO_STYLE: Record<string, Partial<Style>> = {
  desert: { walls: [0xc9a070, 0xb88d5f, 0xd9b785, 0xa87a50], roofs: [0xb08a5e, 0x9c7a50] },
  temperate: { walls: [0x8a6a4a, 0x6e5238, 0xd9c9a8, 0xc9b98f], roofs: [0x5a4a3a, 0x6b4a32] },
  urban: { walls: [0xe3cda6, 0xcf8f6c, 0xa9bfae, 0xd9b77e, 0x98adc4], roofs: [0xa9583c, 0x66727e, 0x8a5548, 0x6f8266] },
};
const DRESS = ['bench', 'bin', 'busStop', 'fence'];
const BAL = cloneBalance();
const FACTION_TINT: Record<string, [number, number, number]> = { aegis: [0x7f93a6, 0x2e3a46, 0.6], dominion: [0xa8483e, 0x6a2a22, 0.6], militia: [0xd2b27c, 0x8a6e4c, 0.65] };
const HEADS = ['gunHead', 'mgHead', 'rocketHead', 'flakHead', 'heavyGun', 'patriotHead', 'zuHead', 'howitzerHead', 'mortarHead'];
const FACTION_CAMO: Record<string, number> = { aegis: 2, dominion: 0, militia: 1 };
const FACTION_SCALE: Record<string, Record<string, number>> = { aegis: { tank: 1.05, heli: 1.05, chinook: 0.85, ironside: 1.16, titan: 1.28 }, dominion: { tank: 1.14, howitzer: 1.1, dragon: 1.25 }, militia: { tank: 0.86, howitzer: 0.9, heli: 0.9, squad: 0.95 } };
type Style = { walls: number[]; roof: RoofKind; roofs: number[]; props: string[]; facade?: string };
const FACTION_STYLE: Record<string, Record<string, Partial<Style>>> = {
  aegis: {
    hq: { walls: [0xa9b9c6, 0x9fb0bf], roof: 'flat', roofs: [0x3d4c5c], facade: 'tower' },
    barracks: { walls: [0x8fa0ae, 0x9aa9b6], roof: 'flat', roofs: [0x4a5662], facade: 'shop' },
    factory: { walls: [0x7f8f9c, 0x8a98a4], roof: 'arch', roofs: [0x4e6a86, 0x5a7896], facade: 'techlab' },
    supplycenter: { walls: [0x94a2ae, 0x8898a6], roof: 'sawtooth', roofs: [0x506880], facade: 'supplycenter' },
    techlab: { walls: [0xdce4ea, 0xcad6e0], roof: 'flat', roofs: [0x4b7496], facade: 'techlab' },
    radar: { walls: [0x9aa8b4], roof: 'flat', roofs: [0x355e82], facade: 'techlab' },
    helipad: { walls: [0x8d9aa4], roof: 'pad', roofs: [0x3b444e] },
    dropzone: { walls: [0x8a96a0], roof: 'pad', roofs: [0x42505e] },
    market: { walls: [0xb4c0ca], roof: 'flat', roofs: [0x4c6882], facade: 'shop' },
    flak: { walls: [0xb2b4ae], roof: 'flat', roofs: [0x3e4a56], facade: 'turret' },
    emplacement: { walls: [0xa8aaa4], roof: 'flat', roofs: [0x3c444c], facade: 'turret' },
  },
  dominion: {
    hq: { walls: [0xa53e30, 0x983a2c], roof: 'tiered', roofs: [0x7a241c], facade: 'hall' },
    barracks: { walls: [0x9a4a3a, 0x8a4638], roof: 'tiered', roofs: [0x7a2a22, 0x6a2620], facade: 'apartment' },
    factory: { walls: [0x4e545a, 0x444a50], roof: 'sawtooth', roofs: [0x7a3a2a, 0x6a3226], facade: 'warehouse' },
    supplycenter: { walls: [0x6e564a, 0x5f4b42], roof: 'sawtooth', roofs: [0x8c3a28], facade: 'warehouse' },
    techlab: { walls: [0xb8a898, 0xa8988a], roof: 'tiered', roofs: [0x6e2820], facade: 'hall' },
    radar: { walls: [0x6e6c68], roof: 'flat', roofs: [0x722e26], facade: 'apartment' },
    helipad: { walls: [0x6c6660], roof: 'pad', roofs: [0x4a3e38] },
    dropzone: { walls: [0x74685e], roof: 'pad', roofs: [0x5a342a] },
    market: { walls: [0xa84c3c, 0x9c4636], roof: 'tiered', roofs: [0x842c22], facade: 'hall' },
    flak: { walls: [0x7a7866], roof: 'flat', roofs: [0x5e5c54], facade: 'bunker' },
    emplacement: { walls: [0x6e6c5c], roof: 'flat', roofs: [0x56544c], facade: 'bunker' },
  },
  militia: {
    hq: { walls: [0xd9c49a, 0xcdb48a], roof: 'flat', roofs: [0x9a7a4a], facade: 'house' },
    barracks: { walls: [0xcdb48a], roof: 'arch', roofs: [0x8a6e3c, 0x7a5e32], facade: 'shop' },
    factory: { walls: [0x7d6a4e, 0x6e5c42], roof: 'arch', roofs: [0x6a5a48, 0x5e4e3e], facade: 'warehouse' },
    supplycenter: { walls: [0xc4aa80, 0xb89c72], roof: 'arch', roofs: [0x8a6c44], facade: 'house' },
    techlab: { walls: [0xc8b088, 0xbaa078], roof: 'flat', roofs: [0x7e623c], facade: 'house' },
    radar: { walls: [0xba9e74], roof: 'flat', roofs: [0x7a5e3c], facade: 'shop' },
    helipad: { walls: [0xa8926e], roof: 'pad', roofs: [0x5c5040] },
    dropzone: { walls: [0xb49c74], roof: 'pad', roofs: [0x6e5a3e] },
    market: { walls: [0xdec292, 0xd0b080], roof: 'flat', roofs: [0xa2663e], facade: 'house' },
    flak: { walls: [0xb39a6d], roof: 'flat', roofs: [0x6a5840], facade: 'rocketpit' },
    emplacement: { walls: [0xa88f64], roof: 'flat', roofs: [0x5e4e3a], facade: 'rocketpit' },
  },
};
const FACTION_PROPS: Record<string, Record<string, string[]>> = {
  aegis: {
    hq: ['radarBase', 'dome', 'solar', 'flag', 'blastWall'],
    barracks: ['flag', 'solar', 'dish', 'blastWall', 'crates'],
    factory: ['array', 'bay', 'gantry', 'vent', 'solar'],
    supplycenter: ['sign', 'solar', 'bay', 'cargo', 'gantry'],
    techlab: ['radarBase', 'dome', 'solar', 'array', 'blink'],
    radar: ['radarBase', 'array', 'solar', 'dish'],
    market: ['coin', 'solar', 'dish', 'ac'],
    flak: ['patriotHead', 'hesco', 'blastWall'],
    emplacement: ['howitzerHead', 'hesco', 'hesco', 'crates'],
  },
  dominion: {
    hq: ['pagoda', 'banner', 'starArch', 'flag', 'bulk'],
    barracks: ['pagoda', 'banner', 'flag', 'sandbags', 'barrels'],
    factory: ['stack', 'stack', 'banner', 'bay', 'gantry'],
    supplycenter: ['sign', 'banner', 'bay', 'cargo', 'gantry'],
    techlab: ['radarBase', 'pagoda', 'array', 'blink', 'banner'],
    radar: ['radarBase', 'array', 'banner', 'ac'],
    market: ['coin', 'starArch', 'stall', 'banner'],
    flak: ['flakHead', 'sandbags', 'banner'],
    emplacement: ['heavyGun', 'hedgehog', 'sandbags', 'barrels'],
  },
  militia: {
    hq: ['mudArch', 'watchtower', 'flag', 'camo', 'sandbags'],
    barracks: ['tent', 'awning', 'watchtower', 'sandbags', 'camo'],
    factory: ['stack', 'awning', 'crates', 'cargo', 'barrels'],
    supplycenter: ['sign', 'awning', 'bay', 'cargo', 'crates'],
    techlab: ['radarBase', 'mudArch', 'dish', 'camo', 'crates'],
    radar: ['radarBase', 'dish', 'watchtower', 'camo'],
    market: ['coin', 'mudArch', 'awning', 'stall', 'crates'],
    flak: ['zuHead', 'sandbags', 'camo'],
    emplacement: ['mortarHead', 'sandbags', 'camo', 'crates'],
  },
};
type Shape = 'box' | 'tower' | 'pit' | 'slab' | 'mound' | 'pad';
const SHAPE: Record<string, Shape> = { turret: 'tower', bunker: 'slab', rocketpit: 'pit', tunnel: 'mound', cache: 'mound', flak: 'slab', emplacement: 'slab' };
const FACTION_SHAPE: Record<string, Record<string, Shape>> = { aegis: { flak: 'pad', emplacement: 'pit' }, militia: { flak: 'pit', emplacement: 'pit' } };
const SHAPE_H: Partial<Record<Shape, number>> = { mound: 0.4, pad: 0.3 };
const GROUND = new Set(['tent', 'barrels', 'crates', 'blastWall', 'starArch', 'awning', 'hesco', 'hedgehog']);
const EXTRAS = ['barrels', 'crates', 'ac', 'vent'];
export interface Ghost { type: string; gx: number; gz: number; cx?: number; cz?: number; w: number; d: number; yaw?: number; ok: boolean }
type Sink = { bm: THREE.InstancedMesh; bA: THREE.InstancedBufferAttribute[]; pan: PanelTiles; roofs: Record<string, { mesh: THREE.InstancedMesh; team: THREE.InstancedBufferAttribute; roof: THREE.InstancedBufferAttribute; n: number }>; n: number };
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Hull pitch and roll on springs: squats under acceleration, dives when braking, leans out of turns, rocks on recoil.
const RECOIL = 0.5, SPRING_K = 60, SPRING_C = 9, PITCH_MAX = 0.08, ROLL_MAX = 0.06;
function suspension(s: US, speed: number, heading: number, dt: number) {
  if (dt <= 0) return; const h = Math.min(dt, 0.05), prev = s.sv;
  s.sv += (speed - s.sv) * Math.min(1, dt * 8);
  const acc = (s.sv - prev) / dt, turn = Math.atan2(Math.sin(heading - s.hh), Math.cos(heading - s.hh)) / dt; s.hh = heading;
  const tp = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, acc * 0.02)), tr = Math.max(-ROLL_MAX, Math.min(ROLL_MAX, -s.sv * turn * 0.012));
  s.pv += (SPRING_K * (tp - s.pa) - SPRING_C * s.pv) * h; s.pa += s.pv * h;
  s.rv += (SPRING_K * (tr - s.ra) - SPRING_C * s.rv) * h; s.ra += s.rv * h;
}
type US = { x: number; z: number; d: number; mv: number; rec: number; fl: number; seen: number; hp: number; hit: number; rp: number; rpm: number; el: number; n: number; dp: number; wk: number; eg: number; td: number; fd: number; fs: number; m?: number[][]; sv: number; hh: number; pa: number; pv: number; ra: number; rv: number };
const CORPSE_SECS = 8, FLING_SECS = 0.55, HERO_RING = 0xffd34d;
const BOMBER_LIFT = 3, BOMBER_SCALE = 0.35;
export const INF = new Set(['squad', 'rpg', 'sniper', 'phantom', 'medic', 'worker']), AIR = new Set(['heli', 'chinook', 'bomber']), DYN = ['radar', 'coin', 'jib', 'chute', 'dcrate'];

// distant mesas/hills so the battlefield reads as part of a region instead of a slab; kept low and 30+ units out so they never hide the playable edge
function horizon(size: number, biome: string, col: number) {
  const desert = biome === 'desert', n = Math.round(size / 6), rnd = new Rng(77);
  const geo = desert ? new THREE.CylinderGeometry(0.82, 1, 1, 7).translate(0, 0.5, 0) : new THREE.IcosahedronGeometry(1, 1).scale(1, 0.5, 1);
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(0.82), roughness: 1, flatShading: true });
  mat.onBeforeCompile = inkScenery;
  const mesh = new THREE.InstancedMesh(geo, mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const side = i % 4, t = rnd.range(-0.1, 1.1) * size, out = rnd.range(30, 140), w = rnd.range(14, 46);
    const x = side === 0 ? t : side === 1 ? t : side === 2 ? -out : size + out, z = side === 0 ? -out : side === 1 ? size + out : t;
    m.compose(new THREE.Vector3(x, -1.2, z), q.setFromAxisAngle(up, rnd.next() * 6.28), new THREE.Vector3(w, rnd.range(4, 9 + out * 0.04), w * rnd.range(0.6, 1)));
    mesh.setMatrixAt(i, m);
  }
  mesh.receiveShadow = true;
  return mesh;
}

export class WorldView {
  noise = makeNoiseTexture(); tex: THREE.DataTexture; terrain: THREE.Group; water: THREE.Mesh; waterMat: THREE.ShaderMaterial;
  city: CityBake | null; pts: PointView; puffs: Puffs; private main: Sink; private ghost: Sink; private ghostKey = ''; private ghostOk = true; private heads: [number, number, number, number, string][] = []; private bldEm: number[] = []; private emDirty = true; private lampN = 0;
  bMesh: THREE.InstancedMesh; ao: THREE.InstancedMesh; flarePool: THREE.InstancedMesh; bTeam: THREE.InstancedBufferAttribute; bInfo: THREE.InstancedBufferAttribute; bBlk: THREE.InstancedBufferAttribute; bPc: THREE.InstancedBufferAttribute;
  roofs: Record<string, { mesh: THREE.InstancedMesh; team: THREE.InstancedBufferAttribute; roof: THREE.InstancedBufferAttribute; n: number }> = {}; props: Record<string, THREE.InstancedMesh> = {}; veg: Vegetation; bridges: BridgeView;
  private styleCache = new Map<number, { wall: THREE.Color; roof: THREE.Color; seed: number }>();
  private lastTerrain = -1; private carve: (tex: Float32Array) => void;
  private I: Record<string, THREE.InstancedMesh> = {}; private X: Record<string, THREE.InstancedMesh> = {};
  private lods: { meshes: THREE.InstancedMesh[]; full: THREE.BufferGeometry; low: THREE.BufferGeometry }[] = []; private farLod = false;
  private teamAttr = new Map<THREE.InstancedMesh, THREE.InstancedBufferAttribute>();
  private animAttr = new Map<THREE.InstancedMesh, THREE.InstancedBufferAttribute>();
  private poseAttr = new Map<THREE.InstancedMesh, THREE.InstancedBufferAttribute>();
  private glbB!: BuildingLayers; private jeepGun!: Record<FactionKey, { gunX: number; gunY: number }>; private turretY: Record<string, number> = {}; private hinge: Partial<Record<FactionKey, { gunX: number; gunY: number }>> = {}; private tail: Record<string, { tailX: number; tailY: number }> = {};
  private us = new Map<number, US>(); private frame = 0; private biomeFac = 0;
  private dirtyMatrices = new WeakSet<THREE.InstancedMesh>();
  private dirtyAttributes = new WeakSet<THREE.BufferAttribute>();
  private previousCounts = new WeakMap<THREE.InstancedMesh, number>();
  private blasts: { x: number; z: number; r: number }[] = [];
  private falls: { x: number; y: number; z: number; yaw: number; t: number; col: [number, number, number, number]; fac: number; s: number; mesh: string; dx: number; dz: number; up: number }[] = [];
  private prevC = new Map<number, number>(); private workAt = new Map<number, number>(); private builtAt = new Map<number, number>(); private shotAt = new Map<number, number>(); private headYaw = new Map<number, number>();
  private dyn: { k: string; x: number; y: number; z: number; ph: number; sp: number; s: number; id: number }[] = []; private raise: { x: number; y: number; z: number; yaw: number; col: [number, number, number, number]; id: number }[] = []; private flagN = 0; private nowT = 0; private aura: THREE.InstancedMesh; private selRing: THREE.InstancedMesh;
  private m = new THREE.Matrix4(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(1, 1, 1); private c = new THREE.Color(); private v3 = new THREE.Vector3(); private e2 = new THREE.Euler();
  stats = { units: 0, blocks: 0 }; private up = new THREE.Vector3(0, 1, 0);

  constructor(private stage: Stage, private client: SimClient) {
    SHARED.noise = this.noise; stage.shadowDepth = client.biome === 'urban' ? 0.45 : 1;
    const SIZE = client.size, N = SIZE + 1;
    this.tex = new THREE.DataTexture(client.terrainTex, N, N, THREE.RGBAFormat, THREE.FloatType);
    // the terrain shader samples it ~5x per pixel: one filtered read each instead of four texelFetch, where float filtering exists
    this.tex.minFilter = this.tex.magFilter = stage.renderer.extensions.has('OES_texture_float_linear') ? THREE.LinearFilter : THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    SHARED.terrain = this.tex;

    this.city = bakeCity(client.mapName, SIZE); const blank = blankTex();
    const detail = bakeDetailTexture(stage.renderer), ground = (deck: THREE.DataTexture) => withFog(terrainMaterial(this.noise, deck, SHARED.water, SIZE, client.biome, this.city?.road ?? blank, this.city?.light ?? blank, detail));
    const tm = ground(this.tex), dm = terrainDepthMaterial(this.tex, SIZE);
    this.carve = buildCrossings(getMap(client.mapName), client.terrain, stage.scene, this.tex.magFilter as THREE.MagnificationTextureFilter, ground); this.carve(client.terrainTex);
    this.terrain = new THREE.Group();
    const T = 48, grids = new Map<string, THREE.BufferGeometry>();
    const grid = (w: number, d: number) => {
      const known = grids.get(`${w}x${d}`); if (known) return known;
      const W = w + 1, pos = new Float32Array(W * (d + 1) * 3), idx = new Uint16Array(w * d * 6); let k = 0;
      for (let j = 0; j <= d; j++) for (let i = 0; i <= w; i++) { const o = (j * W + i) * 3; pos[o] = i; pos[o + 2] = j; }
      for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const a = j * W + i, b = a + 1, c = a + W, e = c + 1; idx.set([a, c, b, b, c, e], k); k += 6; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.boundingBox = new THREE.Box3(new THREE.Vector3(0, -40, 0), new THREE.Vector3(w, 90, d)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
      grids.set(`${w}x${d}`, g); return g;
    };
    for (let tz = 0; tz < SIZE; tz += T) for (let tx = 0; tx < SIZE; tx += T) {
      const m = new THREE.Mesh(grid(Math.min(T, SIZE - tx), Math.min(T, SIZE - tz)), tm); m.position.set(tx, 0, tz); m.customDepthMaterial = dm; m.receiveShadow = true; m.castShadow = true; this.terrain.add(m);
      // drawn after other opaques so covered ground is never shaded
      m.renderOrder = 1;
    }
    stage.scene.add(this.terrain);

    this.waterMat = waterMaterial(this.noise, this.tex, 2.4, SIZE, flowTexture(getMap(client.mapName), SIZE, client.terrain), FLOW_CELL);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2).translate(SIZE / 2, 2.4, SIZE / 2), this.waterMat);
    this.water.renderOrder = 5; stage.scene.add(this.water);
    const skirtCol = client.biome === 'desert' ? 0xa88a62 : client.biome === 'urban' ? 0x6a6e68 : 0x4f6b34;
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(SIZE / 2, -1, SIZE / 2), new THREE.MeshStandardMaterial({ color: skirtCol, roughness: 1 }));
    stage.scene.add(skirt);
    stage.scene.add(horizon(SIZE, client.biome, skirtCol));

    const bg = new THREE.BoxGeometry(1, 1, 1), cap = 24000, att = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    this.bTeam = att(4); this.bInfo = att(4); this.bBlk = att(4); this.bPc = att(3);
    bg.setAttribute('aTeam', this.bTeam); bg.setAttribute('aInfo', this.bInfo); bg.setAttribute('aBlk', this.bBlk); bg.setAttribute('aPc', this.bPc);
    this.bMesh = new THREE.InstancedMesh(bg, withFog(buildingMaterial(this.noise)), cap); this.bMesh.count = 0;
    const pan = new PanelTiles(stage.scene, withFog(buildingMaterial(this.noise, true)), 0, BM.facadePanel(), BM.facadePanel(true));
    this.bMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bMesh.castShadow = this.bMesh.receiveShadow = true; this.bMesh.frustumCulled = false; stage.scene.add(this.bMesh);
    const ac = document.createElement('canvas'); ac.width = ac.height = 128; const ax = ac.getContext('2d')!; ax.filter = 'blur(12px)'; ax.fillStyle = 'rgba(0,0,0,0.75)'; ax.fillRect(34, 34, 60, 60);
    this.ao = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ac), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 400);
    this.ao.count = 0; this.ao.renderOrder = 1; this.ao.frustumCulled = false; stage.scene.add(this.ao);
    const fc = document.createElement('canvas'); fc.width = fc.height = 128; const fx2 = fc.getContext('2d')!;
    const fg = fx2.createRadialGradient(64, 64, 4, 64, 64, 64); fg.addColorStop(0, 'rgba(255,246,196,0.48)'); fg.addColorStop(0.55, 'rgba(255,224,132,0.18)'); fg.addColorStop(1, 'rgba(255,210,100,0)');
    fx2.fillStyle = fg; fx2.fillRect(0, 0, 128, 128);
    this.flarePool = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(fc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 16);
    this.flarePool.count = 0; this.flarePool.renderOrder = 3; this.flarePool.frustumCulled = false; stage.scene.add(this.flarePool);
    const rm = withFog(roofMaterial(this.noise));
    for (const [name, geo, rcap] of [['gable', BM.roofGable(), 900], ['flat', BM.roofFlat(), 900], ['arch', BM.roofArch(), 400], ['tiered', BM.roofTiered(), 400], ['sawtooth', BM.roofSawtooth(), 400]] as const) {
      const g = geo.clone(), ra = new THREE.InstancedBufferAttribute(new Float32Array(rcap * 4), 4).setUsage(THREE.DynamicDrawUsage), ta = new THREE.InstancedBufferAttribute(new Float32Array(rcap * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aTeam', ta); g.setAttribute('aRoof', ra);
      if (!g.getAttribute('aIn')) g.setAttribute('aIn', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      const mesh = new THREE.InstancedMesh(g, rm, rcap); mesh.count = 0; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; stage.scene.add(mesh);
      this.roofs[name] = { mesh, team: ta, roof: ra, n: 0 };
    }

    const propM = withFog(propMaterial());
    const mk = (name: string, geo: THREE.BufferGeometry, cap: number, into = this.I) => {
      const mat = propM;
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aTeam', a);
      const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = true; m.frustumCulled = false; stage.scene.add(m); into[name] = m; this.teamAttr.set(m, a);
    };
    const env = makeUnitEnv(stage.renderer), hullM = unitMaterial(env, { dirtY: 0.8 }), topM = unitMaterial(env, { dirtY: -9 });
    const inf = infantry(), xrayOf = new Map<THREE.Material, THREE.Material>([[hullM, unitMaterial(env, { dirtY: 0.8, xray: true })], [topM, unitMaterial(env, { dirtY: -9, xray: true })]]);
    const skinned = new Map<InfantryKind, { mat: THREE.Material; depth: THREE.Material }>();
    const mkInf = (name: string, kind: InfantryKind, fac: FactionKey, cap: number, ghost = false) => {
      let s = skinned.get(kind);
      if (!s) { const skin = inf.skin(kind); s = { mat: unitMaterial(env, { dirtY: 0.45, skin }), depth: skinnedDepthMaterial(skin, UNIT_TIME) }; xrayOf.set(s.mat, unitMaterial(env, { dirtY: 0.45, skin, xray: true })); skinned.set(kind, s); }
      mkU(name, inf.geo(kind, fac), cap, ghost ? unitMaterial(env, { dirtY: 0.45, skin: inf.skin(kind), ghost: true }) : s.mat); this.I[name].customDepthMaterial = s.depth;
    };
    const mkU = (name: string, geo: THREE.BufferGeometry, cap: number, mat: THREE.Material) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aTeam', a);
      const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAnim', b);
      const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = !(mat as THREE.MeshBasicMaterial).transparent; m.frustumCulled = false; stage.scene.add(m); m.name = name; this.I[name] = m; this.teamAttr.set(m, a); this.animAttr.set(m, b);
      if ((mat as THREE.Material).defines?.SKIN) { const pa = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aPose', pa); this.poseAttr.set(m, pa); }
      const xm = xrayOf.get(mat);
      if (xm && !/^(w[A-Z]|heli|phantomG)/.test(name)) {
        // silhouettes behind buildings are flat colour, so the LOD always does
        const x = new THREE.InstancedMesh((geo.userData.lod as THREE.BufferGeometry | undefined) ?? geo, xm, cap); x.instanceMatrix = m.instanceMatrix; x.count = 0; x.frustumCulled = false; x.renderOrder = 1; m.renderOrder = 2; stage.scene.add(x); this.X[name] = x;
      }
      const low = geo.userData.lod as THREE.BufferGeometry | undefined;
      if (low) { low.setAttribute('aTeam', a); low.setAttribute('aAnim', b); const pa = this.poseAttr.get(m); if (pa) low.setAttribute('aPose', pa); this.lods.push({ meshes: [m], full: geo, low }); }
    };
    this.glbB = new BuildingLayers(stage.scene, buildingModels());
    const noTurret = () => new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3));
    const vh = vehicles(), sfx = (f: FactionKey) => (f === 'aegis' ? '' : `_${f}`);
    for (const f of ['aegis', 'dominion', 'militia'] as const) {
      mkU(`tankHull${sfx(f)}`, vh.geo(`tank_${f}_hull`), 200, hullM); mkU(`tankTurret${sfx(f)}`, vh.geo(`tank_${f}_turret`), 200, topM);
      mkU(`wTankHull${sfx(f)}`, vh.geo(`tank_${f}_hull`), 64, hullM); mkU(`wTankTurret${sfx(f)}`, vh.geo(`tank_${f}_turret`), 64, topM);
      mkU(`heliBody${sfx(f)}`, vh.geo(`heli_${f}`), 120, topM); mkU(`wHeli${sfx(f)}`, vh.geo(`heli_${f}`), 64, topM);
      this.turretY[`tankTurret${sfx(f)}`] = vh.meta(`tank_${f}_hull`).turretY; this.tail[`heliBody${sfx(f)}`] = vh.meta(`heli_${f}`) as { tailX: number; tailY: number };
    }
    mkU('howHull', vh.geo('how_aegis_hull'), 120, hullM); mkU('howGun', vh.geo('how_aegis_turret'), 120, topM); this.turretY.howGun = vh.meta('how_aegis_hull').turretY;
    mkU('howHull_dominion', vh.geo('how_dominion_hull'), 120, hullM); mkU('howGun_dominion', vh.geo('how_dominion_gun'), 120, topM);
    mkU('howHull_militia', vh.geo('scud_hull'), 120, hullM); mkU('howGun_militia', vh.geo('scud_gun'), 120, topM);
    this.hinge = { dominion: vh.meta('how_dominion_hull') as { gunX: number; gunY: number }, militia: vh.meta('scud_hull') as { gunX: number; gunY: number } };
    mkU('howMissile_militia', vh.geo('scud_missile'), 120, topM);
    const fly = vh.geo('scud_missile').clone(), mid = (fly.computeBoundingBox(), fly.boundingBox!).getCenter(new THREE.Vector3()); fly.translate(-mid.x, -mid.y, -mid.z); fly.userData = {}; mkU('scudFlight', fly, 40, topM);
    for (const f of ['aegis', 'dominion', 'militia'] as const) {
      mkInf(`soldier_${f}`, 'rifle', f, 900); mkInf(`rpg_${f}`, 'rpg', f, 450); mkInf(`sniper_${f}`, 'sniper', f, 200);
    }
    mkU('builder', vh.geo('dozer'), 120, hullM); mkU('truck', vh.geo('truck'), 120, hullM);
    const rot = rotorMaterial(); mkU('heliRotor', M.heliRotor(), 240, rot); this.I.heliRotor.renderOrder = 6;
    mkU('wHowHull', vh.geo('how_aegis_hull'), 64, hullM); mkU('wHowHull_dominion', vh.geo('how_dominion_hull'), 64, hullM); mkU('wHowHull_militia', vehicles().geo('scud_hull'), 64, hullM);
    mkU('wBuilder', vh.geo('dozer'), 32, hullM); mkU('wTruck', vh.geo('truck'), 32, hullM);
    const paintGeo = (parts: THREE.BufferGeometry[], hex: number) => {
      const c = new THREE.Color(hex), list = parts.map((p) => { const g = p.index ? p.toNonIndexed() : p; const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g; });
      return mergeGeometries(list, false)!;
    };
    mk('boltArmor', paintGeo([new THREE.BoxGeometry(2.4, 0.55, 0.16).translate(0, 0.65, 1.28), new THREE.BoxGeometry(2.4, 0.55, 0.16).translate(0, 0.65, -1.28)], 0x6f685a), 180);
    mk('boltRockets', paintGeo([new THREE.BoxGeometry(0.95, 0.48, 0.52).translate(-0.1, 1.48, 1.12), new THREE.BoxGeometry(0.18, 0.36, 0.18).translate(-0.1, 1.15, 1.0)], 0x7c5838), 180);
    mk('boltTurbo', paintGeo([new THREE.CylinderGeometry(0.11, 0.13, 1.1, 6).translate(-1.32, 1.38, 0.56), new THREE.CylinderGeometry(0.11, 0.13, 1.1, 6).translate(-1.32, 1.38, -0.56)], 0x4b4844), 180);
    mk('sandbag', paintGeo([-0.8, -0.4, 0, 0.4, 0.8].map((a) => new THREE.BoxGeometry(0.42, 0.32, 0.62).rotateY(-a).translate(Math.cos(a) * 1.15, 0.16, Math.sin(a) * 1.15)), 0xb39a6d), 240);
    mkU('jeep', vh.geo('jeep_aegis'), 120, hullM); mkU('jeep_dominion', vh.geo('jeep_dominion'), 120, hullM); mkU('jeep_militia', vh.geo('jeep_militia'), 120, hullM);
    this.jeepGun = { aegis: vh.meta('jeep_aegis'), dominion: vh.meta('jeep_dominion'), militia: vh.meta('jeep_militia') } as Record<FactionKey, { gunX: number; gunY: number }>;
    mkU('aaHull', vh.geo('aa_dominion_hull'), 120, hullM); mkU('aaTurret', vh.geo('aa_dominion_turret'), 120, topM); this.turretY.aaTurret = vh.meta('aa_dominion_hull').turretY;
    mkU('aaHull_aegis', aaHullAegis(), 120, hullM); mkU('aaTurret_aegis', aaTurretAegis(), 120, topM);
    mkU('aaHull_militia', aaHullMilitia(), 120, hullM); mkU('aaTurret_militia', aaTurretMilitia(), 120, topM);
    mkU('titanHull', titanHull(), 16, hullM); mkU('titanTurret', titanTurret(), 16, topM); mkU('dragonHull', dragonHull(), 16, hullM); mkU('dragonTurret', dragonTurret(), 16, topM);
    mkInf('phantom', 'rifle', 'aegis', 16); mkInf('phantomG', 'rifle', 'aegis', 16, true); this.I.phantomG.renderOrder = 6;
    // the GLB APC/troop truck carries its own weapon mount and the Chinook its own ramp, so those separate parts draw nothing
    for (const [f, hull] of [['', 'apc'], ['_dominion', 'apc_dominion'], ['_militia', 'truck']] as const) {
      mkU(`apcHull${f}`, vh.geo(hull), 120, hullM); mkU(`apcTurret${f}`, noTurret(), 120, topM); mkU(`wApc${f}`, vh.geo(hull), 32, hullM);
    }
    mkInf('medic', 'medic', 'aegis', 200); mkInf('worker', 'worker', 'militia', 300);
    mkU('heliChinook', vh.geo('chinook'), 40, topM); mkU('heliChinookRamp', noTurret(), 40, topM); mkU('wChinook', vh.geo('chinook'), 16, topM);
    mkU('ironsideHull', ironsideHull(), 120, hullM); mkU('ironsideTurret', ironsideTurret(), 120, topM); mkU('wIronsideHull', ironsideHull(), 32, hullM); mkU('wIronsideTurret', ironsideTurret(), 32, topM);
    mkU('hunterHull', vh.geo('hunter_hull'), 120, hullM); mkU('hunterTurret', vh.geo('hunter_turret'), 120, topM); mkU('wHunterHull', vh.geo('hunter_hull'), 32, hullM); this.turretY.hunterTurret = vh.meta('hunter_hull').turretY;
    mkU('vbied', vh.geo('vbied'), 120, hullM);
    mkU('bomber_aegis', vh.geo('bomber_aegis'), 8, topM); mkU('bomber', vh.geo('bomber'), 8, topM);
    this.aura = new THREE.InstancedMesh(new THREE.RingGeometry(0.96, 1, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), 64);
    this.aura.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(64 * 3), 3); this.aura.count = 0; this.aura.frustumCulled = false; this.aura.renderOrder = 2; stage.scene.add(this.aura);
    const rc = document.createElement('canvas'); rc.width = rc.height = 128; const rx = rc.getContext('2d')!;
    for (const [w, c] of [[10, 'rgba(12,10,8,0.8)'], [4.5, '#fff']] as const) { rx.lineWidth = w; rx.strokeStyle = c; rx.beginPath(); rx.arc(64, 64, 54, 0, 7); rx.stroke(); }
    this.selRing = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 400);
    this.selRing.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(400 * 3), 3); this.selRing.count = 0; this.selRing.frustumCulled = false; this.selRing.renderOrder = 2; stage.scene.add(this.selRing);
    const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bx = bc.getContext('2d')!, gr = bx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = gr; bx.fillRect(0, 0, 64, 64);
    mkU('blob', new THREE.PlaneGeometry(1.7, 1).rotateX(-Math.PI / 2), 2400, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.I.blob.renderOrder = 1;
    this.biomeFac = client.biome === 'desert' ? 1 : client.biome === 'urban' ? 2 : 0;
    this.marks = new TrackMarks(stage.scene, treadStyle()); this.steps = new TrackMarks(stage.scene, footStyle());
    this.pts = new PointView(stage); this.puffs = new Puffs(stage.scene);
    for (const [n, g] of Object.entries({ radarBase: BM.propRadarBase(), radar: BM.propRadar(), dome: BM.propDome(), array: BM.propArray(), sign: BM.propSign(), bay: BM.propBay(), cargo: BM.propCargo(), gantry: BM.propGantry(), blink: BM.propBlink(), chimney: BM.propChimney(), ac: BM.propAC(), tank: BM.propTank(), bulk: BM.propBulkhead(), mast: BM.propMast(), antenna: BM.propAntenna(), stack: BM.propStack(), dish: BM.propDish(), vent: BM.propVent(), light: BM.propPadLight(), canopy: BM.propCanopy(), flag: BM.propFlag(), sandbags: BM.propSandbags(), tent: BM.propTent(), barrels: BM.propBarrels(), crates: BM.propCrates(), camo: BM.propCamoNet(), pagoda: BM.propPagoda(), watchtower: BM.propWatchtower(), solar: BM.propSolar(), blastWall: BM.propBlastWall(), banner: BM.propBanner(), starArch: BM.propStarArch(), awning: BM.propAwning(), mudArch: BM.propMudArch(), gunHead: BM.propGunHead(), mgHead: BM.propMgHead(), rocketHead: BM.propRocketHead(), flakHead: BM.propFlakHead(), heavyGun: BM.propHeavyGun(), patriotHead: BM.propPatriotHead(), zuHead: BM.propZuHead(), howitzerHead: BM.propHowitzerHead(), mortarHead: BM.propMortarHead(), hesco: BM.propHesco(), hedgehog: BM.propHedgehog(), tunnelMouth: BM.propTunnelMouth(), dropPad: BM.propDropPad(), craneMast: BM.propCraneMast(), jib: BM.propCraneJib(), chute: BM.propChute(), dcrate: BM.propDropCrate(), coin: BM.propCoin(), stall: BM.propStall() })) mk(n, g, 700, this.props);
    mk('scaf', BM.propScaffold(), 3000, this.props); mk('rubbleA', BM.propRubble(false, 7), 2000, this.props); mk('rubbleB', BM.propRubble(true, 31), 2000, this.props); mk('gear', BM.propGear(), 64, this.props);
    for (const m of Object.values(this.props)) m.castShadow = true;
    this.props.craneMast.castShadow = this.props.jib.castShadow = false;
    if (this.city) {
      const L = this.city.lamps, n = L.length / 3; mk('lamp', BM.propLamp(), Math.max(1, n), this.props);
      for (const [k, g] of [['bench', BM.propBench()], ['bin', BM.propBin()], ['busStop', BM.propBusStop()], ['fence', BM.propFence()]] as const) mk(k, g, 300, this.props);
      for (let i = 0; i < n; i++) this.put(this.props.lamp, i, L[i * 3], client.terrain.heightAt(L[i * 3], L[i * 3 + 1]), L[i * 3 + 1], L[i * 3 + 2], 0, 0, [1, 1, 1, 1]);
      this.lampN = n;
    }
    this.veg = new Vegetation(stage, client); this.bridges = new BridgeView(stage.scene, client);
    this.main = { bm: this.bMesh, bA: [this.bTeam, this.bInfo, this.bBlk, this.bPc], pan, roofs: this.roofs, n: 0 };
    this.ghost = this.makeGhostSink(stage.scene);
    stage.scene.fog = new THREE.FogExp2(0x6d8190, 0.0004);
  }

  private team(owner: number): [number, number, number] { const p = this.client.players[owner]; this.c.setHex(p ? p.color : 0x888888); return [this.c.r, this.c.g, this.c.b]; }

  private put(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, rgba: [number, number, number, number], s = 1) {
    this.e.set(roll, yaw, pitch, 'YZX'); this.q.setFromEuler(this.e); this.p.set(x, y, z); this.sc.set(s, s, s);
    this.m.compose(this.p, this.q, this.sc);
    const matrix = mesh.instanceMatrix.array as Float32Array, offset = i * 16;
    let matrixChanged = false;
    for (let k = 0; k < 16; k++) if (matrix[offset + k] !== this.m.elements[k]) { matrixChanged = true; break; }
    if (matrixChanged) { mesh.setMatrixAt(i, this.m); this.dirtyMatrices.add(mesh); this.stage.invalidateShadows(); }
    const a = this.teamAttr.get(mesh)!;
    const values = a.array as Float32Array, at = i * 4;
    if (values[at] !== rgba[0] || values[at + 1] !== rgba[1] || values[at + 2] !== rgba[2] || values[at + 3] !== rgba[3]) {
      values[at] = rgba[0]; values[at + 1] = rgba[1]; values[at + 2] = rgba[2]; values[at + 3] = rgba[3];
      this.dirtyAttributes.add(a);
    }
  }

  private anim(mesh: THREE.InstancedMesh, i: number, a0: number, a1: number, a2: number, a3: number) {
    const attribute = this.animAttr.get(mesh)!;
    const a = attribute.array as Float32Array, at = i * 4;
    if (a[at] !== a0 || a[at + 1] !== a1 || a[at + 2] !== a2 || a[at + 3] !== a3) {
      a[at] = a0; a[at + 1] = a1; a[at + 2] = a2; a[at + 3] = a3;
      this.dirtyAttributes.add(attribute);
      this.stage.invalidateShadows();
    }
  }

  private local(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, lx: number, ly: number, lz: number) {
    return this.v3.set(lx, ly, lz).applyEuler(this.e2.set(roll, yaw, pitch, 'YZX')).add(this.sc.set(x, y, z));
  }
  private pose(mesh: THREE.InstancedMesh, i: number, v: number) {
    const pa = this.poseAttr.get(mesh); if (!pa) return;
    const ps = pa.array as Float32Array; if (ps[i] !== v) { ps[i] = v; this.dirtyAttributes.add(pa); }
  }

  private commit(mesh: THREE.InstancedMesh, ...attributes: (THREE.BufferAttribute | null | undefined)[]) {
    const previousCount = this.previousCounts.get(mesh), countChanged = previousCount !== undefined && previousCount !== mesh.count;
    this.previousCounts.set(mesh, mesh.count);
    if (this.dirtyMatrices.delete(mesh)) mesh.instanceMatrix.needsUpdate = true;
    else if (countChanged && mesh.count > 0) mesh.instanceMatrix.needsUpdate = true;
    for (const attribute of attributes) if (attribute && (this.dirtyAttributes.delete(attribute) || countChanged && mesh.count > 0)) attribute.needsUpdate = true;
  }
  private fac(owner: number): number { return FACTION_CAMO[this.client.setup[owner]?.faction ?? ''] ?? this.biomeFac; }
  private faction(owner: number): FactionKey {
    const f = this.client.setup[owner]?.faction;
    return f === 'dominion' || f === 'militia' ? f : 'aegis';
  }
  private vs(owner: number, kind: string) { return FACTION_SCALE[this.client.setup[owner]?.faction ?? '']?.[kind] ?? 1; }
  private marks: TrackMarks; private steps: TrackMarks;
  private footLife(x: number, z: number) {
    const t = this.client.terrain, h = t.heightAt(x, z);
    if (t.scorchAt(x, z) > 0.5 || t.pavedAt(x, z) > 0.2) return 0;
    if (h < t.waterLevel + 1.5 || this.client.biome === 'desert') return t.slopeAt(x, z) < 0.5 ? 24 : 0;
    return t.slopeAt(x, z) < 0.3 ? 12 : 0;
  }
  private footsteps(u: ViewUnit, st: US, pts: [number, number][], now: number) {
    if (u.stealth || st.mv < 0.4 || st.d - st.fd < 1.3 || this.stage.zoom > 85) return;
    st.fd = st.d; if (Math.hypot(u.x - this.stage.target.x, u.z - this.stage.target.z) > this.stage.zoom * 1.1) return;
    const life = this.footLife(u.x, u.z); if (!life) return;
    st.fs ^= 1; const yaw = -u.heading, side = st.fs ? 0.12 : -0.12, cs = Math.cos(yaw), sn = Math.sin(yaw), t = this.client.terrain;
    for (const [x, z] of pts) this.steps.print(x + sn * side, t.heightAt(x, z), z + cs * side, yaw, 0.17, 0.3, life, now);
  }
  private fall(x: number, z: number, yaw: number, owner: number, mesh: string, t: number) {
    if (this.falls.length >= 300) this.falls.shift();
    const f = { x, y: 0, z, yaw, t, col: [...this.team(owner), 1] as [number, number, number, number], fac: this.fac(owner), s: UNIT_SCALE * this.vs(owner, 'squad'), mesh, dx: 0, dz: 0, up: 0 };
    const b = this.blasts.find((e) => Math.hypot(x - e.x, z - e.z) < e.r + 1.5);
    if (b) {
      const a = Math.hypot(x - b.x, z - b.z) > 0.1 ? Math.atan2(z - b.z, x - b.x) : Math.random() * 6.28, d = Math.min(4, 1 + b.r * 0.4) * (0.6 + Math.random() * 0.6);
      f.dx = Math.cos(a) * d; f.dz = Math.sin(a) * d; f.up = d * 0.45; f.yaw = Math.PI - a;
    }
    this.falls.push(f);
  }
  private ust(u: ViewUnit, dt: number) {
    let s = this.us.get(u.id);
    if (!s) { s = { x: u.x, z: u.z, d: (u.id * 1.7) % 6, mv: 0, rec: 0, fl: 0, seen: 0, hp: u.hp, hit: 0, rp: u.id, rpm: 0.4, el: 0.06, n: -1, dp: 0, wk: 0, eg: 0, td: 0, fd: 0, fs: 0, sv: 0, hh: u.heading, pa: 0, pv: 0, ra: 0, rv: 0 }; this.us.set(u.id, s); }
    const dd = Math.hypot(u.x - s.x, u.z - s.z); s.x = u.x; s.z = u.z; if (dd < 5) s.d += dd;
    s.mv += (Math.min(1, dt > 0 ? dd / dt / 3 : 0) - s.mv) * Math.min(1, dt * 6);
    if (u.flash && !s.fl) { s.rec = 1; s.pv += RECOIL * Math.cos(u.turret - u.heading); s.rv += RECOIL * Math.sin(u.turret - u.heading); }
    s.fl = u.flash; s.rec = Math.max(0, s.rec - dt * 3); s.seen = this.frame;
    suspension(s, dd < 5 && dt > 0 ? dd / dt : s.sv, u.heading, dt);
    if (u.hp < s.hp - 0.5) s.hit = 1; s.hp = u.hp; s.hit = Math.max(0, s.hit - dt * 5);
    return s;
  }

  update(now: number, dt: number) {
    this.pickLod();
    const c = this.client, t = c.terrain; UNIT_TIME.value = now / 1000; this.stage.setTime(c.time); this.nowT = now;
    if (++this.frame % 300 === 0) for (const [id, s] of this.us) if (this.frame - s.seen > 60) this.us.delete(id);
    const terrainChanged = c.terrainVersion !== this.lastTerrain;
    if (terrainChanged) this.veg.update(now, c.terrainDirty);
    if (terrainChanged) {
      const tx = this.tex, N = tx.image.width, d = c.terrainDirty, same = tx.image.data === c.terrainTex, W = d[2] - d[0] + 1;
      this.lastTerrain = c.terrainVersion; tx.image.data = c.terrainTex; this.carve(c.terrainTex);
      if (same && W > 0 && W * (d[3] - d[1] + 1) < N * N / 2) for (let z = d[1]; z <= d[3]; z++) tx.addUpdateRange((z * N + d[0]) * 4, W * 4);
      d[0] = d[1] = Infinity; d[2] = d[3] = -Infinity; tx.needsUpdate = true;
    }
    this.waterMat.uniforms.uTime.value = now / 1000;
    this.marks.update(now); this.steps.update(now); this.bridges.update(dt);
    if (!terrainChanged) this.veg.update(now); updateFog(c.fog, c.fogN, c.fogVersion, c.size, dt); this.main.pan.lod(this.stage.target.x, this.stage.target.z, this.stage.zoom * 0.5);
    for (const b of c.buildings) { const p = this.prevC.get(b.id); if (p !== undefined && b.construct > p) { this.workAt.set(b.id, now); if (b.construct >= 1) this.builtAt.set(b.id, now); } this.prevC.set(b.id, b.construct); }
    if (c.buildings.some((b) => b.dirty)) this.rebuildBuildings();

    const cnt: Record<string, number> = {}; for (const k in this.I) cnt[k] = 0;
    const col: Record<number, [number, number, number, number]> = {};
    const tc = (o: number) => col[o] ?? (col[o] = [...this.team(o), 1] as [number, number, number, number]);
    const hc = (o: number, h: number, f = 0) => h > 0.01 || f ? [...tc(o).slice(0, 3), 1 + Math.min(h, 0.99) + f] as [number, number, number, number] : tc(o);
    let au = 0;
    const aura = (x: number, y: number, z: number, r: number, o: number, ph: number) => {
      if (au > 60) return; const k = (now / 2200 + ph) % 1;
      for (const [s, a] of [[r, 0.3], [r * (0.1 + 0.9 * k), 0.9 * (1 - k)]]) { this.c.setHex(c.players[o]?.color ?? 0xffffff).multiplyScalar(a); this.m.compose(this.p.set(x, y + 0.4, z), this.q.identity(), this.sc.set(s, 1, s)); this.aura.setMatrixAt(au, this.m); this.aura.setColorAt(au++, this.c); }
    };
    this.blasts = c.events.flatMap((e) => (e.t === 'expl' ? [{ x: e.x, z: e.z, r: e.r }] : []));
    for (const e of c.events) {
      if ((e.t === 'muzzle' || e.t === 'tracer') && this.heads.length) { const x = e.t === 'muzzle' ? e.x : e.x0, z = e.t === 'muzzle' ? e.z : e.z0; for (const h of this.heads) if (Math.abs(h[0] - x) < 2.2 && Math.abs(h[2] - z) < 2.2) this.shotAt.set(h[3], now); }
      else if (e.t === 'death' && INF.has(e.k)) {
        const fk = this.faction(e.owner), role = e.k === 'rpg' ? 'rpg' : e.k === 'sniper' ? 'sniper' : 'soldier';
        const mesh = e.k === 'worker' || e.k === 'medic' ? e.k : `${role}_${fk}`, st = this.us.get(e.id), shown = st?.m && this.frame - st.seen < 3 ? st.m.slice(0, Math.max(1, st.n)) : [];
        for (const q of shown.length ? shown : [[0, 0, e.x, e.z, 0, 0, st?.hh === undefined ? Math.random() * 6.28 : -st.hh]]) this.fall(q[2], q[3], q[6], e.owner, mesh, now);
      }
    }
    const sites = c.buildings.filter((b) => b.construct < 1 && now - (this.workAt.get(b.id) ?? -1e9) < 1500);
    let sprung: US | null = null;
    const slope = (x: number, z: number, h: number) => {
      const cs = Math.cos(h), sn = Math.sin(h), d = 1.6;
      const pitch = Math.atan2(t.heightAt(x + cs * d, z + sn * d) - t.heightAt(x - cs * d, z - sn * d), 2 * d);
      const roll = Math.atan2(t.heightAt(x + sn * 1.2, z - cs * 1.2) - t.heightAt(x - sn * 1.2, z + cs * 1.2), 2.4);
      return [pitch + (sprung?.pa ?? 0), roll + (sprung?.ra ?? 0)] as const;
    };
    const gunners = new Map<number, ViewUnit>();
    for (const g of c.units) if (g.garrison && c.unitById.get(g.garrison)?.kind === 'jeep') gunners.set(g.garrison, g);
    for (const u of c.units) {
      if (u.garrison) continue;
      const yaw = -u.heading, st = sprung = this.ust(u, dt), fac = this.fac(u.owner), fk = this.faction(u.owner), rec = Math.min(1, st.rec * 1.5), uc = hc(u.owner, st.hit, (u.frenzy ? 2 : 0) + (u.horde ? 4 : 0));
      if (!INF.has(u.kind) && !AIR.has(u.kind) && st.mv > 0.4 && st.d - st.td > 1.4) { st.td = st.d; this.marks.drop(u.x, u.y, u.z, yaw, u.kind === 'builder' ? 0.9 : 1.15, now); }
      if (!INF.has(u.kind) && !AIR.has(u.kind)) {
        const [pi, ro] = slope(u.x, u.z, u.heading);
        this.put(this.I.blob, cnt.blob++, u.x, u.y + 0.06, u.z, yaw, pi - st.pa, ro - st.ra, tc(u.owner), u.kind === 'builder' ? 2.6 : 2.9);
        if (u.flags & UF.armor && cnt.boltArmor < this.I.boltArmor.instanceMatrix.count) this.put(this.I.boltArmor, cnt.boltArmor++, u.x, u.y, u.z, yaw, pi, ro, uc);
        if (u.flags & UF.rockets && cnt.boltRockets < this.I.boltRockets.instanceMatrix.count) this.put(this.I.boltRockets, cnt.boltRockets++, u.x, u.y, u.z, yaw, pi, ro, uc);
        if (u.flags & UF.turbo && cnt.boltTurbo < this.I.boltTurbo.instanceMatrix.count) this.put(this.I.boltTurbo, cnt.boltTurbo++, u.x, u.y, u.z, yaw, pi, ro, uc);
      } else if (u.dug && cnt.sandbag < this.I.sandbag.instanceMatrix.count) {
        this.put(this.I.sandbag, cnt.sandbag++, u.x, t.heightAt(u.x, u.z), u.z, -u.turret, 0, 0, uc);
      }
      switch (u.kind) {
        case 'phantom': {
          const m = u.stealth ? this.I.phantomG : this.I.phantom, i = cnt[m.name]++, sy = st.mv > 0.3 ? yaw : -u.turret, gy = t.heightAt(u.x, u.z);
          this.put(m, i, u.x, gy, u.z, sy, 0, 0, uc, 1.16 * UNIT_SCALE * this.vs(u.owner, 'squad')); this.anim(m, i, st.d * 2.2, st.mv, fac, rec);
          if (!u.stealth) this.put(this.I.blob, cnt.blob++, u.x, gy + 0.04, u.z, sy, 0, 0, tc(u.owner), 0.85);
          break;
        }
        case 'squad': case 'rpg': case 'sniper': {
          const rpg = u.kind === 'rpg', snp = u.kind === 'sniper', n = snp ? 1 : Math.max(1, Math.ceil((u.hp / u.maxHp) * (rpg ? 3 : 4))), cs = Math.cos(u.heading), sn = Math.sin(u.heading), sy = st.mv > 0.3 ? yaw : -u.turret;
          const mk = `${snp ? 'sniper' : rpg ? 'rpg' : 'soldier'}_${fk}`, sm = this.I[mk], cap = sm.instanceMatrix.count;
          const off = (s: number) => { const h1 = hash(u.id * 7.1 + s * 3.3), h2 = hash(u.id * 3.7 + s * 9.1), ox = (s & 1 ? 0.9 : -0.2) + (h1 - 0.5) * 0.55 + Math.sin(now / 1400 + h2 * 6.3) * 0.1 * (1 - st.mv) + st.mv * ((h2 - 0.5) * 0.7 + 0.3 * Math.sin(now / 1700 + h1 * 9)), oz = (s < 2 ? -0.7 : 0.7) + (h2 - 0.5) * 0.5 + st.mv * 0.15 * Math.sin(st.d * 0.3 + h1 * 6.3); return [cs * ox - sn * oz, sn * ox + cs * oz]; };
          const mem = (st.m ??= []);
          for (let s = 0; s < 4; s++) {
            const [tx, tz] = off(s), h = hash(u.id * 2.9 + s * 5.1), q = (mem[s] ??= [tx, tz, u.x + tx, u.z + tz, st.d * 2.4 + s * 1.9 + h * 2, 0, sy]), k = Math.min(1, dt * (2 + 2.5 * h));
            q[0] += (tx - q[0]) * k; q[1] += (tz - q[1]) * k;
            const nx = u.x + q[0], nz = u.z + q[1], dx = nx - q[2], dz = nz - q[3], dd = Math.hypot(dx, dz); q[2] = nx; q[3] = nz;
            if (dd < 5) q[4] += dd * 2.4 * (0.92 + 0.16 * h);
            q[5] += (Math.min(1, dt > 0 ? dd / dt / 3 : 0) - q[5]) * Math.min(1, dt * 6);
            const ty = sy + (h - 0.5) * (q[5] > 0.3 ? 0.1 : 0.8); q[6] += Math.atan2(Math.sin(ty - q[6]), Math.cos(ty - q[6])) * Math.min(1, dt * 4);
          }
          const sp = (s: number): [number, number] => [mem[s][2], mem[s][3]];
          for (let s = n; s < st.n; s++) { this.fall(...sp(s), sy, u.owner, mk, now); }
          st.n = n; { const pts: [number, number][] = []; for (let s = 0; s < n; s++) { const [px, pz] = sp(s); pts.push([px, pz]); } this.footsteps(u, st, pts, now); }
          const eg0 = u.target && st.mv < 0.25 && !u.garrison ? 1 : 0; st.eg += (eg0 - st.eg) * Math.min(1, dt * (eg0 > st.eg ? 4 : 1.2));
          for (let s = 0; s < n && cnt[mk] < cap; s++) {
            const [x, z] = sp(s), q = mem[s], i = cnt[mk]++, hs = hash(u.id * 5.3 + s * 1.7);
            this.put(sm, i, x, t.heightAt(x, z), z, q[6], 0, 0, uc, UNIT_SCALE * this.vs(u.owner, 'squad'));
            this.anim(sm, i, q[4], q[5], fac + s * 0.01, Math.max(st.eg, s === 0 || s === 3 ? rec : rec * 0.5));
            const pose = Math.max(u.flags & UF.pinned ? 1 : 0, st.eg * (snp ? 2 : rpg ? 1 : hs < 0.4 ? 2 : hs < 0.8 ? 1 : 0));
            const poseAttribute = this.poseAttr.get(sm)!, poses = poseAttribute.array as Float32Array;
            if (poses[i] !== pose) { poses[i] = pose; this.dirtyAttributes.add(poseAttribute); }
            this.put(this.I.blob, cnt.blob++, x, t.heightAt(x, z) + 0.04, z, sy, 0, 0, tc(u.owner), 0.67);
          }
          break;
        }
        case 'apc': {
          const hk = fk === 'aegis' ? 'apcHull' : `apcHull_${fk}`, tk = fk === 'aegis' ? 'apcTurret' : `apcTurret_${fk}`;
          const [pi, ro] = slope(u.x, u.z, u.heading), i = cnt[hk]++, k = this.vs(u.owner, 'tank'); cnt[tk]++;
          this.put(this.I[hk], i, u.x, u.y, u.z, yaw, pi, ro, uc, k); this.anim(this.I[hk], i, st.d, st.mv, fac, 0);
          this.put(this.I[tk], i, u.x, u.y + 1.68 * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, uc, k); this.anim(this.I[tk], i, 0, 0, fac, rec);
          break;
        }
        case 'medic': {
          const sy = st.mv > 0.3 ? yaw : -u.turret, gy = t.heightAt(u.x, u.z), i = cnt.medic++;
          st.dp += ((u.heal && st.mv < 0.3 ? 1 : 0) - st.dp) * Math.min(1, dt * 6);
          this.footsteps(u, st, [[u.x, u.z]], now);
          this.put(this.I.medic, i, u.x, gy, u.z, sy, 0, 0, uc, UNIT_SCALE * this.vs(u.owner, 'squad')); this.anim(this.I.medic, i, st.d * 2.4, st.mv, fac, 0); this.pose(this.I.medic, i, st.dp);
          this.put(this.I.blob, cnt.blob++, u.x, gy + 0.04, u.z, sy, 0, 0, tc(u.owner), 0.67);
          break;
        }
        case 'tank': default: {
          const hk = fk === 'aegis' ? 'tankHull' : `tankHull_${fk}`, tk = fk === 'aegis' ? 'tankTurret' : `tankTurret_${fk}`;
          const [pi, ro] = slope(u.x, u.z, u.heading), col = uc, i = cnt[hk]++, kick = 0.06 * st.rec * st.rec, dh = Math.cos(u.turret - u.heading);
          const k = this.vs(u.owner, 'tank');
          this.put(this.I[hk], i, u.x, u.y, u.z, yaw, pi + kick * dh, ro, col, k); this.anim(this.I[hk], i, st.d, st.mv, fac, 0);
          this.put(this.I[tk], i, u.x, u.y + this.turretY[tk] * k, u.z, -u.turret, pi * dh + kick, ro * 0.5, col, k); this.anim(this.I[tk], i, 0, 0, fac, rec); cnt[tk]++;
          break;
        }
        case 'ironside': {
          const [pi, ro] = slope(u.x, u.z, u.heading), i = cnt.ironsideHull++, k = this.vs(u.owner, 'ironside'), kick = 0.06 * st.rec * st.rec, dh = Math.cos(u.turret - u.heading); cnt.ironsideTurret++;
          this.put(this.I.ironsideHull, i, u.x, u.y, u.z, yaw, pi + kick * dh, ro, uc, k); this.anim(this.I.ironsideHull, i, st.d, st.mv, fac, 0);
          this.put(this.I.ironsideTurret, i, u.x, u.y + 1.56 * k, u.z, -u.turret, pi * dh + kick, ro * 0.5, uc, k); this.anim(this.I.ironsideTurret, i, 0, 0, fac, rec);
          break;
        }
        case 'hunter': {
          const [pi, ro] = slope(u.x, u.z, u.heading), i = cnt.hunterHull++, k = this.vs(u.owner, 'tank'); cnt.hunterTurret++;
          this.put(this.I.hunterHull, i, u.x, u.y, u.z, yaw, pi, ro, uc, k); this.anim(this.I.hunterHull, i, st.d, st.mv, fac, 0);
          this.put(this.I.hunterTurret, i, u.x, u.y + this.turretY.hunterTurret * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, uc, k); this.anim(this.I.hunterTurret, i, 0, 0, fac, rec);
          break;
        }
        case 'vbied': {
          const [pi, ro] = slope(u.x, u.z, u.heading), i = cnt.vbied++;
          this.put(this.I.vbied, i, u.x, u.y, u.z, yaw, pi, ro, uc); this.anim(this.I.vbied, i, st.d, st.mv, fac, 0);
          break;
        }
        case 'titan': case 'dragon': {
          const [pi, ro] = slope(u.x, u.z, u.heading), ti = u.kind === 'titan', H = this.I[ti ? 'titanHull' : 'dragonHull'], R = this.I[ti ? 'titanTurret' : 'dragonTurret'], i = cnt[H.name]++, k = this.vs(u.owner, u.kind); cnt[R.name]++;
          if (!ti) { st.rpm += ((u.target ? 1 : 0) - st.rpm) * Math.min(1, dt * 1.5); st.rp += dt * st.rpm * 18; }
          this.put(H, i, u.x, u.y, u.z, yaw, pi, ro, uc, k); this.anim(H, i, st.d, st.mv, fac, 0);
          this.put(R, i, u.x, u.y + 1.62 * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, uc, k); this.anim(R, i, ti ? 0 : st.rp, 0, fac, ti ? rec : rec * 0.4);
          aura(u.x, u.y, u.z, ti ? BAL.abilities?.aura?.radius ?? 16 : BAL.abilities?.warcry?.radius ?? 20, u.owner, u.id * 0.37);
          break;
        }
        case 'aa': {
          const hk = fk === 'dominion' ? 'aaHull' : `aaHull_${fk}`, tk = fk === 'dominion' ? 'aaTurret' : `aaTurret_${fk}`;
          const [pi, ro] = slope(u.x, u.z, u.heading), col = uc, i = cnt[hk]++;
          const k = this.vs(u.owner, 'tank'), tg = c.unitById.get(u.target);
          st.el += ((tg?.kind === 'heli' ? 0.8 : u.target ? 0.15 : 0.02) - st.el) * Math.min(1, dt * 2);
          this.put(this.I[hk], i, u.x, u.y, u.z, yaw, pi, ro, col, k); this.anim(this.I[hk], i, st.d, st.mv, fac, 0);
          this.put(this.I[tk], i, u.x, u.y + (this.turretY[tk] ?? 1.25) * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, col, k); this.anim(this.I[tk], i, 0, st.el, fac, rec); cnt[tk]++;
          break;
        }
        case 'howitzer': {
          const hk = fk === 'aegis' ? 'howHull' : `howHull_${fk}`, gk = fk === 'aegis' ? 'howGun' : `howGun_${fk}`;
          const [pi, ro] = slope(u.x, u.z, u.heading), col = uc, i = cnt[hk]++;
          const k = this.vs(u.owner, 'howitzer'), tu = c.unitById.get(u.target), tb = tu ? undefined : c.bById.get(u.target), tx = tu?.x ?? tb?.cx, tz = tu?.z ?? tb?.cz ?? 0;
          st.dp += ((u.deploy >= 2 ? 1 : u.deploy === 1 ? 0.55 : 0) - st.dp) * Math.min(1, dt * 1.6);
          st.el += ((tx !== undefined ? 0.3 + 0.55 * Math.min(1, Math.hypot(tx - u.x, tz - u.z) / 90) : 0.06 + 0.4 * st.dp) - st.el) * Math.min(1, dt * 1.2);
          this.put(this.I[hk], i, u.x, u.y, u.z, yaw, pi, ro, col, k); this.anim(this.I[hk], i, st.d, st.mv, fac, st.dp);
          const sc = this.hinge[fk];
          if (sc) {
            // erector (Scud) or rocket pod (MLRS) raised around its hinge on the bed
            const gx = sc.gunX * k, ch = Math.cos(u.heading), sh = Math.sin(u.heading), lift = fk === 'militia' ? Math.min(1.45, st.el * 1.75) : st.el;
            const at = [u.x + ch * gx, u.y + sc.gunY * k - gx * Math.sin(pi), u.z + sh * gx, -u.turret, pi * Math.cos(u.turret - u.heading) + lift + rec * 0.04, ro * 0.5] as const;
            this.put(this.I[gk], i, ...at, col, k);
            if (fk === 'militia' && !(u.flags & UF.reload)) { const mi = cnt.howMissile_militia++; this.put(this.I.howMissile_militia, mi, ...at, col, k); this.anim(this.I.howMissile_militia, mi, 0, 0, fac, 0); }
          } else this.put(this.I[gk], i, u.x, u.y + this.turretY[gk] * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, col, k);
          this.anim(this.I[gk], i, 0, sc ? 0 : st.el, fac, rec); cnt[gk]++;
          break;
        }
        case 'heli': {
          const bk = fk === 'aegis' ? 'heliBody' : `heliBody_${fk}`;
          const col = uc, bob = Math.sin(now / 400 + u.id) * 0.25, i = cnt[bk]++, pi = 0.06 - 0.2 * st.mv, ro = Math.sin(now / 700 + u.id) * 0.04;
          st.rpm += ((u.y - t.heightAt(u.x, u.z) > 2.5 || st.mv > 0.05 ? 1 : 0.25) - st.rpm) * Math.min(1, dt * 0.7); st.rp += dt * (2 + 24 * st.rpm * st.rpm);
          const tl = this.tail[bk], hub = 1.3;
          this.put(this.I[bk], i, u.x, u.y + bob + hub, u.z, yaw, pi, ro, col, this.vs(u.owner, 'heli')); this.anim(this.I[bk], i, 0, st.mv, fac, 0);
          const r = this.I.heliRotor, ch = Math.cos(u.heading), sh = Math.sin(u.heading);
          this.anim(r, cnt.heliRotor, st.rp, st.rpm, 0, 0); this.put(r, cnt.heliRotor++, u.x, u.y + bob + 1.3, u.z, yaw, pi, ro, col);
          this.anim(r, cnt.heliRotor, st.rp * 1.7, st.rpm, 0, 0); this.put(r, cnt.heliRotor++, u.x + ch * tl.tailX - sh * 0.24, u.y + bob + hub + tl.tailY + tl.tailX * Math.sin(pi), u.z + sh * tl.tailX + ch * 0.24, yaw, 0, Math.PI / 2, col, 0.23);
          break;
        }
        case 'worker': {
          const sy = st.mv > 0.3 ? yaw : -u.turret, gy = t.heightAt(u.x, u.z), i = cnt.worker++, near = (x: number, z: number, r: number) => Math.abs(x - u.x) < r && Math.abs(z - u.z) < r;
          const work = st.mv < 0.2 && (sites.some((b) => near(b.cx, b.cz, Math.max(b.w, b.d) * 2 + 6)) || c.points.some((p) => p.kind === 'supply' && near(p.x, p.z, 7))) ? 1 : 0;
          st.wk += (work - st.wk) * Math.min(1, dt * 3.5);
          this.footsteps(u, st, [[u.x, u.z]], now);
          this.put(this.I.worker, i, u.x, gy, u.z, sy, 0, 0, uc, UNIT_SCALE * this.vs(u.owner, 'squad')); this.anim(this.I.worker, i, st.d * 2.4, st.mv, fac, st.wk); this.pose(this.I.worker, i, st.wk);
          this.put(this.I.blob, cnt.blob++, u.x, gy + 0.04, u.z, sy, 0, 0, tc(u.owner), 0.67);
          break;
        }
        case 'chinook': {
          const alt = u.y - t.heightAt(u.x, u.z), fly = Math.min(1, Math.max(0, alt / 3)), k = this.vs(u.owner, 'chinook');
          st.dp += ((u.deploy >= 2 ? 1 : 0) - st.dp) * Math.min(1, dt * 1.5);
          st.rpm += ((u.deploy >= 2 && st.mv < 0.05 ? 0.3 : 1) - st.rpm) * Math.min(1, dt * 0.7); st.rp += dt * (2 + 20 * st.rpm * st.rpm);
          const bob = Math.sin(now / 450 + u.id) * 0.25 * fly, pi = (0.04 - 0.16 * st.mv) * fly, ro = Math.sin(now / 760 + u.id) * 0.03 * fly, by = u.y + bob + CHINOOK_GEAR * k, i = cnt.heliChinook++;
          this.put(this.I.heliChinook, i, u.x, by, u.z, yaw, pi, ro, uc, k); this.anim(this.I.heliChinook, i, 0, st.mv, fac, 0);
          const h = this.local(u.x, by, u.z, yaw, pi, ro, CHINOOK_HINGE[0] * k, CHINOOK_HINGE[1] * k, 0), ri = cnt.heliChinookRamp++;
          this.put(this.I.heliChinookRamp, ri, h.x, h.y, h.z, yaw, pi + CHINOOK_RAMP_OPEN * st.dp, ro, uc, k); this.anim(this.I.heliChinookRamp, ri, 0, 0, fac, 0);
          CHINOOK_ROTORS.forEach(([lx, ly], n) => {
            const r = this.local(u.x, by, u.z, yaw, pi, ro, lx * k, ly * k, 0), j = cnt.heliRotor++;
            this.anim(this.I.heliRotor, j, n ? -st.rp : st.rp + 0.4, st.rpm, 0, 0); this.put(this.I.heliRotor, j, r.x, r.y, r.z, yaw, pi + (n ? 0 : 0.05), ro, uc, 1.4 * k);
          });
          break;
        }
        case 'bomber': {
          const bk = fk === 'aegis' ? 'bomber_aegis' : 'bomber', i = cnt[bk]++;
          this.put(this.I[bk], i, u.x, u.y + BOMBER_LIFT, u.z, yaw, 0, 0, uc, BOMBER_SCALE); this.anim(this.I[bk], i, 0, 1, fac, 0);
          break;
        }
        case 'builder': case 'truck': case 'jeep': {
          const mk = u.kind === 'jeep' && fk !== 'aegis' ? `jeep_${fk}` : u.kind;
          const [pi, ro] = slope(u.x, u.z, u.heading), i = cnt[mk]++, work = u.kind === 'builder' && st.mv < 0.2 && sites.some((b) => Math.abs(b.cx - u.x) < b.w * 2 + 6 && Math.abs(b.cz - u.z) < b.d * 2 + 6) ? 1 : 0;
          st.wk += (work - st.wk) * Math.min(1, dt * 3.5);
          const wob = u.kind === 'builder' ? Math.sin(now / 85 + u.id) * 0.011 * st.wk + Math.sin(now / 130 + u.id * 2) * 0.012 * st.mv : 0, rum = u.kind === 'builder' ? Math.sin(now / 38 + u.id) * (0.006 + 0.01 * st.wk) : 0;
          this.put(this.I[mk], i, u.x, u.y + Math.abs(rum), u.z, yaw, pi + wob, ro + wob * 0.6, uc); this.anim(this.I[mk], i, st.d, st.mv, fac, st.wk);
          if (u.kind === 'jeep' && u.flags & UF.manned) {
            const g = gunners.get(u.id), gm = g?.kind === 'worker' ? 'worker' : `${g?.kind === 'rpg' ? 'rpg' : g?.kind === 'sniper' ? 'sniper' : 'soldier'}_${fk}`, m = this.I[gm];
            const jg = this.jeepGun[fk], [lx, ly, lz] = [jg.gunX, jg.gunY, 0], at = this.local(u.x, u.y, u.z, yaw, pi, ro, lx, ly, lz);
            const tg = g?.target ? c.unitById.get(g.target) ?? c.bById.get(g.target) : undefined, tx = tg ? ('cx' in tg ? tg.cx : tg.x) : 0, tz = tg ? ('cz' in tg ? tg.cz : tg.z) : 0;
            const gy = tg ? -Math.atan2(tz - u.z, tx - u.x) : -u.turret, j = cnt[gm];
            if (j < m.instanceMatrix.count) { cnt[gm]++; this.put(m, j, at.x, at.y, at.z, gy, pi, ro, uc, UNIT_SCALE * this.vs(u.owner, 'squad')); this.anim(m, j, 0, 0, fac, g?.flash ? 1 : 0); this.pose(m, j, 0); }
          }
          break;
        }
      }
    }
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i], k = (now - f.t) / 1000; if (k > CORPSE_SECS) { this.falls.splice(i, 1); continue; }
      const sm = this.I[f.mesh]; if (!sm || cnt[f.mesh] >= sm.instanceMatrix.count) continue; const j = cnt[f.mesh]++, air = Math.min(1, k / FLING_SECS), x = f.x + f.dx * air, z = f.z + f.dz * air;
      const y = t.heightAt(x, z) + f.up * 4 * air * (1 - air) - Math.max(0, k - CORPSE_SECS + 1) * 0.5;
      this.put(sm, j, x, y, z, f.yaw, 0, 0, f.col, f.s); this.anim(sm, j, k, -1, f.fac, 0);
      this.pose(sm, j, 0);
    }
    const dark: [number, number, number, number] = [0, 0, 0, 0.16];
    let heat = 0, fac = 0, size = 1;
    const W = (m: THREE.InstancedMesh, x: number, y: number, z: number, yw: number, p: number, r: number) => { const i = cnt[m.name]++; this.put(m, i, x, y, z, yw, p, r, dark, size); this.anim(m, i, 0, heat, fac, 0); };
    const tossed = (m: THREE.InstancedMesh, w: ViewWreck, seat: number) => { const p = turretAt(w, seat * size, t); W(m, p.x, p.y, p.z, p.yaw, p.pitch, p.roll); };
    for (const w of c.wrecks) {
      const yaw = -w.heading + (w.id % 7) * 0.05, fk = this.faction(w.owner); heat = Math.max(0, 1 - w.t / 35); fac = this.fac(w.owner); size = this.vs(w.owner, w.kind === 'aa' || w.kind === 'apc' || w.kind === 'hunter' ? 'tank' : w.kind);
      if (w.kind === 'tank') {
        const hk = fk === 'aegis' ? 'wTankHull' : `wTankHull_${fk}`, tk = fk === 'aegis' ? 'wTankTurret' : `wTankTurret_${fk}`;
        W(this.I[hk], w.x, w.y, w.z, yaw, 0.04, 0.05); tossed(this.I[tk], w, 1.35);
      } else if (w.kind === 'howitzer') W(this.I[fk === 'aegis' ? 'wHowHull' : `wHowHull_${fk}`], w.x, w.y, w.z, yaw, 0.03, 0.08);
      else if (w.kind === 'heli') W(this.I[fk === 'aegis' ? 'wHeli' : `wHeli_${fk}`], w.x, Math.max(w.y, t.heightAt(w.x, w.z)) + 0.7, w.z, yaw, 0.15, 0.7);
      else if (w.kind === 'titan' || w.kind === 'dragon') { W(this.I[w.kind + 'Hull'], w.x, w.y, w.z, yaw, 0.05, 0.06); tossed(this.I[w.kind + 'Turret'], w, 1.5); }
      else if (w.kind === 'chinook') W(this.I.wChinook, w.x, Math.max(w.y, t.heightAt(w.x, w.z)) + 1.1, w.z, yaw, 0.1, 0.45);
      else if (w.kind === 'builder') W(this.I.wBuilder, w.x, w.y, w.z, yaw, 0.03, 0.1);
      else if (w.kind === 'apc') W(this.I[fk === 'aegis' ? 'wApc' : `wApc_${fk}`], w.x, w.y, w.z, yaw, 0.03, 0.1);
      else if (w.kind === 'ironside') { W(this.I.wIronsideHull, w.x, w.y, w.z, yaw, 0.04, 0.05); tossed(this.I.wIronsideTurret, w, 1.45); }
      else if (w.kind === 'hunter') W(this.I.wHunterHull, w.x, w.y, w.z, yaw, 0.03, 0.1);
      else if (w.kind === 'truck' || w.kind === 'jeep' || w.kind === 'vbied') W(this.I.wTruck, w.x, w.y, w.z, yaw, -0.04, 0.12);
      else if (!INF.has(w.kind)) { W(this.I.wTankHull, w.x, w.y, w.z, yaw, 0.04, 0.05); W(this.I.wTankTurret, w.x - 0.3, w.y + 1.35, w.z, yaw + 0.8 + (w.id % 5) * 0.3, 0.1, 0.2); }
    }
    PROP_TIME.value = now / 1000;
    if (this.pts.update(now, c.points.filter((p) => c.explored(p.x, p.z)), (p) => (p.owner >= 0 ? this.team(p.ownerPlayer) : [0.55, 0.55, 0.55]), (p) => { const o = c.players.find((q) => q.team === p.capTeam); return o ? this.team(o.id) : [0.55, 0.55, 0.55]; }) || this.emDirty) { this.emDirty = false; this.puffs.set(this.pts.emitters().concat(this.bldEm)); }
    for (const k of HEADS) this.props[k].count = 0;
    for (const [x, y, z, id, k] of this.heads) {
      const b = c.bById.get(id), m = this.props[k]; if (!b) continue;
      const ls = now - (this.shotAt.get(id) ?? -1e9), rk = Math.exp(-ls / 110), want = -b.aim + (ls > 6000 ? Math.sin(now / 2600 + id) * 0.5 : 0);
      let hy = this.headYaw.get(id) ?? want; const dd = Math.atan2(Math.sin(want - hy), Math.cos(want - hy)); hy += Math.sign(dd) * Math.min(Math.abs(dd), dt * 3.5); this.headYaw.set(id, hy);
      this.put(m, m.count++, x - Math.cos(hy) * 0.45 * rk, y, z + Math.sin(hy) * 0.45 * rk, hy, 0.06 * rk, 0, this.team(b.owner).concat(1) as [number, number, number, number]);
    }
    for (const k of HEADS) this.commit(this.props[k], this.teamAttr.get(this.props[k]));
    const T = now / 1000, grey: [number, number, number, number] = [0.7, 0.7, 0.7, 1], white: [number, number, number, number] = [1, 1, 1, 1];
    for (const k of DYN) this.props[k].count = 0;
    for (const d of this.dyn) {
      const m = this.props[d.k];
      if (d.k === 'jib') this.put(m, m.count++, d.x, d.y, d.z, d.ph + Math.sin(T * 0.3 + d.ph * 5) * 1.2, 0, 0, white, d.s);
      else if (d.k === 'chute') {
        const k = (T / 15 + d.ph) % 1, land = 0.5, h = k < land ? 28 * (1 - k / land) : 0, sw = k < land ? Math.sin(T * 1.4 + d.ph * 9) * 0.12 : 0, cr = this.props.dcrate;
        if (k < 0.93) this.put(cr, cr.count++, d.x + h * 0.15, d.y + h, d.z, d.ph * 6, 0, sw, white);
        if (k < 0.7) this.put(m, m.count++, d.x + h * 0.15 + (k < land ? 0 : (k - land) * 12), d.y + h, d.z, d.ph * 6, 0, sw, white, k < land ? 1 : Math.max(0.01, 1 - (k - land) / 0.2));
      } else this.put(m, m.count++, d.x, d.y, d.z, d.ph + T * d.sp, 0, 0, d.k === 'radar' ? grey : white, d.s);
    }
    for (const k of DYN) this.commit(this.props[k], this.teamAttr.get(this.props[k]));
    const night = daylight(this.stage.cycle, c.time) < 0.5;
    const sp: number[][] = [], tx = this.stage.target.x, tz = this.stage.target.z;
    if (night) {
      for (const u of c.units) {
        if (u.garrison || INF.has(u.kind) || AIR.has(u.kind)) continue;
        const dx = Math.cos(u.heading), dz = Math.sin(u.heading);
        sp.push([u.x + dx * 1.2, t.heightAt(u.x, u.z) + 1.8, u.z + dz * 1.2, 22, dx, dz, 2.0]);
      }
      for (const [x, , z, id] of this.heads) {
        const b = c.bById.get(id); if (!b || b.state !== 0 || b.construct < 1) continue;
        const hy = this.headYaw.get(id) ?? -b.aim;
        sp.push([x, t.heightAt(x, z) + 3, z, 34, Math.cos(hy), -Math.sin(hy), 3.2]);
      }
      sp.sort((p, q) => Math.hypot(p[0] - tx, p[2] - tz) - Math.hypot(q[0] - tx, q[2] - tz));
    }
    const k = SHARED.uNight.value;
    for (let i = 0; i < SPOTS; i++) {
      const s = sp[i];
      if (!s) { SPOT.dir[i].w = 0; continue; }
      SPOT.pos[i].set(s[0], s[1], s[2], s[3]); SPOT.dir[i].set(s[4] * 0.97, -0.24, s[5] * 0.97, s[6] * k);
    }
    let fn = 0;
    for (const z of c.zones) {
      if (z.kind !== 'flare' || z.until <= c.time || fn >= 16) continue;
      this.m.compose(this.p.set(z.x, t.heightAt(z.x, z.z) + 0.5, z.z), this.q.identity(), this.sc.set(z.r, 1, z.r));
      this.flarePool.setMatrixAt(fn++, this.m);
    }
    this.flarePool.count = fn; if (fn) this.flarePool.instanceMatrix.needsUpdate = true;
    const gm = this.props.gear; gm.count = 0;
    for (const b of c.buildings) if (b.research && b.state === 0 && gm.count < 64) this.put(gm, gm.count++, b.cx, b.baseY + b.floors * floorH(b.type) + 3.4 + Math.sin(T * 2 + b.id) * 0.2, b.cz, this.stage.yaw, T * 2.2, 0, [...this.team(b.owner), 1] as [number, number, number, number], 1.4);
    this.commit(gm, this.teamAttr.get(gm));
    const sel = (globalThis as { __game?: { ctx?: { sel?: Set<number> } } }).__game?.ctx?.sel; let sn = 0;
    const ring = (u: ViewUnit, grow: number, color: number) => {
      if (u.garrison || sn >= 400) return;
      const len = AIR.has(u.kind) ? undefined : hullSize(this.faction(u.owner), u.kind)?.[0];
      const r = (INF.has(u.kind) ? 2.1 : len ? len / 2 + 0.4 : u.kind === 'heli' ? 3.1 : u.kind === 'chinook' ? 4.3 : 2.6) * grow, [pi, ro] = slope(u.x, u.z, u.heading);
      this.e.set(ro, -u.heading, pi, 'YZX'); this.m.compose(this.p.set(u.x, t.heightAt(u.x, u.z) + 0.1, u.z), this.q.setFromEuler(this.e), this.sc.set(r * 2, 1, r * 2));
      this.selRing.setMatrixAt(sn, this.m); this.selRing.setColorAt(sn++, this.c.setHex(color));
      this.dirtyMatrices.add(this.selRing); this.dirtyAttributes.add(this.selRing.instanceColor!);
    };
    sprung = null;
    for (const u of c.units) if (isHero(u.kind)) ring(u, 1.18, HERO_RING);
    if (sel) for (const id of sel) { const u = c.unitById.get(id); if (u) ring(u, 1 + 0.06 * Math.sin(now / 160), c.players[u.owner]?.color ?? 0xffffff); }
    this.selRing.count = sn; this.commit(this.selRing, this.selRing.instanceColor);
    const fm = this.props.flag;
    if (this.raise.length || fm.count !== this.flagN) {
      fm.count = this.flagN;
      for (let i = this.raise.length - 1; i >= 0; i--) {
        const r = this.raise[i], k = (now - (this.builtAt.get(r.id) ?? 0)) / 1800;
        if (k >= 1) { this.raise.splice(i, 1); const b = c.bById.get(r.id); if (b) b.dirty = true; continue; }
        if (fm.count < 700) this.put(fm, fm.count++, r.x, r.y - 4.4 * Math.pow(1 - k, 3), r.z, r.yaw, 0, 0, r.col);
      }
      fm.instanceMatrix.needsUpdate = true; this.teamAttr.get(fm)!.needsUpdate = true;
    }
    const gu = (this.ghost.bm.material as THREE.Material).userData.uGhost as { value: THREE.Vector4 };
    gu.value.set(this.ghostOk ? 0.25 : 1.0, this.ghostOk ? 1.0 : 0.22, this.ghostOk ? 0.35 : 0.18, 0.42 + 0.1 * Math.sin(now / 260));
    this.aura.count = au; if (au) { this.dirtyMatrices.add(this.aura); this.dirtyAttributes.add(this.aura.instanceColor!); } this.commit(this.aura, this.aura.instanceColor);
    const pr = c.projs, tn = c.paused ? 0 : ((performance.now() - c.projAt) / 1000) * c.speed, mk = FACTION_SCALE.militia.howitzer;
    for (let i = 0; i < pr.length && cnt.scudFlight < this.I.scudFlight.instanceMatrix.count; i += P_STRIDE) {
      if (pr[i + 7] !== 1) continue;
      const vx = pr[i + 3], vy = pr[i + 4] - GRAV * tn, vz = pr[i + 5];
      this.put(this.I.scudFlight, cnt.scudFlight++, pr[i] + vx * tn, pr[i + 1] + (pr[i + 4] - 0.5 * GRAV * tn) * tn, pr[i + 2] + vz * tn, -Math.atan2(vz, vx), Math.atan2(vy, Math.hypot(vx, vz)), 0, [1, 1, 1, 1], mk);
    }
    let total = 0;
    for (const k in this.I) { const m = this.I[k]; m.count = Math.min(cnt[k], m.instanceMatrix.count); total += m.count; if (this.X[k]) this.X[k].count = m.count; this.commit(m, this.teamAttr.get(m), this.animAttr.get(m), this.poseAttr.get(m)); }
    this.stats.units = total;
  }

  private style(b: ViewBuilding) {
    let st = this.styleCache.get(b.id);
    if (!st) {
      const d = this.styleOf(b), r = hash(b.id * 3.3), pc = this.client.players[b.owner]?.color;
      const wall = new THREE.Color(d.walls[Math.floor(r * d.walls.length)]), roof = new THREE.Color(d.roofs[Math.floor(hash(b.id * 5.1) * d.roofs.length)]);
      const ft = b.owner >= 0 ? FACTION_TINT[this.client.setup[b.owner]?.faction ?? ''] : undefined;
      if (ft && !SHAPE[b.type]) { wall.lerp(new THREE.Color(ft[0]), ft[2]); roof.lerp(new THREE.Color(ft[1]), 0.2); }
      if (pc !== undefined) wall.lerp(new THREE.Color(pc), 0.1);
      st = { wall, roof, seed: hash(b.id * 1.7) }; this.styleCache.set(b.id, st);
    }
    return st;
  }

  private styleOf(b: ViewBuilding): Style {
    const base0 = STYLE[b.type] ?? STYLE.house, base = VILLAGE.has(b.type) && BIO_STYLE[this.client.biome] ? { ...base0, ...BIO_STYLE[this.client.biome] } as Style : base0;
    const f = b.owner >= 0 ? FACTION_STYLE[this.client.setup[b.owner]?.faction ?? '']?.[b.type] : undefined;
    return f ? { ...base, ...f } : base;
  }

  private shapeOf(b: ViewBuilding): Shape {
    return (b.owner >= 0 ? FACTION_SHAPE[this.client.setup[b.owner]?.faction ?? '']?.[b.type] : undefined) ?? SHAPE[b.type] ?? 'box';
  }

  private makeGhostSink(scene: THREE.Scene): Sink {
    const uGhost = { value: new THREE.Vector4(0.3, 1, 0.4, 0.5) };
    const g = (m: THREE.Material) => { const r = ghostify(m, uGhost); r.userData.uGhost = uGhost; return r; };
    const att = (cap: number, n: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    const bg = new THREE.BoxGeometry(1, 1, 1), bA = [att(256, 4), att(256, 4), att(256, 4), att(256, 3)];
    ['aTeam', 'aInfo', 'aBlk', 'aPc'].forEach((n, i) => bg.setAttribute(n, bA[i]));
    const fin = (m: THREE.InstancedMesh) => { m.count = 0; m.frustumCulled = false; m.renderOrder = 8; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    const bm = fin(new THREE.InstancedMesh(bg, g(buildingMaterial(this.noise)), 256)), pan = new PanelTiles(scene, g(buildingMaterial(this.noise, true)), 8, BM.facadePanel(), BM.facadePanel(true));
    const rmat = g(roofMaterial(this.noise)), roofs: Sink['roofs'] = {};
    for (const [name, geo] of [['gable', BM.roofGable()], ['flat', BM.roofFlat()], ['arch', BM.roofArch()], ['tiered', BM.roofTiered()], ['sawtooth', BM.roofSawtooth()]] as const) {
      const gg = geo.clone(), ra = att(1, 4), ta = att(1, 4); gg.setAttribute('aTeam', ta); gg.setAttribute('aRoof', ra);
      if (!gg.getAttribute('aIn')) gg.setAttribute('aIn', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count), 1));
      roofs[name] = { mesh: fin(new THREE.InstancedMesh(gg, rmat, 1)), team: ta, roof: ra, n: 0 };
    }
    return { bm, bA, pan, roofs, n: 0 };
  }

  setGhost(g: Ghost | null) {
    const yaw = g?.yaw ?? 0;
    const key = g ? `${g.type}|${Math.round((g.cx ?? g.gx + g.w) * 10)}|${Math.round((g.cz ?? g.gz + g.d) * 10)}|${g.w}|${g.d}|${Math.round(yaw * 100)}` : '';
    if (g) this.ghostOk = g.ok;
    if (key === this.ghostKey) return;
    this.ghostKey = key; const S = this.ghost; S.n = 0; S.pan.reset(); for (const r of Object.values(S.roofs)) r.n = 0;
    if (g) {
      const W = g.w, D = g.d, F = BAL.buildings[g.type as keyof typeof BAL.buildings]?.floors ?? 2, t = this.client.terrain;
      const cx = g.cx ?? g.gx + W, cz = g.cz ?? g.gz + D, cs = Math.cos(yaw), sn = Math.sin(yaw);
      let sum = 0, k = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const lx = i * W, lz = j * D;
        sum += t.heightAt(cx + lx * cs - lz * sn, cz + lx * sn + lz * cs); k++;
      }
      const b = { id: 0, type: g.type, owner: -1, team: -1, gx: cx - W, gz: cz - D, cx, cz, w: W, d: D, floors: F, baseY: sum / k, capacity: 0, yaw,
        alive: new Uint8Array(W * D * F).fill(1), dmg: new Uint8Array(W * D * F), construct: 1, frac: 1, garrison: 0, state: 0, gTeam: -1, lastHit: 0, dirty: false, queue: [], aim: 0, rally: null, income: 0, repeat: false, charged: false, painted: false, spent: false, scrap: false } as ViewBuilding;
      this.emitBuilding(b, S, null);
    }
    this.flush(S);
  }

  private flush(S: Sink) {
    S.bm.count = S.n; S.bm.instanceMatrix.needsUpdate = true; for (const a of S.bA) a.needsUpdate = true;
    S.pan.finish();
    for (const r of Object.values(S.roofs)) { r.mesh.count = r.n; r.mesh.instanceMatrix.needsUpdate = true; r.team.needsUpdate = r.roof.needsUpdate = true; }
    this.stage.invalidateShadows();
  }

  private rebuildBuildings() {
    const S = this.main; S.n = 0; S.pan.reset(); for (const r of Object.values(S.roofs)) r.n = 0;
    const pn: Record<string, number> = {}; for (const k in this.props) pn[k] = 0;
    let ac = 0; this.dyn = []; this.raise = []; this.heads = []; this.bldEm = []; this.glbB.begin();
    for (const b of this.client.buildings) {
      b.dirty = false; this.rubble(b, pn); if (b.state === 2 && b.frac <= 0) continue;
      const bq = b.yaw ? this.q.setFromAxisAngle(this.up, -b.yaw) : this.q.identity();
      if (ac < 400) { this.m.compose(this.p.set(b.cx, b.baseY + 0.12, b.cz), bq, this.sc.set(4.3 * (b.w + 0.3), 1, 4.3 * (b.d + 0.3))); this.ao.setMatrixAt(ac++, this.m); }
      this.emitBuilding(b, S, pn);
    }
    this.flush(S); this.glbB.end();
    this.ao.count = ac; this.ao.instanceMatrix.needsUpdate = true;
    if (this.city && this.stage.quality !== 'low') this.dress(pn);
    for (const k in this.props) { if (DYN.includes(k) || HEADS.includes(k)) continue; const m = this.props[k]; m.count = k === 'lamp' ? this.lampN : pn[k]; m.instanceMatrix.needsUpdate = true; this.teamAttr.get(m)!.needsUpdate = true; }
    this.flagN = pn.flag;
    this.stats.blocks = S.n; this.emDirty = true;
  }

  private rubble(b: ViewBuilding, pn: Record<string, number>) {
    if (b.construct < 1) return;
    const F = b.floors, w = this.style(b).wall, col: [number, number, number, number] = [w.r, w.g, w.b, 0.62], s = Math.min(1.5, 0.75 + 0.12 * F), cs = Math.cos(b.yaw ?? 0), sn = Math.sin(b.yaw ?? 0);
    for (let j = 0; j < b.d; j++) for (let i = 0; i < b.w; i++) {
      if (b.alive[(j * b.w + i) * F]) continue;
      const h = hash(b.id * 13.1 + i * 7.3 + j * 3.7), key = h < 0.5 ? 'rubbleA' : 'rubbleB', m = this.props[key];
      if (pn[key] >= m.instanceMatrix.count) continue;
      const lx = (i + 0.5) * 2 - b.w, lz = (j + 0.5) * 2 - b.d, x = b.cx + lx * cs - lz * sn, z = b.cz + lx * sn + lz * cs;
      this.put(m, pn[key]++, x, this.client.terrain.heightAt(x, z) - 0.1, z, h * 40, 0, 0, col, s * (0.85 + 0.3 * hash(h * 91)));
    }
  }

  private dress(pn: Record<string, number>) {
    const D = this.city!.dress, t = this.client.terrain, ruins = this.client.buildings.filter((b) => b.state === 2 && b.frac <= 0);
    for (let i = 0; i < D.length; i += 4) {
      const x = D[i], z = D[i + 1], k = DRESS[D[i + 3]];
      if (ruins.some((b) => Math.abs(x - b.cx) < b.w + 2.5 && Math.abs(z - b.cz) < b.d + 2.5) || pn[k] >= 300) continue;
      this.put(this.props[k], pn[k]++, x, t.heightAt(x, z), z, D[i + 2], 0, 0, [1, 1, 1, 1]);
    }
  }

  private pickLod() {
    const far = this.stage.zoom > LOD_ZOOM;
    if (far === this.farLod) return;
    this.farLod = far;
    for (const l of this.lods) for (const m of l.meshes) m.geometry = far ? l.low : l.full;
    this.glbB.setLod(far);
    this.stage.invalidateShadows();
  }

  private emitBuilding(b: ViewBuilding, S: Sink, pn: Record<string, number> | null) {
    const FH = floorH(b.type), bm = S.bm, cap = bm.instanceMatrix.count, [ta, ia, ba, pa] = S.bA.map((a) => a.array as Float32Array);
    const fi = BTYPES.indexOf((this.styleOf(b).facade ?? b.type) as never), st = this.style(b), ti = fi < 0 || fi > 15 ? 8 : fi, site = b.construct < 1, pcol = b.owner >= 0 ? this.team(b.owner) : null;
    const W = b.w, D = b.d, F = b.floors, q = site ? Math.max(0, Math.min(1, (b.construct - 0.05) / 0.95)) : 1, hp = b.hp ?? 1, hpd = site ? Math.max(0, 1 - hp / Math.max(0.02, b.construct + 0.001)) : Math.max(0, 1 - hp) * 0.45;
    const al = (i: number, j: number, k: number) => i >= 0 && j >= 0 && k >= 0 && i < W && j < D && k < F && b.alive[(j * W + i) * F + k] === 1;
    const byaw = b.yaw ?? 0, cs = Math.cos(byaw), sn = Math.sin(byaw);
    const rotW = (x0: number, z0: number): [number, number] => byaw ? [b.cx + (x0 - b.cx) * cs - (z0 - b.cz) * sn, b.cz + (x0 - b.cx) * sn + (z0 - b.cz) * cs] : [x0, z0];
    if (!site && S === this.main) {
      const fac = b.owner >= 0 ? (this.client.setup[b.owner]?.faction as FactionKey | undefined) ?? null : null, model = buildingModels().pick(b.type, fac, this.client.biome, b.id);
      if (model && this.glbB.add(model, { cx: b.cx, cz: b.cz, baseY: b.baseY, yaw: byaw, w: W, d: D, floors: F, alive: b.alive, dmg: b.dmg, hpd, team: pcol ?? [st.roof.r, st.roof.g, st.roof.b] })) return;
    }
    const shape = site ? 'box' : this.shapeOf(b), hk = SHAPE_H[shape] ?? 1, PIT = 0.75;
    let top = 0, n = S.n;
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) for (let k = 0; k < F; k++) {
      if (!al(i, j, k)) continue; if (k === F - 1) top++;
      const fp = site ? Math.max(0, Math.min(1, q * F - k)) : 1;
      if (fp < 0.03 || n >= cap || (!site && al(i - 1, j, k) && al(i + 1, j, k) && al(i, j - 1, k) && al(i, j + 1, k) && al(i, j, k - 1) && al(i, j, k + 1))) continue;
      const idx = (j * W + i) * F + k, h = FH * fp * hk, lx = (i + 0.5) * 2 - W, lz = (j + 0.5) * 2 - D;
      if (byaw) this.q.setFromAxisAngle(this.up, -byaw); else this.q.identity();
      const emit = (ox: number, oz: number, sx: number, sz: number) => {
        if (n >= cap) return;
        const [bx, bz] = rotW(b.cx + ox, b.cz + oz);
        this.m.compose(this.p.set(bx, b.baseY + k * FH * hk + h / 2, bz), this.q, this.sc.set(sx, h, sz)); bm.setMatrixAt(n, this.m);
        ta[n * 4] = st.wall.r; ta[n * 4 + 1] = st.wall.g; ta[n * 4 + 2] = st.wall.b; ta[n * 4 + 3] = st.seed;
        ia[n * 4] = ti + (site ? 16 : 0); ia[n * 4 + 1] = Math.max(b.dmg[idx] / 255, hpd); ia[n * 4 + 2] = k; ia[n * 4 + 3] = site ? fp : F;
        ba[n * 4] = i; ba[n * 4 + 1] = j; ba[n * 4 + 2] = W; ba[n * 4 + 3] = D;
        pa[n * 3] = pcol ? pcol[0] : 0; pa[n * 3 + 1] = pcol ? pcol[1] : 0; pa[n * 3 + 2] = pcol ? pcol[2] : 0;
        if (!site && ti < 12) for (let f = 0; f < 4; f++) if (f === 0 ? j === D - 1 : f === 1 ? j === 0 : f === 2 ? i === W - 1 : i === 0) S.pan.put(bx, bz, this.m, f, [ta, ia, ba, pa], n);
        n++;
      };
      if (shape === 'pit') {
        if (i === 0) emit(lx - 1 + PIT / 2, lz, PIT, 2); if (i === W - 1) emit(lx + 1 - PIT / 2, lz, PIT, 2);
        if (j === 0) emit(lx, lz - 1 + PIT / 2, 2, PIT); if (j === D - 1) emit(lx, lz + 1 - PIT / 2, 2, PIT);
      } else if (shape === 'tower' && k > 0) emit(lx * 0.78, lz * 0.78, 1.56, 1.56);
      else emit(lx, lz, 2, 2);
    }
    S.n = n;
    if (site && pn) {
      this.bldEm.push(b.cx, b.baseY + q * F * FH * 0.5, b.cz, 2, 5);
      const sf = Math.min(F, Math.ceil(q * F)), sc = this.props.scaf, col: [number, number, number, number] = [...(pcol ?? [0.7, 0.7, 0.7]), 1] as [number, number, number, number];
      for (let k = 0; k < sf; k++) for (let f = 0; f < 4; f++) for (let a = 0; a < (f < 2 ? W : D) && pn.scaf < 3000; a++) {
        const [x0, z0, yw] = f === 0 ? [b.gx + (a + 0.5) * 2, b.gz + D * 2 + 0.45, 0] : f === 1 ? [b.gx + (a + 0.5) * 2, b.gz - 0.45, Math.PI] : f === 2 ? [b.gx + W * 2 + 0.45, b.gz + (a + 0.5) * 2, Math.PI / 2] : [b.gx - 0.45, b.gz + (a + 0.5) * 2, -Math.PI / 2];
        const [x, z] = rotW(x0, z0);
        this.put(sc, pn.scaf++, x, b.baseY + k * FH, z, yw - byaw, 0, 0, col);
      }
      if (W * D >= 4 && pn.craneMast < 700) {
        const s = (F * FH + 6) / 10, [x, z] = rotW(b.gx - 1.4, b.gz - 1.4);
        this.put(this.props.craneMast, pn.craneMast++, x, b.baseY, z, -byaw, 0, 0, col, s);
        this.dyn.push({ k: 'jib', x, y: b.baseY + 10 * s, z, ph: -Math.PI / 4 + (hash(b.id) - 0.5), sp: 0, s, id: b.id });
      }
    }
    if (site || top < W * D * 0.5) return;
    const d = this.styleOf(b);
    const roofMeshKey = d.roof === 'gable' || d.roof === 'metal' ? 'gable' : d.roof === 'arch' || d.roof === 'tiered' || d.roof === 'sawtooth' ? d.roof : 'flat';
    const rt = S.roofs[roofMeshKey];
    const ry = b.baseY + F * FH * hk, wx = W * 2, wz = D * 2, along = wx >= wz, dmg = Math.min(0.99, (1 - b.frac) * 0.9);
    const kindStyle = d.roof === 'gable' || d.roof === 'tiered' ? 0 : d.roof === 'metal' || d.roof === 'arch' || d.roof === 'sawtooth' ? 1 : d.roof === 'flat' ? 2 : 3;
    const pitched = roofMeshKey !== 'flat', intact = top === W * D;
    if (intact && shape !== 'pit' && rt.n < rt.mesh.instanceMatrix.count) {
      if (pitched) {
        const span = along ? wz : wx, sy = (roofMeshKey === 'arch' ? 0.34 * span : roofMeshKey === 'sawtooth' ? 1.8 : 0.4 * span + 0.3) * (0.8 + 0.4 * hash(b.id * 4.4));
        this.m.compose(this.p.set(b.cx, ry, b.cz), this.q.setFromAxisAngle(this.up, (along ? 0 : Math.PI / 2) - byaw), this.sc.set(along ? wx : wz, sy, span + (roofMeshKey === 'gable' ? 1.0 : 0.4)));
      } else this.m.compose(this.p.set(b.cx, ry, b.cz), byaw ? this.q.setFromAxisAngle(this.up, -byaw) : this.q.identity(), shape === 'slab' ? this.sc.set(wx + 1.0, 0.8, wz + 1.0) : shape === 'tower' ? this.sc.set(wx * 0.78 + 0.3, 1, wz * 0.78 + 0.3) : this.sc.set(wx + 0.3, 1, wz + 0.3));
      rt.mesh.setMatrixAt(rt.n, this.m);
      const ra = rt.roof.array as Float32Array, tt = rt.team.array as Float32Array, o = rt.n * 4;
      ra[o] = st.roof.r; ra[o + 1] = st.roof.g; ra[o + 2] = st.roof.b; ra[o + 3] = kindStyle + dmg * 0.99;
      tt[o] = st.wall.r; tt[o + 1] = st.wall.g; tt[o + 2] = st.wall.b; tt[o + 3] = st.seed; rt.n++;
    }
    if (!pn) return;
    const top0 = shape === 'pit' ? b.baseY + Math.max(0.1, F * FH - 1.1) : !intact ? ry + 0.02 : pitched ? ry + (roofMeshKey === 'sawtooth' ? 1.4 : (0.4 * (along ? wz : wx) + 0.3) * 0.5) : ry + 0.26, col: [number, number, number, number] = [...(pcol ?? [0.7, 0.7, 0.7]), 1] as [number, number, number, number];
    const H = Math.PI / 2;
    const fp = b.owner >= 0 ? FACTION_PROPS[this.client.setup[b.owner]?.faction ?? '']?.[b.type] : undefined;
    const pool = fp ?? d.props, extra = hash(b.id * 9.1) < 0.7 && b.owner >= 0 && !pool.some((p) => HEADS.includes(p)) ? [EXTRAS[Math.floor(hash(b.id * 4.7) * EXTRAS.length)]] : [];
    const list = [...pool, ...extra];
    list.forEach((name, pi) => {
      const m = this.props[name]; if (!m || pn[name] >= 700) return;
      if (!intact && shape !== 'pit' && !HEADS.includes(name) && !GROUND.has(name) && !['sandbags', 'tunnelMouth', 'camo', 'mast', 'flag'].includes(name)) return;
      const r1 = hash(b.id * 7.7 + pi * 3.1), r2 = hash(b.id * 2.9 + pi * 9.7), slot = ((pi + 0.5) / list.length - 0.5) * 0.78, cross = ((pi % 2 ? 1 : -1) * 0.17 + (r2 - 0.5) * 0.08), ox = along ? slot * wx : cross * wx, oz = along ? cross * wz : slot * wz;
      let x = b.cx + ox, z = b.cz + oz, y = top0, yaw = r1 * 6.28;
      if (name === 'chimney') {
        x = b.cx + (along ? (pi ? -1 : 1) * wx * 0.28 : 0); z = b.cz + (along ? 0 : (pi ? -1 : 1) * wz * 0.28); y = ry + 0.5 * (0.4 * (along ? wz : wx) + 0.3) * 0.9 - 0.9; yaw = 0;
        const [ex, ez] = rotW(x, z);
        if (!pi && hash(b.id * 3.9) < 0.55 && this.bldEm.length < 1500) this.bldEm.push(ex, y + 2.0, ez, 1, 4);
      }
      else if (name === 'mast' || name === 'flag') { x = b.cx + wx * 0.3; z = b.cz - wz * 0.28; yaw = 0; }
      else if (HEADS.includes(name)) { this.heads.push([b.cx, y, b.cz, b.id, name]); return; }
      else if (name === 'sandbags') { const s = pi % 2 ? 1 : -1; x = along ? b.cx + s * wx * 0.2 : b.cx + wx / 2 + 1.3; z = along ? b.cz + wz / 2 + 1.3 : b.cz + s * wz * 0.2; y = b.baseY; yaw = along ? 0 : H; }
      else if (GROUND.has(name)) { const s2 = pi % 2 ? 1 : -1, k = 0.2 + 0.25 * hash(b.id + pi); x = along ? b.cx + s2 * wx * k : b.cx + wx / 2 + 1.9; z = along ? b.cz + wz / 2 + 1.9 : b.cz + s2 * wz * k; y = b.baseY; yaw = along ? 0 : H; }
      else if (name === 'tunnelMouth') { x = along ? b.cx : b.cx + wx / 2 + 1.6; z = along ? b.cz + wz / 2 + 1.6 : b.cz; y = b.baseY; yaw = along ? 0 : H; }
      else if (name === 'camo') { x = along ? b.cx - wx / 2 - 2.2 : b.cx; z = along ? b.cz : b.cz - wz / 2 - 2.2; y = b.baseY; yaw = along ? H : 0; }
      else if (name === 'pagoda') { x = b.cx; z = b.cz; yaw = 0; }
      else if (name === 'watchtower') { x = b.cx - wx * 0.28; z = b.cz - wz * 0.25; yaw = 0; }
      else if (name === 'antenna' || name === 'dish' || name === 'stack') { x = b.cx + (name === 'stack' ? wx * 0.32 : 0); z = b.cz + (name === 'stack' ? -wz * 0.28 : 0); yaw = 0; const [ex, ez] = rotW(x, z); if (name === 'stack' && this.bldEm.length < 1500) this.bldEm.push(ex, y + 8.2, ez, 0, 5, ex, y + 8.0, ez, 1, 8); }
      else if (name === 'coin') { const [cx2, cz2] = rotW(b.cx - wx * 0.22, b.cz + wz * 0.12); this.dyn.push({ k: 'coin', x: cx2, y, z: cz2, ph: r1 * 6.28, sp: 1.6, s: 1.5, id: b.id }); return; }
      else if (name === 'stall') { const s = pi % 2 ? 1 : -1; x = along ? b.cx + s * wx * 0.3 : b.cx + wx / 2 + 1.7; z = along ? b.cz + wz / 2 + 1.7 : b.cz + s * wz * 0.3; y = b.baseY; yaw = along ? 0 : H; }
      else if (name === 'canopy') { x = b.cx; z = b.cz + wz / 2 + 0.3; y = b.baseY + 2.0; yaw = 0; }
      else if (name === 'light') { x = b.cx + (pi % 2 ? -1 : 1) * (wx / 2 - 0.4); z = b.cz + (wz / 2 - 0.4); }
      else if (name === 'dropPad') { x = b.cx; z = b.cz; y = ry + 0.26; yaw = 0; const [cx2, cz2] = rotW(x + 0.6, z - 0.4); this.dyn.push({ k: 'chute', x: cx2, y: y + 0.05, z: cz2, ph: r1, sp: 0, s: 1, id: b.id }); }
      else if (name === 'radarBase') { x = b.cx + wx * 0.12; z = b.cz - wz * 0.1; yaw = 0; const [rx2, rz2] = rotW(x, z); this.dyn.push({ k: 'radar', x: rx2, y: y + 2.15, z: rz2, ph: r1 * 6.28, sp: b.type === 'radar' ? 1.5 : 0.5, s: 1, id: b.id }); }
      else if (name === 'dome') { x = b.cx - wx * 0.24; z = b.cz + wz * 0.22; yaw = 0; }
      else if (name === 'array') { x = b.cx + wx * 0.3; z = b.cz + wz * 0.3; yaw = along ? 0 : H; }
      else if (name === 'blink') { x = b.cx - wx / 2 + 0.5; z = b.cz - wz / 2 + 0.5; yaw = 0; }
      else if (name === 'sign') { x = along ? b.cx : b.cx + wx / 2 - 0.7; z = along ? b.cz + wz / 2 - 0.7 : b.cz; yaw = along ? 0 : H; }
      else if (name === 'bay') { x = along ? b.cx : b.cx + wx / 2; z = along ? b.cz + wz / 2 : b.cz; y = b.baseY; yaw = along ? 0 : H; }
      else if (name === 'cargo' || name === 'gantry') { x = along ? b.cx - wx / 2 - 2.6 : b.cx; z = along ? b.cz - 1.0 : b.cz - wz / 2 - 2.6; y = b.baseY; yaw = along ? H : 0; }
      const [rx, rz] = rotW(x, z);
      if (name === 'flag' && this.nowT - (this.builtAt.get(b.id) ?? -1e9) < 1800) { this.raise.push({ x: rx, y, z: rz, yaw: yaw - byaw, col, id: b.id }); return; }
      this.put(m, pn[name]++, rx, y, rz, yaw - byaw, 0, 0, col);
    });
    if (b.type === 'tunnel' && this.bldEm.length < 1500) this.bldEm.push(b.cx, b.baseY + 0.6, b.cz, 2, 3);
    if (b.garrison > 0 && b.state === 0) {
      const gp = b.owner >= 0 ? this.client.players[b.owner] : this.client.players.find((p) => p.team === b.gTeam), gc = [...(gp ? this.team(gp.id) : [0.9, 0.9, 0.9]), 1] as [number, number, number, number];
      const [fx, fz] = rotW(b.cx - wx * 0.3, b.cz + wz * 0.28);
      if (pn.flag < 700) this.put(this.props.flag, pn.flag++, fx, top0, fz, 0.6 - byaw, 0, 0, gc);
      for (const sd of [-1, 1]) if (pn.sandbags < 700) {
        const [sx2, sz2] = rotW(along ? b.cx + sd * wx * 0.22 : b.cx + wx / 2 + 1.2, along ? b.cz + wz / 2 + 1.2 : b.cz + sd * wz * 0.22);
        this.put(this.props.sandbags, pn.sandbags++, sx2, b.baseY, sz2, (along ? 0 : H) - byaw, 0, 0, gc);
      }
    }
    if (b.type === 'helipad') for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const m = this.props.light; if (pn.light < 700) { const [lx, lz] = rotW(b.cx + sx * (wx / 2 - 0.35), b.cz + sz * (wz / 2 - 0.35)); this.put(m, pn.light++, lx, ry + 0.26, lz, -byaw, 0, 0, col); } }
  }
}
export type { ViewUnit };
