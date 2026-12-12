import * as THREE from 'three';
import type { SimClient, ViewUnit } from '../client/client';
import { BTYPES } from '../client/protocol';
import { buildingMaterial, ghostify, panelDepthMaterial, PROP_TIME, propMaterial, roofMaterial, SHARED, terrainDepthMaterial, terrainMaterial, waterMaterial } from './materials';
import { updateFog, withFog } from './fog';
import { PointView, Puffs } from './points';
import { cloneBalance } from '../sim/config';
import { bakeCity, blankTex, type CityBake } from './roads';
import * as BM from './buildingModels';
import { Vegetation } from './vegetation';
import type { ViewBuilding } from '../client/client';
import * as M from './models';
import type { Stage } from './stage';
import { makeNoiseTexture } from './textures';
import { makeUnitEnv, rotorMaterial, unitMaterial, UNIT_TIME } from './unitModels';

const PLASTER = [0xd9c9a8, 0xc9a77a, 0xb9c4c8, 0xcf9f86, 0xe3dfd3, 0xa9b59a], BRICKS = [0x9a4a38, 0xb0764f, 0x8a6a58, 0xa8543f];
const CONCR = [0xb5b5b0, 0x9fa0a0, 0xc2c0b8], METALS = [0x6f8794, 0x8b9a7a, 0xa39a86, 0x7a8a9a], TILES = [0x8a3b2a, 0x6b3a2e, 0x5a4f48, 0x7a4a30], STONE = [0xb8ad98, 0xa89f8c];
type RoofKind = 'gable' | 'metal' | 'flat' | 'pad';
const STYLE: Record<string, Style> = {
  hq: { walls: [0xa9adaf, 0xb7b8b4], roof: 'flat', roofs: [0x3a3a3c], props: ['dish', 'flag', 'bulk', 'antenna'] },
  tunnel: { walls: [0xb89a6c, 0xa88a5c], roof: 'flat', roofs: [0x6a5a40], props: ['camo', 'sandbags', 'sandbags'] },
  turret: { walls: CONCR, roof: 'flat', roofs: [0x3a3a3c], props: ['gunHead'] },
  bunker: { walls: [0x7a7866, 0x6e6c5c], roof: 'flat', roofs: [0x4a4a40], props: ['mgHead', 'sandbags', 'sandbags'] },
  rocketpit: { walls: [0xa89070, 0x9a8466], roof: 'flat', roofs: [0x5a4c38], props: ['rocketHead', 'sandbags', 'camo'] },
  barracks: { walls: [0x7d8a6a, 0x8a8f6a, 0x8a846a], roof: 'flat', roofs: [0x3a3a3c], props: ['flag', 'ac', 'sandbags', 'camo'] },
  factory: { walls: METALS, roof: 'metal', roofs: [0x5d6a74, 0x6a7a6a], props: ['stack', 'vent', 'vent', 'bay', 'gantry'] },
  helipad: { walls: CONCR, roof: 'pad', roofs: [0x44464a], props: ['light'] },
  house: { walls: PLASTER, roof: 'gable', roofs: TILES, props: ['chimney', 'canopy'] },
  hall: { walls: STONE, roof: 'gable', roofs: [0x4a4f58, 0x5a4f48], props: ['chimney', 'chimney'] },
  apartment: { walls: BRICKS, roof: 'flat', roofs: [0x3a3a3c], props: ['tank', 'ac', 'bulk', 'dish'] },
  tower: { walls: [0x9ea4a8, 0x8e9498], roof: 'flat', roofs: [0x3a3a3c], props: ['antenna', 'dish', 'ac'] },
  shop: { walls: PLASTER, roof: 'flat', roofs: [0x3a3a3c], props: ['ac', 'vent', 'tank'] },
  warehouse: { walls: METALS, roof: 'metal', roofs: [0x5d6a74, 0x7a6a5a, 0x6a7a6a], props: ['vent', 'vent', 'vent', 'ac'] },
  supplycenter: { walls: [0x8c949a, 0x9a8f7a, 0x7f8c84], roof: 'flat', roofs: [0x3a3a3c], props: ['sign', 'ac', 'vent', 'bay', 'cargo', 'gantry'] },
  techlab: { walls: [0xd6dade, 0xc4cad0, 0xe2e2dc], roof: 'flat', roofs: [0x3a3a3c], props: ['radarBase', 'dome', 'array', 'blink', 'ac'] },
  radar: { walls: [0x8c949a, 0x9aa0a4], roof: 'flat', roofs: [0x3a3a3c], props: ['radarBase', 'array', 'ac'], facade: 'techlab' },
  dropzone: { walls: [0x8a8f7a, 0x7a806a], roof: 'pad', roofs: [0x44464a], props: ['dropPad', 'light', 'sign'], facade: 'supplycenter' },
  flak: { walls: [0x7a7866, 0x6e6c5c], roof: 'flat', roofs: [0x4a4a40], props: ['flakHead', 'sandbags', 'sandbags'], facade: 'turret' },
  emplacement: { walls: [0x6e6a58, 0x62604e], roof: 'flat', roofs: [0x4a4a40], props: ['heavyGun', 'sandbags', 'sandbags', 'camo'], facade: 'bunker' },
};
const VILLAGE = new Set(['house', 'hall', 'shop', 'apartment', 'tower']);
const BIO_STYLE: Record<string, Partial<Style>> = {
  desert: { walls: [0xc9a070, 0xb88d5f, 0xd9b785, 0xa87a50], roofs: [0xb08a5e, 0x9c7a50] },
  temperate: { walls: [0x8a6a4a, 0x6e5238, 0xd9c9a8, 0xc9b98f], roofs: [0x5a4a3a, 0x6b4a32] },
  urban: { walls: [0x9aa0a4, 0x8e9498, 0xa9a195, 0x7f8a92], roofs: [0x3a3a3c, 0x55585c] },
};
const DRESS = ['bench', 'bin', 'busStop', 'fence', 'wreck'];
const BAL = cloneBalance();
const FACTION_TINT: Record<string, [number, number, number]> = { aegis: [0x7f93a6, 0x2e3a46, 0.6], dominion: [0xa8483e, 0x6a2a22, 0.6], militia: [0xd2b27c, 0x8a6e4c, 0.65] };
const HEADS = ['gunHead', 'mgHead', 'rocketHead', 'flakHead', 'heavyGun'];
const FACTION_CAMO: Record<string, number> = { aegis: 2, dominion: 0, militia: 1 };
const FACTION_SCALE: Record<string, Record<string, number>> = { aegis: { tank: 1.05, heli: 1.05 }, dominion: { tank: 1.14, howitzer: 1.1 }, militia: { tank: 0.86, howitzer: 0.9, heli: 0.9, squad: 0.95 } };
type Style = { walls: number[]; roof: RoofKind; roofs: number[]; props: string[]; facade?: string };
const FACTION_STYLE: Record<string, Record<string, Partial<Style>>> = {
  aegis: { hq: { walls: [0xa9b9c6, 0x9fb0bf], facade: 'tower' }, factory: { walls: [0x7f8f9c, 0x8a98a4] } },
  dominion: { hq: { walls: [0xa53e30, 0x983a2c], facade: 'hall' }, barracks: { walls: [0x9a4a3a, 0x8a4638], facade: 'apartment' } },
  militia: { hq: { walls: [0xd9c49a, 0xcdb48a], facade: 'house' }, barracks: { walls: [0xcdb48a], facade: 'shop' }, factory: { walls: [0xb8a07a, 0xa89270] } },
};
const FACTION_PROPS: Record<string, Record<string, string[]>> = {
  aegis: { hq: ['radarBase', 'dome', 'flag', 'bulk'], barracks: ['flag', 'dish', 'sandbags', 'ac'] },
  dominion: { hq: ['pagoda', 'flag', 'bulk'], barracks: ['pagoda', 'flag', 'sandbags'] },
  militia: { hq: ['watchtower', 'flag', 'camo', 'sandbags'], barracks: ['watchtower', 'camo', 'sandbags', 'sandbags'] },
};
export interface Ghost { type: string; gx: number; gz: number; w: number; d: number; ok: boolean }
type Sink = { bm: THREE.InstancedMesh; bA: THREE.InstancedBufferAttribute[]; pm: THREE.InstancedMesh; pA: THREE.InstancedBufferAttribute[]; roofs: Record<string, { mesh: THREE.InstancedMesh; team: THREE.InstancedBufferAttribute; roof: THREE.InstancedBufferAttribute; n: number }>; n: number; pn: number };
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class WorldView {
  noise = makeNoiseTexture(); tex: THREE.DataTexture; terrain: THREE.Mesh; water: THREE.Mesh; waterMat: THREE.ShaderMaterial;
  city: CityBake | null; pts: PointView; puffs: Puffs; private main: Sink; private ghost: Sink; private ghostKey = ''; private ghostOk = true; private spin: number[] = []; private heads: [number, number, number, number, string][] = []; private bldEm: number[] = []; private emDirty = true; private lampN = 0;
  bMesh: THREE.InstancedMesh; pMesh: THREE.InstancedMesh; pAttr: THREE.InstancedBufferAttribute[] = []; apron: THREE.InstancedMesh; ao: THREE.InstancedMesh; bTeam: THREE.InstancedBufferAttribute; bInfo: THREE.InstancedBufferAttribute; bBlk: THREE.InstancedBufferAttribute; bPc: THREE.InstancedBufferAttribute;
  roofs: Record<string, { mesh: THREE.InstancedMesh; team: THREE.InstancedBufferAttribute; roof: THREE.InstancedBufferAttribute; n: number }> = {}; props: Record<string, THREE.InstancedMesh> = {}; veg: Vegetation;
  private styleCache = new Map<number, { wall: THREE.Color; roof: THREE.Color; seed: number }>();
  private lastTerrain = -1;
  private I: Record<string, THREE.InstancedMesh> = {};
  private teamAttr = new Map<THREE.InstancedMesh, THREE.InstancedBufferAttribute>();
  private animAttr = new Map<THREE.InstancedMesh, THREE.InstancedBufferAttribute>();
  private us = new Map<number, { x: number; z: number; d: number; mv: number; rec: number; fl: number; seen: number }>(); private frame = 0; private biomeFac = 0;
  private m = new THREE.Matrix4(); private e = new THREE.Euler(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private sc = new THREE.Vector3(1, 1, 1); private c = new THREE.Color();
  stats = { units: 0, blocks: 0 }; private up = new THREE.Vector3(0, 1, 0);

  constructor(private stage: Stage, private client: SimClient) {
    SHARED.noise = this.noise;
    const SIZE = client.size, N = SIZE + 1;
    this.tex = new THREE.DataTexture(client.terrainTex, N, N, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter; this.tex.generateMipmaps = false; this.tex.needsUpdate = true;
    SHARED.terrain = this.tex;

    const pos = new Float32Array(N * N * 3); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j * N + i) * 3; pos[o] = i; pos[o + 2] = j; }
    const idx = new Uint32Array((N - 1) * (N - 1) * 6); let k = 0;
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; idx.set([a, c, b, b, c, d], k); k += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.city = bakeCity(client.mapName, client.seed, client.players.length, SIZE); const blank = blankTex();
    this.terrain = new THREE.Mesh(g, withFog(terrainMaterial(this.noise, this.tex, 2.4, SIZE, client.biome, this.city?.road ?? blank, this.city?.light ?? blank)));
    this.terrain.customDepthMaterial = terrainDepthMaterial(this.tex, SIZE);
    this.terrain.receiveShadow = true; this.terrain.castShadow = true; this.terrain.frustumCulled = false; stage.scene.add(this.terrain);

    this.waterMat = waterMaterial(this.noise, this.tex, 2.4, SIZE);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2).translate(SIZE / 2, 2.4, SIZE / 2), this.waterMat);
    this.water.renderOrder = 5; stage.scene.add(this.water);
    const skirtCol = client.biome === 'desert' ? 0xa88a62 : client.biome === 'urban' ? 0x6a6e68 : 0x56653e;
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2).translate(SIZE / 2, -1, SIZE / 2), new THREE.MeshStandardMaterial({ color: skirtCol, roughness: 1 }));
    stage.scene.add(skirt);

    const bg = new THREE.BoxGeometry(1, 1, 1), cap = 24000, att = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    this.bTeam = att(4); this.bInfo = att(4); this.bBlk = att(4); this.bPc = att(3);
    bg.setAttribute('aTeam', this.bTeam); bg.setAttribute('aInfo', this.bInfo); bg.setAttribute('aBlk', this.bBlk); bg.setAttribute('aPc', this.bPc);
    this.bMesh = new THREE.InstancedMesh(bg, withFog(buildingMaterial(this.noise)), cap); this.bMesh.count = 0;
    const pg = BM.facadePanel(), pcap = 30000, patt = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(pcap * n), n).setUsage(THREE.DynamicDrawUsage);
    this.pAttr = [patt(4), patt(4), patt(4), patt(3), patt(1)];
    ['aTeam', 'aInfo', 'aBlk', 'aPc', 'aFace'].forEach((n, i) => pg.setAttribute(n, this.pAttr[i]));
    this.pMesh = new THREE.InstancedMesh(pg, withFog(buildingMaterial(this.noise, true)), pcap); this.pMesh.count = 0; this.pMesh.customDepthMaterial = panelDepthMaterial();
    this.pMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.pMesh.castShadow = false; this.pMesh.receiveShadow = true; this.pMesh.frustumCulled = false; stage.scene.add(this.pMesh);
    this.bMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.bMesh.castShadow = this.bMesh.receiveShadow = true; this.bMesh.frustumCulled = false; stage.scene.add(this.bMesh);
    this.apron = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), withFog(new THREE.MeshStandardMaterial({ color: 0x77736a, roughness: 1 })), 400); this.apron.count = 0; this.apron.receiveShadow = true; this.apron.frustumCulled = false; stage.scene.add(this.apron);
    const ac = document.createElement('canvas'); ac.width = ac.height = 128; const ax = ac.getContext('2d')!; ax.filter = 'blur(12px)'; ax.fillStyle = 'rgba(0,0,0,0.75)'; ax.fillRect(34, 34, 60, 60);
    this.ao = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ac), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 400);
    this.ao.count = 0; this.ao.renderOrder = 1; this.ao.frustumCulled = false; stage.scene.add(this.ao);
    const rm = withFog(roofMaterial(this.noise));
    for (const [name, geo, rcap] of [['gable', BM.roofGable(), 900], ['flat', BM.roofFlat(), 900]] as const) {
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
    const env = makeUnitEnv(stage.renderer), hullM = unitMaterial(env, { dirtY: 0.8 }), topM = unitMaterial(env, { dirtY: -9 }), solM = unitMaterial(env, { dirtY: 0.45, soldier: true });
    const mkU = (name: string, geo: THREE.BufferGeometry, cap: number, mat: THREE.Material) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aTeam', a);
      const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aAnim', b);
      const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = m.receiveShadow = !(mat as THREE.MeshBasicMaterial).transparent; m.frustumCulled = false; stage.scene.add(m); m.name = name; this.I[name] = m; this.teamAttr.set(m, a); this.animAttr.set(m, b);
    };
    mkU('tankHull', M.tankHull(), 200, hullM); mkU('tankTurret', M.tankTurret(), 200, topM); mkU('howHull', M.howitzerHull(), 120, hullM); mkU('howGun', M.howitzerGun(), 120, topM);
    mkU('heliBody', M.heliBody(), 120, topM); mkU('soldier', M.soldier(), 1800, solM); mkU('builder', M.builderModel(), 120, hullM); mkU('truck', M.truckModel(), 120, hullM);
    const rot = rotorMaterial(); mkU('heliRotor', M.heliRotor(), 240, rot); this.I.heliRotor.renderOrder = 6;
    mkU('wTankHull', M.tankHull(), 64, hullM); mkU('wTankTurret', M.tankTurret(), 64, topM); mkU('wHowHull', M.howitzerHull(), 64, hullM); mkU('wHeli', M.heliBody(), 64, topM);
    mkU('wBuilder', M.builderModel(), 32, hullM); mkU('wTruck', M.truckModel(), 32, hullM);
    mkU('jeep', M.jeepModel(), 120, hullM); mkU('aaHull', M.aaHull(), 120, hullM); mkU('aaTurret', M.aaTurret(), 120, topM);
    const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bx = bc.getContext('2d')!, gr = bx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); bx.fillStyle = gr; bx.fillRect(0, 0, 64, 64);
    mkU('blob', new THREE.PlaneGeometry(1.7, 1).rotateX(-Math.PI / 2), 2400, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.I.blob.renderOrder = 1;
    this.biomeFac = client.biome === 'desert' ? 1 : client.biome === 'urban' ? 2 : 0;
    this.pts = new PointView(stage.scene); this.puffs = new Puffs(stage.scene);
    for (const [n, g] of Object.entries({ radarBase: BM.propRadarBase(), radar: BM.propRadar(), dome: BM.propDome(), array: BM.propArray(), sign: BM.propSign(), bay: BM.propBay(), cargo: BM.propCargo(), gantry: BM.propGantry(), blink: BM.propBlink(), chimney: BM.propChimney(), ac: BM.propAC(), tank: BM.propTank(), bulk: BM.propBulkhead(), mast: BM.propMast(), antenna: BM.propAntenna(), stack: BM.propStack(), dish: BM.propDish(), vent: BM.propVent(), light: BM.propPadLight(), canopy: BM.propCanopy(), flag: BM.propFlag(), sandbags: BM.propSandbags(), camo: BM.propCamoNet(), pagoda: BM.propPagoda(), watchtower: BM.propWatchtower(), gunHead: BM.propGunHead(), mgHead: BM.propMgHead(), rocketHead: BM.propRocketHead(), flakHead: BM.propFlakHead(), heavyGun: BM.propHeavyGun(), dropPad: BM.propDropPad() })) mk(n, g, 700, this.props);
    mk('rpgTube', BM.propTube(), 900);
    for (const m of Object.values(this.props)) m.castShadow = true;
    if (this.city) {
      const L = this.city.lamps, n = L.length / 3; mk('lamp', BM.propLamp(), Math.max(1, n), this.props);
      for (const [k, g] of [['bench', BM.propBench()], ['bin', BM.propBin()], ['busStop', BM.propBusStop()], ['fence', BM.propFence()], ['wreck', BM.propWreck()]] as const) mk(k, g, 300, this.props);
      for (let i = 0; i < n; i++) this.put(this.props.lamp, i, L[i * 3], client.terrain.heightAt(L[i * 3], L[i * 3 + 1]), L[i * 3 + 1], L[i * 3 + 2], 0, 0, [1, 1, 1, 1]);
      this.lampN = n;
    }
    this.veg = new Vegetation(stage, client);
    this.main = { bm: this.bMesh, bA: [this.bTeam, this.bInfo, this.bBlk, this.bPc], pm: this.pMesh, pA: this.pAttr, roofs: this.roofs, n: 0, pn: 0 };
    this.ghost = this.makeGhostSink(stage.scene);
    stage.scene.fog = new THREE.FogExp2(0x6d8190, 0.0004);
  }

  private team(owner: number): [number, number, number] { const p = this.client.players[owner]; this.c.setHex(p ? p.color : 0x888888); return [this.c.r, this.c.g, this.c.b]; }

  private put(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, yaw: number, pitch: number, roll: number, rgba: [number, number, number, number], s = 1) {
    this.e.set(roll, yaw, pitch, 'YZX'); this.q.setFromEuler(this.e); this.p.set(x, y, z); this.sc.set(s, s, s);
    this.m.compose(this.p, this.q, this.sc); mesh.setMatrixAt(i, this.m);
    const a = this.teamAttr.get(mesh)!.array as Float32Array; a[i * 4] = rgba[0]; a[i * 4 + 1] = rgba[1]; a[i * 4 + 2] = rgba[2]; a[i * 4 + 3] = rgba[3];
  }

  private anim(mesh: THREE.InstancedMesh, i: number, a0: number, a1: number, a2: number, a3: number) {
    const a = this.animAttr.get(mesh)!.array as Float32Array; a[i * 4] = a0; a[i * 4 + 1] = a1; a[i * 4 + 2] = a2; a[i * 4 + 3] = a3;
  }
  private fac(owner: number): number { return FACTION_CAMO[this.client.setup[owner]?.faction ?? ''] ?? this.biomeFac; }
  private vs(owner: number, kind: string) { return FACTION_SCALE[this.client.setup[owner]?.faction ?? '']?.[kind] ?? 1; }
  private ust(u: ViewUnit, dt: number) {
    let s = this.us.get(u.id);
    if (!s) { s = { x: u.x, z: u.z, d: (u.id * 1.7) % 6, mv: 0, rec: 0, fl: 0, seen: 0 }; this.us.set(u.id, s); }
    const dd = Math.hypot(u.x - s.x, u.z - s.z); s.x = u.x; s.z = u.z; if (dd < 5) s.d += dd;
    s.mv += (Math.min(1, dt > 0 ? dd / dt / 3 : 0) - s.mv) * Math.min(1, dt * 6);
    if (u.flash && !s.fl) s.rec = 1; s.fl = u.flash; s.rec = Math.max(0, s.rec - dt * 3); s.seen = this.frame;
    return s;
  }

  update(now: number, dt: number) {
    const c = this.client, t = c.terrain; UNIT_TIME.value = now / 1000; this.stage.setTime(c.time);
    if (++this.frame % 300 === 0) for (const [id, s] of this.us) if (this.frame - s.seen > 60) this.us.delete(id);
    if (c.terrainVersion !== this.lastTerrain) { this.lastTerrain = c.terrainVersion; this.tex.image.data = c.terrainTex; this.tex.needsUpdate = true; }
    this.waterMat.uniforms.uTime.value = now / 1000; this.waterMat.uniforms.uView.value.copy(this.stage.viewDir);
    this.veg.update(now); updateFog(c.fog, c.fogN, c.fogVersion, c.size, dt);
    if (c.buildings.some((b) => b.dirty)) this.rebuildBuildings();

    const cnt: Record<string, number> = {}; for (const k in this.I) cnt[k] = 0;
    const col: Record<number, [number, number, number, number]> = {};
    const tc = (o: number) => col[o] ?? (col[o] = [...this.team(o), 1] as [number, number, number, number]);
    const slope = (x: number, z: number, h: number) => {
      const cs = Math.cos(h), sn = Math.sin(h), d = 1.6;
      const pitch = Math.atan2(t.heightAt(x + cs * d, z + sn * d) - t.heightAt(x - cs * d, z - sn * d), 2 * d);
      const roll = Math.atan2(t.heightAt(x + sn * 1.2, z - cs * 1.2) - t.heightAt(x - sn * 1.2, z + cs * 1.2), 2.4);
      return [pitch, roll] as const;
    };
    for (const u of c.units) {
      if (u.garrison) continue;
      const yaw = -u.heading, st = this.ust(u, dt), fac = this.fac(u.owner), rec = Math.min(1, st.rec * 1.5);
      if (u.kind !== 'squad' && u.kind !== 'heli' && u.kind !== 'sniper') { const [pi, ro] = slope(u.x, u.z, u.heading); this.put(this.I.blob, cnt.blob++, u.x, u.y + 0.06, u.z, yaw, pi, ro, tc(u.owner), u.kind === 'builder' ? 2.6 : 2.9); }
      switch (u.kind) {
        case 'squad': case 'rpg': case 'sniper': {
          const rpg = u.kind === 'rpg', snp = u.kind === 'sniper', n = snp ? 1 : Math.max(1, Math.ceil((u.hp / u.maxHp) * (rpg ? 3 : 4))), cs = Math.cos(u.heading), sn = Math.sin(u.heading), sy = st.mv > 0.3 ? yaw : -u.turret;
          for (let s = 0; s < n && cnt.soldier < 1800; s++) {
            const ox = (s & 1 ? 0.9 : -0.2) + ((u.id * 7 + s * 3) % 5) * 0.06, oz = (s < 2 ? -0.7 : 0.7) + ((u.id + s * 5) % 3) * 0.08;
            const x = u.x + cs * ox - sn * oz, z = u.z + sn * ox + cs * oz, i = cnt.soldier++;
            this.put(this.I.soldier, i, x, t.heightAt(x, z), z, sy + (s - 1.5) * 0.06, 0, 0, tc(u.owner), 1.12 * this.vs(u.owner, 'squad'));
            this.anim(this.I.soldier, i, st.d * 2.4 + s * 1.9, st.mv, fac + s * 0.01, s === 0 || s === 3 ? rec : rec * 0.5);
            this.put(this.I.blob, cnt.blob++, x, t.heightAt(x, z) + 0.04, z, sy, 0, 0, tc(u.owner), 0.55);
            if (rpg || snp) this.put(this.I.rpgTube, cnt.rpgTube++, x, t.heightAt(x, z), z, sy + (s - 1.5) * 0.06, 0, 0, tc(u.owner), 1.12);
          }
          break;
        }
        case 'tank': {
          const [pi, ro] = slope(u.x, u.z, u.heading), col = tc(u.owner), i = cnt.tankHull++;
          const k = this.vs(u.owner, 'tank');
          this.put(this.I.tankHull, i, u.x, u.y, u.z, yaw, pi, ro, col, k); this.anim(this.I.tankHull, i, st.d, st.mv, fac, 0);
          this.put(this.I.tankTurret, i, u.x, u.y + 1.45 * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, col, k); this.anim(this.I.tankTurret, i, 0, 0, fac, rec); cnt.tankTurret++;
          break;
        }
        case 'aa': {
          const [pi, ro] = slope(u.x, u.z, u.heading), col = tc(u.owner), i = cnt.aaHull++;
          const k = this.vs(u.owner, 'tank');
          this.put(this.I.aaHull, i, u.x, u.y, u.z, yaw, pi, ro, col, k); this.anim(this.I.aaHull, i, st.d, st.mv, fac, 0);
          this.put(this.I.aaTurret, i, u.x, u.y + 1.25 * k, u.z, -u.turret, pi * Math.cos(u.turret - u.heading), ro * 0.5, col, k); this.anim(this.I.aaTurret, i, 0, 0, fac, rec); cnt.aaTurret++;
          break;
        }
        case 'howitzer': {
          const [pi, ro] = slope(u.x, u.z, u.heading), col = tc(u.owner), i = cnt.howHull++;
          const k = this.vs(u.owner, 'howitzer');
          this.put(this.I.howHull, i, u.x, u.y, u.z, yaw, pi, ro, col, k); this.anim(this.I.howHull, i, st.d, st.mv, fac, 0);
          this.put(this.I.howGun, i, u.x, u.y + 1.75 * k, u.z, -u.turret, 0.55 + rec * 0.06, 0, col, k); this.anim(this.I.howGun, i, 0, 0, fac, rec); cnt.howGun++;
          break;
        }
        case 'heli': {
          const col = tc(u.owner), bob = Math.sin(now / 400 + u.id) * 0.25, i = cnt.heliBody++, pi = 0.06 - 0.2 * st.mv, ro = Math.sin(now / 700 + u.id) * 0.04;
          this.put(this.I.heliBody, i, u.x, u.y + bob, u.z, yaw, pi, ro, col, this.vs(u.owner, 'heli')); this.anim(this.I.heliBody, i, 0, st.mv, fac, 0);
          const r = this.I.heliRotor, ch = Math.cos(u.heading), sh = Math.sin(u.heading);
          this.put(r, cnt.heliRotor++, u.x, u.y + bob + 1.3, u.z, yaw, pi, ro, col);
          this.put(r, cnt.heliRotor++, u.x - ch * 4.78 - sh * 0.24, u.y + bob + 0.95 - 4.78 * Math.sin(pi), u.z - sh * 4.78 + ch * 0.24, yaw, 0, Math.PI / 2, col, 0.23);
          break;
        }
        case 'builder': case 'truck': case 'jeep': {
          const [pi, ro] = slope(u.x, u.z, u.heading), i = cnt[u.kind]++;
          this.put(this.I[u.kind], i, u.x, u.y, u.z, yaw, pi, ro, tc(u.owner)); this.anim(this.I[u.kind], i, st.d, st.mv, fac, 0);
          break;
        }
      }
    }
    const dark: [number, number, number, number] = [0, 0, 0, 0.16];
    let heat = 0, fac = 0;
    const W = (m: THREE.InstancedMesh, x: number, y: number, z: number, yw: number, p: number, r: number) => { const i = cnt[m.name]++; this.put(m, i, x, y, z, yw, p, r, dark); this.anim(m, i, 0, heat, fac, 0); };
    for (const w of c.wrecks) {
      const yaw = -w.heading + (w.id % 7) * 0.05; heat = Math.max(0, 1 - w.t / 35); fac = this.fac(w.owner);
      if (w.kind === 'tank') { W(this.I.wTankHull, w.x, w.y, w.z, yaw, 0.04, 0.05); W(this.I.wTankTurret, w.x - 0.3, w.y + 1.35, w.z, yaw + 0.8 + (w.id % 5) * 0.3, 0.1, 0.2); }
      else if (w.kind === 'howitzer') W(this.I.wHowHull, w.x, w.y, w.z, yaw, 0.03, 0.08);
      else if (w.kind === 'heli') W(this.I.wHeli, w.x, t.heightAt(w.x, w.z) + 0.7, w.z, yaw, 0.15, 0.7);
      else if (w.kind === 'builder') W(this.I.wBuilder, w.x, w.y, w.z, yaw, 0.03, 0.1);
      else if (w.kind === 'truck' || w.kind === 'jeep') W(this.I.wTruck, w.x, w.y, w.z, yaw, -0.04, 0.12);
      else if (w.kind === 'aa') { W(this.I.wTankHull, w.x, w.y, w.z, yaw, 0.04, 0.05); W(this.I.wTankTurret, w.x - 0.3, w.y + 1.35, w.z, yaw + 0.8 + (w.id % 5) * 0.3, 0.1, 0.2); }
    }
    PROP_TIME.value = now / 1000;
    if (this.pts.update(now, c.points.filter((p) => c.explored(p.x, p.z)), (p) => (p.owner >= 0 ? this.team(p.ownerPlayer) : [0.55, 0.55, 0.55])) || this.emDirty) { this.emDirty = false; this.puffs.set(this.pts.emitters().concat(this.bldEm)); }
    for (const k of HEADS) this.props[k].count = 0;
    for (const [x, y, z, id, k] of this.heads) { const b = c.bById.get(id), m = this.props[k]; if (b) this.put(m, m.count++, x, y, z, -b.aim, 0, 0, this.team(b.owner).concat(1) as [number, number, number, number]); }
    for (const k of HEADS) { this.props[k].instanceMatrix.needsUpdate = true; this.teamAttr.get(this.props[k])!.needsUpdate = true; }
    const rm = this.props.radar, sp = this.spin; rm.count = 0;
    for (let i = 0; i < sp.length; i += 4) this.put(rm, rm.count++, sp[i], sp[i + 1], sp[i + 2], now / 1000 * 0.5 + sp[i + 3] * 6.28, 0, 0, [0.7, 0.7, 0.7, 1]);
    rm.instanceMatrix.needsUpdate = true; this.teamAttr.get(rm)!.needsUpdate = true;
    const gu = (this.ghost.bm.material as THREE.Material).userData.uGhost as { value: THREE.Vector4 };
    gu.value.set(this.ghostOk ? 0.25 : 1.0, this.ghostOk ? 1.0 : 0.22, this.ghostOk ? 0.35 : 0.18, 0.42 + 0.1 * Math.sin(now / 260));
    let total = 0;
    for (const k in this.I) { const m = this.I[k]; m.count = Math.min(cnt[k], m.instanceMatrix.count); total += m.count; m.instanceMatrix.needsUpdate = true; this.teamAttr.get(m)!.needsUpdate = true; const an = this.animAttr.get(m); if (an) an.needsUpdate = true; }
    this.stats.units = total;
  }

  private style(b: ViewBuilding) {
    let st = this.styleCache.get(b.id);
    if (!st) {
      const d = this.styleOf(b), r = hash(b.id * 3.3), pc = this.client.players[b.owner]?.color;
      const wall = new THREE.Color(d.walls[Math.floor(r * d.walls.length)]), roof = new THREE.Color(d.roofs[Math.floor(hash(b.id * 5.1) * d.roofs.length)]);
      const ft = b.owner >= 0 ? FACTION_TINT[this.client.setup[b.owner]?.faction ?? ''] : undefined;
      if (ft) { wall.lerp(new THREE.Color(ft[0]), ft[2]); roof.lerp(new THREE.Color(ft[1]), 0.5); }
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

  private makeGhostSink(scene: THREE.Scene): Sink {
    const uGhost = { value: new THREE.Vector4(0.3, 1, 0.4, 0.5) };
    const g = (m: THREE.Material) => { const r = ghostify(m, uGhost); r.userData.uGhost = uGhost; return r; };
    const att = (cap: number, n: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
    const bg = new THREE.BoxGeometry(1, 1, 1), bA = [att(256, 4), att(256, 4), att(256, 4), att(256, 3)];
    ['aTeam', 'aInfo', 'aBlk', 'aPc'].forEach((n, i) => bg.setAttribute(n, bA[i]));
    const pg = BM.facadePanel(), pA = [att(256, 4), att(256, 4), att(256, 4), att(256, 3), att(256, 1)];
    ['aTeam', 'aInfo', 'aBlk', 'aPc', 'aFace'].forEach((n, i) => pg.setAttribute(n, pA[i]));
    const fin = (m: THREE.InstancedMesh) => { m.count = 0; m.frustumCulled = false; m.renderOrder = 8; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; };
    const bm = fin(new THREE.InstancedMesh(bg, g(buildingMaterial(this.noise)), 256)), pm = fin(new THREE.InstancedMesh(pg, g(buildingMaterial(this.noise, true)), 256));
    const rmat = g(roofMaterial(this.noise)), roofs: Sink['roofs'] = {};
    for (const [name, geo] of [['gable', BM.roofGable()], ['flat', BM.roofFlat()]] as const) {
      const gg = geo.clone(), ra = att(1, 4), ta = att(1, 4); gg.setAttribute('aTeam', ta); gg.setAttribute('aRoof', ra);
      if (!gg.getAttribute('aIn')) gg.setAttribute('aIn', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count), 1));
      roofs[name] = { mesh: fin(new THREE.InstancedMesh(gg, rmat, 1)), team: ta, roof: ra, n: 0 };
    }
    return { bm, bA, pm, pA, roofs, n: 0, pn: 0 };
  }

  setGhost(g: Ghost | null) {
    const key = g ? `${g.type}|${g.gx}|${g.gz}|${g.w}|${g.d}` : '';
    if (g) this.ghostOk = g.ok;
    if (key === this.ghostKey) return;
    this.ghostKey = key; const S = this.ghost; S.n = 0; S.pn = 0; for (const r of Object.values(S.roofs)) r.n = 0;
    if (g) {
      const W = g.w, D = g.d, F = BAL.buildings[g.type as keyof typeof BAL.buildings]?.floors ?? 2, t = this.client.terrain;
      let sum = 0, k = 0; for (let j = 0; j <= D; j += D / 2) for (let i = 0; i <= W; i += W / 2) { sum += t.heightAt(g.gx + i * 2, g.gz + j * 2); k++; }
      const b = { id: 0, type: g.type, owner: -1, team: -1, gx: g.gx, gz: g.gz, cx: g.gx + W, cz: g.gz + D, w: W, d: D, floors: F, baseY: sum / k, capacity: 0,
        alive: new Uint8Array(W * D * F).fill(1), dmg: new Uint8Array(W * D * F), construct: 1, frac: 1, garrison: 0, state: 0, gTeam: -1, lastHit: 0, dirty: false, queue: [], aim: 0, rally: null } as ViewBuilding;
      this.emitBuilding(b, S, null);
    }
    this.flush(S);
  }

  private flush(S: Sink) {
    S.bm.count = S.n; S.bm.instanceMatrix.needsUpdate = true; for (const a of S.bA) a.needsUpdate = true;
    S.pm.count = S.pn; S.pm.instanceMatrix.needsUpdate = true; for (const a of S.pA) a.needsUpdate = true;
    for (const r of Object.values(S.roofs)) { r.mesh.count = r.n; r.mesh.instanceMatrix.needsUpdate = true; r.team.needsUpdate = r.roof.needsUpdate = true; }
  }

  private rebuildBuildings() {
    const S = this.main; S.n = 0; S.pn = 0; for (const r of Object.values(S.roofs)) r.n = 0;
    const pn: Record<string, number> = {}; for (const k in this.props) pn[k] = 0;
    let an = 0, ac = 0; this.spin = []; this.heads = []; this.bldEm = [];
    for (const b of this.client.buildings) {
      b.dirty = false; if (b.state === 2 && b.frac <= 0) continue;
      if (ac < 400) { this.m.compose(this.p.set(b.cx, b.baseY + 0.12, b.cz), this.q.identity(), this.sc.set(4.3 * (b.w + 0.3), 1, 4.3 * (b.d + 0.3))); this.ao.setMatrixAt(ac++, this.m); }
      if (an < 400 && (this.client.biome !== 'urban' || b.owner >= 0)) { this.m.compose(this.p.set(b.cx, b.baseY + 0.1, b.cz), this.q.identity(), this.sc.set(b.w * 2 + 1.0, 0.25, b.d * 2 + 1.0)); this.apron.setMatrixAt(an++, this.m); }
      this.emitBuilding(b, S, pn);
    }
    this.flush(S);
    this.apron.count = an; this.apron.instanceMatrix.needsUpdate = true;
    this.ao.count = ac; this.ao.instanceMatrix.needsUpdate = true;
    if (this.city && this.stage.quality !== 'low') this.dress(pn);
    for (const k in this.props) { if (k === 'radar' || HEADS.includes(k)) continue; const m = this.props[k]; m.count = k === 'lamp' ? this.lampN : pn[k]; m.instanceMatrix.needsUpdate = true; this.teamAttr.get(m)!.needsUpdate = true; }
    this.stats.blocks = S.n; this.emDirty = true;
  }

  private dress(pn: Record<string, number>) {
    const D = this.city!.dress, t = this.client.terrain, ruins = this.client.buildings.filter((b) => b.state === 2 && b.frac <= 0);
    for (let i = 0; i < D.length; i += 4) {
      const x = D[i], z = D[i + 1], k = DRESS[D[i + 3]];
      if (ruins.some((b) => Math.abs(x - b.cx) < b.w + 2.5 && Math.abs(z - b.cz) < b.d + 2.5) || pn[k] >= 300) continue;
      this.put(this.props[k], pn[k]++, x, t.heightAt(x, z), z, D[i + 2], 0, 0, [1, 1, 1, 1]);
    }
  }

  private emitBuilding(b: ViewBuilding, S: Sink, pn: Record<string, number> | null) {
    const FH = 2.2, bm = S.bm, cap = bm.instanceMatrix.count, [ta, ia, ba, pa] = S.bA.map((a) => a.array as Float32Array);
    const [pT, pI, pB, pP, pF] = S.pA.map((a) => a.array as Float32Array), pm = S.pm, pcap = pm.instanceMatrix.count;
    const st = this.style(b), ti = Math.max(0, BTYPES.indexOf((this.styleOf(b).facade ?? b.type) as never)), site = b.construct < 1, pcol = b.owner >= 0 ? this.team(b.owner) : null;
    const shown = site ? Math.max(1, Math.ceil(b.construct * b.floors)) : b.floors, W = b.w, D = b.d, F = b.floors;
    const al = (i: number, j: number, k: number) => i >= 0 && j >= 0 && k >= 0 && i < W && j < D && k < F && b.alive[(j * W + i) * F + k] === 1;
    let top = 0, n = S.n, pn0 = S.pn;
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) for (let k = 0; k < shown; k++) {
      if (!al(i, j, k)) continue; if (k === F - 1) top++;
      if (n >= cap || (al(i - 1, j, k) && al(i + 1, j, k) && al(i, j - 1, k) && al(i, j + 1, k) && al(i, j, k - 1) && al(i, j, k + 1))) continue;
      const idx = (j * W + i) * F + k;
      this.m.compose(this.p.set(b.gx + (i + 0.5) * 2, b.baseY + (k + 0.5) * FH, b.gz + (j + 0.5) * 2), this.q.identity(), this.sc.set(2, FH, 2)); bm.setMatrixAt(n, this.m);
      ta[n * 4] = st.wall.r; ta[n * 4 + 1] = st.wall.g; ta[n * 4 + 2] = st.wall.b; ta[n * 4 + 3] = st.seed;
      ia[n * 4] = ti + (site ? 16 : 0); ia[n * 4 + 1] = b.dmg[idx] / 255; ia[n * 4 + 2] = k; ia[n * 4 + 3] = F;
      ba[n * 4] = i; ba[n * 4 + 1] = j; ba[n * 4 + 2] = W; ba[n * 4 + 3] = D;
      pa[n * 3] = pcol ? pcol[0] : 0; pa[n * 3 + 1] = pcol ? pcol[1] : 0; pa[n * 3 + 2] = pcol ? pcol[2] : 0;
      if (!site) for (let f = 0; f < 4; f++) {
        if (pn0 >= pcap || !(f === 0 ? j === D - 1 : f === 1 ? j === 0 : f === 2 ? i === W - 1 : i === 0)) continue;
        pm.setMatrixAt(pn0, this.m); pF[pn0] = f;
        for (let q = 0; q < 4; q++) { pT[pn0 * 4 + q] = ta[n * 4 + q]; pI[pn0 * 4 + q] = ia[n * 4 + q]; pB[pn0 * 4 + q] = ba[n * 4 + q]; }
        for (let q = 0; q < 3; q++) pP[pn0 * 3 + q] = pa[n * 3 + q];
        pn0++;
      }
      n++;
    }
    S.n = n; S.pn = pn0;
    if (site && pn) this.bldEm.push(b.cx, b.baseY + shown * FH * 0.5, b.cz, 2, 5);
    if (site || top < W * D * 0.5) return;
    const d = this.styleOf(b), rt = S.roofs[d.roof === 'gable' || d.roof === 'metal' ? 'gable' : 'flat'];
    const ry = b.baseY + F * FH, wx = W * 2, wz = D * 2, along = wx >= wz, dmg = Math.min(0.99, (1 - b.frac) * 0.9), kindStyle = d.roof === 'gable' ? 0 : d.roof === 'metal' ? 1 : d.roof === 'flat' ? 2 : 3;
    if (rt.n < rt.mesh.instanceMatrix.count) {
      if (rt === S.roofs.gable) {
        const span = along ? wz : wx, sy = (0.4 * span + 0.3) * (0.8 + 0.4 * hash(b.id * 4.4));
        this.m.compose(this.p.set(b.cx, ry, b.cz), this.q.setFromAxisAngle(this.up, along ? 0 : Math.PI / 2), this.sc.set(along ? wx : wz, sy, span + 1.0));
      } else this.m.compose(this.p.set(b.cx, ry, b.cz), this.q.identity(), this.sc.set(wx + 0.3, 1, wz + 0.3));
      rt.mesh.setMatrixAt(rt.n, this.m);
      const ra = rt.roof.array as Float32Array, tt = rt.team.array as Float32Array, o = rt.n * 4;
      ra[o] = st.roof.r; ra[o + 1] = st.roof.g; ra[o + 2] = st.roof.b; ra[o + 3] = kindStyle + dmg * 0.99;
      tt[o] = st.wall.r; tt[o + 1] = st.wall.g; tt[o + 2] = st.wall.b; tt[o + 3] = st.seed; rt.n++;
    }
    if (!pn) return;
    const top0 = d.roof === 'gable' || d.roof === 'metal' ? ry + (0.4 * (along ? wz : wx) + 0.3) * 0.5 : ry + 0.26, col: [number, number, number, number] = [...(pcol ?? [0.7, 0.7, 0.7]), 1] as [number, number, number, number];
    const H = Math.PI / 2;
    const fp = b.owner >= 0 ? FACTION_PROPS[this.client.setup[b.owner]?.faction ?? '']?.[b.type] : undefined;
    (fp ?? d.props).forEach((name, pi) => {
      const m = this.props[name]; if (!m || pn[name] >= 700) return;
      const r1 = hash(b.id * 7.7 + pi * 3.1), r2 = hash(b.id * 2.9 + pi * 9.7), ox = (r1 - 0.5) * (wx - 3.2) * 0.8, oz = (r2 - 0.5) * (wz - 3.2) * 0.8;
      let x = b.cx + ox, z = b.cz + oz, y = top0, yaw = r1 * 6.28;
      if (name === 'chimney') {
        x = b.cx + (along ? (pi ? -1 : 1) * wx * 0.28 : 0); z = b.cz + (along ? 0 : (pi ? -1 : 1) * wz * 0.28); y = ry + 0.5 * (0.4 * (along ? wz : wx) + 0.3) * 0.9 - 0.9; yaw = 0;
        if (!pi && hash(b.id * 3.9) < 0.55 && this.bldEm.length < 1500) this.bldEm.push(x, y + 2.0, z, 1, 4);
      }
      else if (name === 'mast' || name === 'flag') { x = b.cx + wx * 0.3; z = b.cz - wz * 0.28; yaw = 0; }
      else if (HEADS.includes(name)) { this.heads.push([b.cx, y, b.cz, b.id, name]); return; }
      else if (name === 'sandbags') { const s = pi % 2 ? 1 : -1; x = along ? b.cx + s * wx * 0.2 : b.cx + wx / 2 + 1.3; z = along ? b.cz + wz / 2 + 1.3 : b.cz + s * wz * 0.2; y = b.baseY; yaw = along ? 0 : H; }
      else if (name === 'camo') { x = along ? b.cx - wx / 2 - 2.2 : b.cx; z = along ? b.cz : b.cz - wz / 2 - 2.2; y = b.baseY; yaw = along ? H : 0; }
      else if (name === 'pagoda') { x = b.cx; z = b.cz; yaw = 0; }
      else if (name === 'watchtower') { x = b.cx - wx * 0.28; z = b.cz - wz * 0.25; yaw = 0; }
      else if (name === 'antenna' || name === 'dish' || name === 'stack') { x = b.cx + (name === 'stack' ? wx * 0.32 : 0); z = b.cz + (name === 'stack' ? -wz * 0.28 : 0); yaw = 0; }
      else if (name === 'canopy') { x = b.cx; z = b.cz + wz / 2 + 0.3; y = b.baseY + 2.0; yaw = 0; }
      else if (name === 'light') { x = b.cx + (pi % 2 ? -1 : 1) * (wx / 2 - 0.4); z = b.cz + (wz / 2 - 0.4); }
      else if (name === 'dropPad') { x = b.cx; z = b.cz; y = ry + 0.26; yaw = 0; }
      else if (name === 'radarBase') { x = b.cx + wx * 0.12; z = b.cz - wz * 0.1; yaw = 0; this.spin.push(x, y + 2.15, z, r1); }
      else if (name === 'dome') { x = b.cx - wx * 0.24; z = b.cz + wz * 0.22; yaw = 0; }
      else if (name === 'array') { x = b.cx + wx * 0.3; z = b.cz + wz * 0.3; yaw = along ? 0 : H; }
      else if (name === 'blink') { x = b.cx - wx / 2 + 0.5; z = b.cz - wz / 2 + 0.5; yaw = 0; }
      else if (name === 'sign') { x = along ? b.cx : b.cx + wx / 2 - 0.7; z = along ? b.cz + wz / 2 - 0.7 : b.cz; yaw = along ? 0 : H; }
      else if (name === 'bay') { x = along ? b.cx : b.cx + wx / 2; z = along ? b.cz + wz / 2 : b.cz; y = b.baseY; yaw = along ? 0 : H; }
      else if (name === 'cargo' || name === 'gantry') { x = along ? b.cx - wx / 2 - 2.6 : b.cx; z = along ? b.cz - 1.0 : b.cz - wz / 2 - 2.6; y = b.baseY; yaw = along ? H : 0; }
      this.put(m, pn[name]++, x, y, z, yaw, 0, 0, col);
    });
    if (b.garrison > 0 && b.state === 0) {
      const gp = b.owner >= 0 ? this.client.players[b.owner] : this.client.players.find((p) => p.team === b.gTeam), gc = [...(gp ? this.team(gp.id) : [0.9, 0.9, 0.9]), 1] as [number, number, number, number];
      if (pn.flag < 700) this.put(this.props.flag, pn.flag++, b.cx - wx * 0.3, top0, b.cz + wz * 0.28, 0.6, 0, 0, gc);
      for (const sd of [-1, 1]) if (pn.sandbags < 700) this.put(this.props.sandbags, pn.sandbags++, along ? b.cx + sd * wx * 0.22 : b.cx + wx / 2 + 1.2, b.baseY, along ? b.cz + wz / 2 + 1.2 : b.cz + sd * wz * 0.22, along ? 0 : H, 0, 0, gc);
    }
    if (b.type === 'helipad') for (const [sx, sz] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const m = this.props.light; if (pn.light < 700) this.put(m, pn.light++, b.cx + sx * (wx / 2 - 0.35), ry + 0.26, b.cz + sz * (wz / 2 - 0.35), 0, 0, 0, col); }
  }
}
export type { ViewUnit };
