import { getFaction, mergeMods, paletteOf, unitDefFor, type Effective } from '../sim/factions';
import type { SimClient, ViewBuilding, ViewPoint, ViewUnit } from '../client/client';
import { discountedCost, isInf, type Balance, type BuildingType, type UnitKind } from '../sim/config';
import { moraleCostMult } from '../sim/habits';
import type { PlaceResult } from '../sim/placement';
import { BUILD_NAMES, UNIT_NAMES } from '../sim/names';
import type { Fx } from '../render/fx';
import type { Sfx } from '../render/audio';
import type { Stage } from '../render/stage';
import type { WorldView } from '../render/worldView';
import type { Controls } from './input';

export type Mode = null | 'attackMove' | 'guard' | 'barrage' | 'carpet' | 'repair' | 'frenzy' | 'reveal' | 'storm' | 'flare' | 'markA' | 'markD' | 'build';
export interface Alert { x: number; z: number; t: number; text: string }
export interface DebugState { showAI: boolean; showRange: boolean; showPerf: boolean; clickSpawn: boolean; spawnKind: UnitKind; spawnN: number; spawnOwner: number; showHeight: boolean }
export interface BuildMode { type: BuildingType | null; ghost: PlaceResult | null; yaw: number; dir: number | null; anchor: { x: number; z: number } | null; convoy: number | null }
export const idleBuild = (): BuildMode => ({ type: null, ghost: null, yaw: 0, dir: null, anchor: null, convoy: null });
export interface Ctx {
  client: SimClient; stage: Stage; view: WorldView; fx: Fx; sfx: Sfx; controls?: Controls; me: number; spectate: boolean; cfg: Balance;
  sel: Set<number>; selB: number | null; mode: Mode; hint: string; menuOpen: boolean;
  hover: { x: number; z: number; ok: boolean; unit: ViewUnit | null; bld: ViewBuilding | null; pt: ViewPoint | null }; cursor: { text: string; col: string; x: number; y: number } | null;
  debug: DebugState; pings: { x: number; z: number; t: number; c: string }[];
  build: BuildMode; rosterOpen: boolean;
  box: { x0: number; y0: number; x1: number; y1: number } | null; carpet: { x: number; z: number } | null;
  recentAlerts: Alert[];
  pushCfg(): void; quit(): void; startBuild(t: BuildingType): void; menu(open?: boolean): void;
}
const effs = new Map<number, { k: string; base: Effective; e: Effective }>();
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (ch) => ESC[ch]);
export const costMult = (c: Ctx, pid = c.me): Effective | undefined => {
  const base = c.client.setup[pid]?.eff; if (!base) return undefined;
  const ups = c.client.players[pid]?.ups ?? [], k = ups.join();
  let m = effs.get(pid); if (!m || m.k !== k || m.base !== base) effs.set(pid, (m = { k, base, e: mergeMods(base, ...ups.map((id) => c.cfg.upgrades[id]?.mods ?? {})) }));
  return m.e;
};
export const unitDef = (c: Ctx, kind: UnitKind, pid = c.me) => { const e = costMult(c, pid); return e ? unitDefFor(c.cfg, e, kind) : c.cfg.units[kind]; };
export const unitPrice = (c: Ctx, kind: UnitKind) => {
  const me = c.client.players[c.me], moraleMult = c.client.mission ? 1 : moraleCostMult(c.cfg, me?.morale ?? 0, isInf(kind));
  return discountedCost(c.cfg, unitDef(c, kind).cost, kind, !!me?.heroLost, moraleMult);
};
export const factionOf = (c: Ctx, pid = c.me) => { const s = c.client.setup[pid]; return s ? getFaction(s.faction) : null; };
export const nameOf = (c: Ctx, k: string, pid = c.me) => factionOf(c, pid)?.names[k as UnitKind] ?? (UNIT_NAMES as Record<string, string>)[k] ?? BUILD_NAMES[k] ?? k;

export const classic = (c: Ctx) => !!c.client.mission;
export const paletteFor = (c: Ctx) => paletteOf(factionOf(c)?.id ?? 'aegis', classic(c));
