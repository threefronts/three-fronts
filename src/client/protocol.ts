import type { Balance, BuildingType, Difficulty, UnitKind } from '../sim/config';
import type { Effective } from '../sim/factions';
import type { Marker } from '../sim/entities';
import type { GameEvent, PlayerSpec } from '../sim/world';

export const KINDS: UnitKind[] = ['squad', 'tank', 'howitzer', 'heli', 'builder', 'truck', 'rpg', 'jeep', 'aa', 'sniper'];
export const WEAPONS = ['rifle', 'cannon', 'rocket', 'shell', 'bomb', 'flak'] as const;
export const BTYPES = ['hq', 'barracks', 'factory', 'helipad', 'house', 'hall', 'apartment', 'tower', 'shop', 'warehouse', 'supplycenter', 'techlab', 'turret', 'bunker', 'rocketpit', 'tunnel', 'radar', 'dropzone', 'flak', 'emplacement'] as const;
export const U_STRIDE = 15, W_STRIDE = 8, P_STRIDE = 7, BI_STRIDE = 10, PT_STRIDE = 7;

export type Cmd =
  | { c: 'init'; specs: PlayerSpec[]; seed: number; cfg: Balance; ai: { pid: number; diff: Difficulty }[]; map: string }
  | { c: 'build'; pid: number; type: BuildingType; x: number; z: number; ids?: number[]; rot?: boolean }
  | { c: 'sell'; pid: number; bid: number }
  | { c: 'buildAt'; ids: number[]; bid: number }
  | { c: 'move'; ids: number[]; x: number; z: number; attack: boolean }
  | { c: 'attack'; ids: number[]; tk: 'u' | 'b'; tid: number }
  | { c: 'garrison'; ids: number[]; bid: number }
  | { c: 'stop'; ids: number[] }
  | { c: 'rally'; pid: number; bid: number; x: number; z: number }
  | { c: 'unload'; pid: number; bid: number }
  | { c: 'dequeue'; pid: number; bid: number; index: number }
  | { c: 'queue'; pid: number; kind: UnitKind; bid?: number }
  | { c: 'power'; pid: number; kind: 'barrage' | 'carpet'; x: number; z: number; x2: number; z2: number }
  | { c: 'marker'; pid: number; kind: 'attack' | 'defend'; x: number; z: number }
  | { c: 'cfg'; cfg: Balance }
  | { c: 'speed'; v: number }
  | { c: 'pause'; v: boolean }
  | { c: 'debug'; op: 'money' | 'spawn' | 'kill' | 'ai'; pid?: number; kind?: UnitKind; n?: number; x?: number; z?: number; v?: number; diff?: Difficulty };

export interface StaticBuilding { id: number; type: string; owner: number; team: number; gx: number; gz: number; cx: number; cz: number; w: number; d: number; floors: number; baseY: number; capacity: number }
export interface PlayerInfo { id: number; team: number; name: string; human: boolean; color: number; money: number; income: number; defeated: boolean; cdB: number; cdC: number; kills: number; lost: number; spent: number; pop: number }
export interface PlayerSetup { faction: string; sub: string; slot: number; eff: Effective }
export interface InitReply { m: 'init'; setup: PlayerSetup[]; size: number; biome: string; mapName: string; seed: number; buildings: StaticBuilding[]; points: { id: number; kind: string; x: number; z: number; baseY: number }[]; players: PlayerInfo[]; terrain: Float32Array }
export interface BDirty { id: number; alive: Uint8Array; dmg: Uint8Array }
export interface AiInfo { pid: number; diff: string; phase: string; target: string; tasks: number }
export interface Snap {
  m: 'snap'; time: number; tick: number; speed: number; paused: boolean; stepMs: number; stepsPerSec: number;
  units: Float32Array; wrecks: Float32Array; projs: Float32Array; binfo: Float32Array; bdirty: BDirty[]; points: Float32Array;
  players: PlayerInfo[]; markers: Marker[]; chat: { t: number; owner: number; team: number; text: string }[];
  fog?: Uint8Array; fogN: number; events: GameEvent[]; newB: StaticBuilding[]; terrain?: Float32Array; winner: number; ai: AiInfo[]; queues: { id: number; q: { kind: UnitKind; t: number }[] }[]; counts: { hash: number; proj: number; pending: number };
}
export type Reply = InitReply | Snap;
