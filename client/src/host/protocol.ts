import type { Balance, BuildingType, Difficulty, NodeId, PowerKind, UnitKind } from '../sim/config';
import type { Effective } from '../sim/factions';
import type { Marker, Tally } from '../sim/entities';
import type { GameEvent, PlayerSpec } from '../sim/world';
import type { Bridge } from '../sim/bridges';
import type { Camp, MissionInfo } from '../campaign/run';
import type { Report } from './report';

export const KINDS: UnitKind[] = ['squad', 'tank', 'howitzer', 'heli', 'builder', 'truck', 'rpg', 'jeep', 'aa', 'sniper', 'titan', 'dragon', 'phantom', 'apc', 'medic', 'ironside', 'hunter', 'vbied', 'worker', 'chinook', 'bomber'];
export const WEAPONS = ['rifle', 'cannon', 'rocket', 'shell', 'bomb', 'flak'] as const;
export const BTYPES = ['hq', 'barracks', 'factory', 'helipad', 'house', 'hall', 'apartment', 'tower', 'shop', 'warehouse', 'supplycenter', 'techlab', 'turret', 'bunker', 'rocketpit', 'tunnel', 'radar', 'dropzone', 'flak', 'emplacement', 'market', 'uplink', 'recoverybay', 'farm', 'speaker', 'cache'] as const;
export const U_STRIDE = 19, W_STRIDE = 10, P_STRIDE = 8, BI_STRIDE = 13, PT_STRIDE = 7;
export const U_FLAGS_SLOT = 16, U_LOCK_SLOT = 18;
export const UF = { horde: 1, frenzy: 2, stealth: 4, heal: 8, painted: 16, dug: 32, armor: 64, rockets: 128, turbo: 256, cover: 512, manned: 1024, locked: 2048, reload: 4096, lockedOn: 8192, lockDone: 16384, tandem: 32768, pinned: 65536 } as const;

export type Cmd =
  | { c: 'init'; specs: PlayerSpec[]; cfg: Balance; ai: { pid: number; diff: Difficulty }[]; map: string; mission?: string; camp?: Camp }
  | { c: 'save' }
  | { c: 'report' }
  | { c: 'load'; data: Uint8Array }
  | { c: 'replay' }
  | { c: 'play'; data: Uint8Array }
  | { c: 'build'; pid: number; type: BuildingType; x: number; z: number; ids?: number[]; rot?: boolean; dir?: number; yaw?: number; q?: boolean }
  | { c: 'sell'; pid: number; bid: number }
  | { c: 'buildAt'; ids: number[]; bid: number; q?: boolean }
  | { c: 'move'; ids: number[]; x: number; z: number; attack: boolean; q?: boolean }
  | { c: 'attack'; ids: number[]; tk: 'u' | 'b'; tid: number; q?: boolean; lock?: boolean }
  | { c: 'hold'; ids: number[] }
  | { c: 'harvest'; ids: number[]; pt?: number; q?: boolean }
  | { c: 'guard'; ids: number[]; x: number; z: number; tk?: 'u' | 'b'; tid?: number }
  | { c: 'scatter'; ids: number[] }
  | { c: 'retreat'; ids: number[] }
  | { c: 'forceFire'; ids: number[]; x: number; z: number; bid?: number; uid?: number }
  | { c: 'garrison'; ids: number[]; bid: number; q?: boolean }
  | { c: 'stop'; ids: number[] }
  | { c: 'rally'; pid: number; bid: number; x: number; z: number }
  | { c: 'unload'; pid: number; bid: number }
  | { c: 'unloadOne'; pid: number; bid: number; uid: number }
  | { c: 'board'; ids: number[]; tid: number; q?: boolean }
  | { c: 'dequeue'; pid: number; bid: number; index: number }
  | { c: 'queue'; pid: number; kind: UnitKind; bid?: number }
  | { c: 'power'; pid: number; kind: PowerKind; x: number; z: number; x2: number; z2: number }
  | { c: 'pick'; pid: number; id: NodeId }
  | { c: 'research'; pid: number; id: string; bid?: number }
  | { c: 'cancelResearch'; pid: number; bid: number }
  | { c: 'deploy'; ids: number[]; q?: boolean }
  | { c: 'recover'; ids: number[]; wid: number; q?: boolean }
  | { c: 'fort'; pid: number; bid: number; ids: number[]; q?: boolean }
  | { c: 'bolt'; pid: number; ids: number[]; k: 'armor' | 'rockets' | 'turbo' }
  | { c: 'tandem'; pid: number; ids: number[] }
  | { c: 'repeat'; pid: number; bid: number; v: boolean }
  | { c: 'marker'; pid: number; kind: 'attack' | 'defend'; x: number; z: number }
  | { c: 'cfg'; cfg: Balance }
  | { c: 'speed'; v: number }
  | { c: 'pause'; v: boolean }
  | { c: 'reveal'; x: number; z: number; r: number; secs: number }
  | { c: 'debug'; op: 'money' | 'spawn' | 'kill' | 'ai' | 'place'; pid?: number; kind?: UnitKind; type?: BuildingType; n?: number; x?: number; z?: number; v?: number; diff?: Difficulty };

export interface StaticBuilding { id: number; type: string; owner: number; team: number; gx: number; gz: number; cx: number; cz: number; w: number; d: number; floors: number; baseY: number; capacity: number; yaw: number }
export interface PlayerInfo { id: number; team: number; name: string; human: boolean; color: number; money: number; income: number; defeated: boolean; cdB: number; cdC: number; cd: Record<PowerKind, number>; ups: string[]; heroCd: number; heroLost: number; kills: number; lost: number; spent: number; made: number; earned: number; pop: number; tally: Tally; reqT: number; reqLost: number; morale: number; surgeT: number; scrap: number; cp: number; gen: number; picks: string[] }
export interface PlayerSetup { faction: string; sub: string; slot: number; eff: Effective }
export interface InitReply { m: 'init'; match: string; setup: PlayerSetup[]; size: number; biome: string; mapName: string; buildings: StaticBuilding[]; points: { id: number; kind: string; x: number; z: number; baseY: number }[]; players: PlayerInfo[]; terrain: Float32Array; bridges: Bridge[] }
export interface BDirty { id: number; alive: Uint8Array; dmg: Uint8Array }
export interface AiInfo { pid: number; diff: string; phase: string; target: string; tasks: number }
export interface Snap {
  m: 'snap'; time: number; tick: number; speed: number; paused: boolean; stepMs: number; stepsPerSec: number;
  units: Float32Array; wrecks: Float32Array; projs: Float32Array; binfo: Float32Array; bdirty: BDirty[]; points: Float32Array;
  players: PlayerInfo[]; markers: Marker[]; chat: { t: number; owner: number; team: number; text: string }[];
  fog?: Uint8Array; fogN: number; events: GameEvent[]; newB: StaticBuilding[]; terrain?: Float32Array; terrainRect?: number[]; winner: number; ai: AiInfo[]; queues: { id: number; q: { kind: UnitKind; t: number }[] }[]; research: { id: number; r: string; t: number }[]; mission?: MissionInfo; down: number[]; counts: { hash: number; proj: number; pending: number };
  zones: { kind: string; team: number; x: number; z: number; r: number; until: number }[];
  koth?: { team: number; left: number };
}
export interface SavedReply { m: 'saved'; data: Uint8Array; time: number }
export interface ReplayReply { m: 'replay'; data: Uint8Array }
export type Reply = InitReply | Snap | SavedReply | ReplayReply | Report | { m: 'error'; text: string };
