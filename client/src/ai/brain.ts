import { DEFENSES, HERO, UNIT_REQUIRES, canBuildWith, isAir, isHero, isInf, isLabor, type AiDef, type BuildingType, type Difficulty, type UnitKind } from '../sim/config';
import { buildRequires, incomeBuilding, localBuilding, localUnit, unitAllowed } from '../sim/factions';
import { carryCap, firePort } from '../sim/world/transport';
import { pickLock, treeOf } from '../sim/world/general';
import { BOLT, boltCost, boltable, habit, recoverCost, recoverable, tandemCapable, type BoltKind } from '../sim/habits';
import { checkPlacement, inSight } from '../sim/placement';
import { locks } from '../sim/abilities';
import type { Building, CapturePoint, Unit } from '../sim/entities';
import { canEnter } from '../sim/movement';
import { damaged } from '../sim/buildings';
import { planned } from '../sim/world/construction';
import type { Ticker, World } from '../sim/world';

interface Board { ready: Map<number, number>; launchAt: number; handled: Set<number> }
type Task = { type: 'capture'; pt: CapturePoint } | { type: 'garrison'; b: Building } | { type: 'repair' } | { type: 'defend'; until: number; x: number; z: number } | { type: 'scout'; until: number } | { type: 'ferry'; x: number; z: number; until: number } | { type: 'board'; apc: Unit; until: number };

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

type Anchor = 'depot' | 'outpost' | 'front' | 'expand' | 'stage';
type Step = { t: BuildingType; army: number; air?: boolean; at?: Anchor };
const PLANS: Record<Difficulty, Step[]> = {
  easy: [{ t: 'barracks', army: 0 }, { t: 'supplycenter', army: 0 }, { t: 'factory', army: 4 }, { t: 'helipad', army: 14 }],
  medium: [{ t: 'barracks', army: 0 }, { t: 'supplycenter', army: 0 }, { t: 'factory', army: 4 }, { t: 'dropzone', army: 6 }, { t: 'tunnel', army: 6, at: 'front' }, { t: 'supplycenter', army: 7, at: 'depot' }, { t: 'market', army: 8 }, { t: 'helipad', army: 10 }, { t: 'turret', army: 10, at: 'outpost' }, { t: 'tunnel', army: 11, at: 'front' }, { t: 'barracks', army: 12, at: 'expand' }, { t: 'turret', army: 12 }, { t: 'techlab', army: 14 }, { t: 'flak', army: 16, air: true }, { t: 'factory', army: 16 }, { t: 'supplycenter', army: 16, at: 'depot' }, { t: 'emplacement', army: 18 }, { t: 'tunnel', army: 18, at: 'front' }],
  hard: [{ t: 'barracks', army: 0 }, { t: 'supplycenter', army: 0 }, { t: 'factory', army: 3 }, { t: 'tunnel', army: 4, at: 'front' }, { t: 'dropzone', army: 5 }, { t: 'supplycenter', army: 6, at: 'depot' }, { t: 'market', army: 6 }, { t: 'helipad', army: 8 }, { t: 'tunnel', army: 9, at: 'front' }, { t: 'turret', army: 9 }, { t: 'barracks', army: 10, at: 'expand' }, { t: 'techlab', army: 10 }, { t: 'turret', army: 10, at: 'outpost' }, { t: 'flak', army: 11, air: true }, { t: 'radar', army: 12 }, { t: 'market', army: 12 }, { t: 'supplycenter', army: 12, at: 'depot' }, { t: 'factory', army: 13, at: 'expand' }, { t: 'emplacement', army: 14 }, { t: 'tunnel', army: 14, at: 'front' }, { t: 'turret', army: 16, at: 'outpost' }, { t: 'supplycenter', army: 18, at: 'depot' }, { t: 'turret', army: 24 }],
};

const HABIT_PLAN: Record<string, Step[]> = {
  aegis: [{ t: 'uplink', army: 7 }, { t: 'recoverybay', army: 9 }],
  dominion: [{ t: 'speaker', army: 6 }, { t: 'farm', army: 7 }, { t: 'speaker', army: 12, at: 'outpost' }, { t: 'farm', army: 15 }],
  militia: [{ t: 'tunnel', army: 2, at: 'front' }, { t: 'cache', army: 5, at: 'front' }, { t: 'tunnel', army: 7, at: 'stage' }, { t: 'cache', army: 9, at: 'outpost' }, { t: 'tunnel', army: 10, at: 'outpost' }, { t: 'cache', army: 14, at: 'front' }, { t: 'tunnel', army: 16, at: 'stage' }],
};

export interface Profile { name: string; strike: number; ratio: number; research: number; wt: Partial<Record<UnitKind, number>>; plan: Step[] }
export const PROFILES: Profile[] = [
  { name: 'balanced', strike: 1, ratio: 1, research: 1, wt: {}, plan: [] },
  { name: 'rush', strike: 0.7, ratio: 0.85, research: 0.5, wt: { squad: 0.15, jeep: 0.12, rpg: 0.05, apc: 0.06 }, plan: [{ t: 'barracks', army: 4 }] },
  { name: 'turtle', strike: 1.3, ratio: 1.15, research: 1.3, wt: { howitzer: 0.25, aa: 0.04 }, plan: [{ t: 'turret', army: 3 }, { t: 'turret', army: 6 }, { t: 'techlab', army: 7 }, { t: 'emplacement', army: 10 }, { t: 'market', army: 14 }] },
  { name: 'air', strike: 1, ratio: 1, research: 1, wt: { heli: 0.3, aa: 0.04 }, plan: [{ t: 'helipad', army: 5 }, { t: 'helipad', army: 14 }] },
  { name: 'tech', strike: 1.15, ratio: 1, research: 1.6, wt: { howitzer: 0.1, sniper: 0.1, tank: 0.1 }, plan: [{ t: 'techlab', army: 5 }, { t: 'radar', army: 8 }, { t: 'market', army: 10 }] },
];
const LATE: UnitKind[] = ['ironside', 'hunter'];
const CAP: Partial<Record<BuildingType, number>> = { recoverybay: 1, techlab: 1, radar: 1, uplink: 1, speaker: 2, helipad: 2, emplacement: 2, cache: 3 };
const RESEARCH: Record<Difficulty, string[]> = {
  easy: ['hardened', 'supplylines', 'plating'],
  medium: ['supplylines', 'trade', 'fiveyear', 'smuggler', 'hardened', 'nationalism', 'triage', 'plating', 'overdrive', 'optics'],
  hard: ['supplylines', 'trade', 'fiveyear', 'smuggler', 'salvage', 'hardened', 'nationalism', 'triage', 'plating', 'overdrive', 'rangefinders', 'optics', 'composite', 'massprod', 'fieldrepair', 'convoys'],
};

const AI_QUEUE = 5;

export class AIPlayer implements Ticker {
  def: AiDef; acc = 0; tasks = new Map<number, Task>(); prof: Profile; plan: Step[];
  mode: 'gather' | 'attack' = 'gather'; target: { x: number; z: number; label: string } | null = null;
  startPower = 0; overrideUntil = 0; defendUntil = 0; homeUntil = 0; last = { x: 0, z: 0 };
  readyAt = -1; lastMarker = new Set<number>(); reserve = 0; retargetAt = 0; seen: Record<number, { k: UnitKind; t: number }> = {}; said: Record<string, number> = {}; scoutAt = 0; launchedAt = 0;
  constructor(private w: World, public pid: number, public diff: Difficulty, private board: Board) {
    this.def = w.cfg.ai[diff]; this.acc = w.rng.range(0, 1);
    this.prof = w.rng.pick(PROFILES); this.plan = [...PLANS[diff], ...this.prof.plan, ...(diff === 'easy' ? [] : HABIT_PLAN[w.players[pid].faction] ?? [])].sort((a, b) => a.army - b.army);
  }

  get phase() { return `${this.prof.name} ${this.mode}`; }
  get me() { return this.w.players[this.pid]; }
  private say(text: string) { if ((this.said[text] ?? -1e9) + 20 > this.w.time) return; this.said[text] = this.w.time; this.w.say(this.pid, text); }
  update(dt: number) {
    this.acc += dt; this.def = this.w.cfg.ai[this.diff];
    if (this.acc < this.def.think || this.me.defeated) return;
    this.acc = 0;
    if (this.w.rng.next() < this.def.sloppy) return;
    const all = this.w.units.filter((u) => u.owner === this.pid && u.alive), own = all.filter((u) => !isLabor(u.kind) && !u.ride && !u.locked);
    for (const [id, t] of this.tasks) if (!own.some((u) => u.id === id) || (t.type === 'scout' && t.until < this.w.time)) this.tasks.delete(id);
    const enemies = this.known();
    for (const e of enemies) this.seen[e.id] = { k: e.kind, t: this.w.time };
    const live = new Set(this.w.units.map((u) => u.id));
    for (const [id, s] of Object.entries(this.seen)) if (s.t < this.w.time - 150 || !live.has(+id)) delete this.seen[+id];
    this.buildTask(own.length, enemies);
    this.hero(own);
    this.research(own);
    this.spend(own, enemies, all);
    this.labor(all);
    this.captureTask(own);
    this.defend(own, enemies);
    this.garrisonTask(own);
    this.ambush(enemies);
    this.tunnelManeuver(own);
    this.repairTask(own);
    this.scout(own);
    this.strike(own, enemies);
    this.transport(own);
    this.deployTask(own);
    if (this.def.powers) this.powers(enemies, own);
    if (this.diff !== 'easy') this.habits(all);
  }

  private local(t: BuildingType) { return localBuilding(this.me.faction, t, !this.w.skirmish); }
  private localU(k: UnitKind) { return localUnit(this.me.faction, k); }
  private tunnels() { return this.w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead); }

  private labor(all: Unit[]) {
    const w = this.w; if (this.localU('truck') !== 'worker') return;
    const ws = all.filter((u) => u.kind === 'worker' && !u.ride), tuns = this.diff === 'easy' ? [] : this.tunnels();
    let need = (this.diff === 'easy' ? 1 : 2) - ws.filter((u) => u.order.type === 'build').length;
    for (const u of ws.filter((x) => x.order.type === 'idle' || x.order.type === 'garrison').sort((a, b) => (b.garrison ? 1 : 0) - (a.garrison ? 1 : 0))) {
      if (need-- > 0) { const t = !u.garrison && u.order.type === 'idle' && tuns.find((b) => dist(u, { x: b.cx, z: b.cz }) < 60 && canEnter(u, b, w)); if (t) w.orderGarrison([u], t); continue; }
      if (u.garrison || u.order.type === 'garrison') w.orderMove([u], u.x, u.z);
      u.order.type = 'harvest';
    }
  }

  private habits(all: Unit[]) {
    const w = this.w, me = this.me, hq = w.buildings.find((b) => b.owner === this.pid && b.type === 'hq' && !b.dead); if (!hq) return;
    const idle = all.filter((u) => canBuildWith(u.kind) && u.order.type === 'idle' && !u.garrison), home = { x: hq.cx, z: hq.cz };
    if (idle.length && habit(w, this.pid, 'aegis')) {
      const wr = w.wrecks.find((x) => x.owner === this.pid && x.recover === 0 && recoverable(w, x) && dist(x, home) < 120 && me.money >= recoverCost(w, x) + 150);
      if (wr) { w.recover([idle.shift()!], wr.id); }
    }
    if (idle.length && habit(w, this.pid, 'dominion') && me.money >= 700 && w.buildings.filter((b) => b.owner === this.pid && b.type === 'bunker' && !b.dead).length < 5) {
      const rubble = w.buildings.find((b) => b.collapsed && !b.forted && dist({ x: b.cx, z: b.cz }, home) < 90);
      if (rubble) w.fortRubble(this.pid, rubble.id, [idle[0].id]);
    }
    if (habit(w, this.pid, 'militia')) {
      const rpgs = all.filter((u) => !u.tandem && tandemCapable(w, u) && u.target && 'armor' in u.target && u.target.armor === 'veh' && w.rng.next() < 0.3);
      if (rpgs.length) w.loadTandem(this.pid, rpgs);
      for (const k of ['armor', 'rockets', 'turbo'] as BoltKind[]) {
        if (me.scrap < boltCost(w, k)) break;
        const v = all.filter((u) => boltable(w, u) && !(u.bolts & BOLT[k])).sort((a, b) => w.cfg.units[b.kind].cost - w.cfg.units[a.kind].cost)[0];
        if (v) w.bolt(this.pid, [v], k);
      }
    }
  }

  private behind(own: Unit[]) { let foe = 0; for (const s of Object.values(this.seen)) foe += this.w.cfg.units[s.k].cost; return foe > this.power(own) * 1.1; }

  private enqueue(kind: UnitKind) { return this.w.queueUnit(this.pid, kind, -1, AI_QUEUE); }

  private hero(own: Unit[]) {
    const w = this.w, me = this.me, k = HERO[me.faction];
    if (this.diff === 'easy' || !k || w.heroLock(this.pid) || (this.diff === 'medium' && (me.heroLost > 0 || w.time < 360))) return;
    const cost = w.unitCost(this.pid, k);
    if (me.money >= cost) this.enqueue(k);
    else if (own.length >= 10 && !(this.homeUntil > w.time) && !this.behind(own)) this.reserve = Math.max(this.reserve, cost);
  }

  private research(own: Unit[]) {
    const w = this.w, army = own.length, me = this.me, easy = this.diff === 'easy', hard = this.diff === 'hard', r = this.prof.research;
    if (easy ? w.rng.next() > 0.12 : army < (hard ? 6 : 10) / r || w.time < (hard ? 90 : 240) / r) return;
    const ids = [...me.upgrades, ...w.buildings.filter((b) => b.owner === this.pid && b.research && !b.dead).map((b) => b.research!.id)];
    if (ids.reduce((s, id) => s + w.cfg.upgrades[id].cost, 0) > me.spent * (hard ? 0.12 : 0.07) * Math.min(1.3, r)) return;
    if (!easy && this.behind(own)) return;
    const reserve = (easy ? 900 : hard ? 250 : 500) / r + (this.homeUntil > w.time ? 800 : 0) + this.reserve;
    for (const id of RESEARCH[this.diff]) {
      const lock = w.researchLock(this.pid, id), cost = w.cfg.upgrades[id].cost;
      if (lock && !lock.startsWith('Need')) continue;
      if (me.money - cost >= reserve) w.research(this.pid, id);
      else if (!easy && !this.reserve && !(this.homeUntil > w.time) && army >= (hard ? 10 : 14) / r) this.reserve = cost;
      return;
    }
  }

  private scout(own: Unit[]) {
    const w = this.w; if (this.diff !== 'hard' || w.time < this.scoutAt) return;
    this.scoutAt = w.time + 90;
    if (Object.keys(this.seen).length >= 6) return;
    const f = this.enemyBases().sort((a, b) => dist({ x: a.baseX, z: a.baseZ }, { x: this.me.baseX, z: this.me.baseZ }) - dist({ x: b.baseX, z: b.baseZ }, { x: this.me.baseX, z: this.me.baseZ }))[0]; if (!f) return;
    for (const k of ['reveal', 'drone', 'scan'] as const) if (w.canPower(this.pid, k) && w.usePower(this.pid, k, f.baseX, f.baseZ)) return;
    const u = own.filter((x) => (x.kind === 'jeep' || x.kind === 'squad') && !this.tasks.has(x.id) && !x.garrison).sort((a, b) => (b.kind === 'jeep' ? 1 : 0) - (a.kind === 'jeep' ? 1 : 0))[0];
    if (u) { this.tasks.set(u.id, { type: 'scout', until: w.time + 50 }); w.orderMove([u], f.baseX, f.baseZ, false); }
  }

  private deployTask(own: Unit[]) {
    if (this.diff === 'easy') return;
    const hs = own.filter((u) => u.kind === 'howitzer' && u.deployT < 0 && !u.garrison && (u.order.type === 'idle' || (this.mode === 'attack' && !this.tasks.has(u.id) && this.inRange(u))));
    if (hs.length) this.w.toggleDeploy(hs);
    const jv = own.filter((u) => u.deployT < 0 && locks(this.w, u) && !u.garrison && !u.ride && u.target && 'armor' in u.target && u.target.armor !== 'inf' && this.w.rng.next() < 0.3);
    if (jv.length) this.w.toggleDeploy(jv);
  }

  private inRange(u: Unit) {
    const w = this.w, d = w.def(this.pid, u.kind), R = d.range * (1 + w.cfg.abilities.deploy.range) * 0.9, t = this.me.team, ok = (x: number, z: number) => { const r = Math.hypot(x - u.x, z - u.z); return r < R && r > d.minRange + 4; };
    return w.units.some((e) => e.alive && e.team !== t && !e.garrison && ok(e.x, e.z) && w.visible(t, e.x, e.z)) || w.buildings.some((b) => b.owner >= 0 && b.team !== t && !b.dead && ok(b.cx, b.cz) && w.visible(t, b.cx, b.cz));
  }

  private known(): Unit[] {
    const w = this.w, t = this.me.team;
    return w.units.filter((u) => u.alive && u.team !== t && !u.garrison && w.visible(t, u.x, u.z));
  }
  private power(us: Unit[]) { let s = 0; for (const u of us) s += this.w.cfg.units[u.kind].cost * (u.hp / u.maxHp); return s; }
  private braced(u: Unit) {
    const w = this.w, A = w.cfg.abilities;
    return u.deployT >= 0 && locks(w, u) && (u.lockT > 0 || !!u.target || w.time - u.firedT < 5 || u.deployT < A.deploy.setup + A.lock.time + 1);
  }
  private go(us: Unit[], x: number, z: number, attack = true) {
    const todo = us.filter((u) => !this.braced(u)).filter((u) => (u.order.type === 'idle' && !(u.deployT >= 0 && Math.hypot(u.x - x, u.z - z) < 16)) || Math.hypot(u.order.x - x, u.order.z - z) > 6);
    if (todo.length) this.w.orderMove(todo, x, z, attack);
  }
  private enemyBases() { return this.w.players.filter((p) => p.team !== this.me.team && !p.defeated); }

  private spend(own: Unit[], enemies: Unit[], all: Unit[]) {
    const w = this.w, c = w.cfg.units, me = this.me;
    if (w.time < this.def.firstWave && own.length >= this.def.minStrike * 1.5) return;
    const wt: Record<UnitKind, number> = { squad: 0.3, rpg: 0.12, tank: this.diff === 'hard' ? 0.4 : 0.28, heli: 0.14, howitzer: 0.1, builder: 0, truck: 0, jeep: 0.05, aa: 0, sniper: 0.05, titan: 0, dragon: 0, phantom: 0, apc: 0, medic: 0, ironside: 0, hunter: 0, vbied: 0, worker: 0, chinook: 0, bomber: 0 };
    if (this.def.counterBuild) {
      const n = { squad: 0, rpg: 0, tank: 0, heli: 0, howitzer: 0, builder: 0, truck: 0, jeep: 0, aa: 0, sniper: 0, titan: 0, dragon: 0, phantom: 0, apc: 0, medic: 0, ironside: 0, hunter: 0, vbied: 0, worker: 0, chinook: 0, bomber: 0 } as Record<UnitKind, number>;
      if (this.diff === 'hard') for (const s of Object.values(this.seen)) n[s.k]++; else for (const e of enemies) n[e.kind]++;
      n.tank += 3 * (n.titan + n.dragon); n.squad += 3 * n.phantom;
      const tot = Object.values(n).reduce((a, b) => a + b, 0) || 1;
      wt.heli += 0.4 * n.tank / tot; wt.squad += 0.4 * n.heli / tot; wt.aa += 0.6 * n.heli / tot;
      wt.tank += 0.3 * n.squad / tot; wt.rpg += 0.5 * n.tank / tot; wt.sniper += 0.5 * (n.squad + n.rpg + n.sniper) / tot;
      wt.howitzer += 0.2 * (w.buildings.filter((b) => b.garrison.length && b.gTeam !== me.team).length > 0 ? 1 : 0.2);
      wt.hunter += 0.5 * (n.tank + n.heli) / tot;
    }
    const inf = own.filter((u) => isInf(u.kind) && u.kind !== 'medic').length, nOf = (k: UnitKind) => own.filter((u) => u.kind === k).length;
    const wantApc = this.diff !== 'easy' && inf >= 5 && nOf('apc') < Math.min(this.diff === 'hard' ? 2 : 1, inf / 5); if (wantApc) wt.apc = 0.07;
    if (this.diff !== 'easy' && nOf('tank') >= 3 && nOf('ironside') < 4) wt.ironside += 0.1;
    if (nOf('hunter') >= 6) wt.hunter = 0;
    if (this.diff !== 'easy' && nOf('vbied') < 2 && w.buildings.some((b) => b.garrison.length && b.gTeam !== me.team)) wt.vbied += 0.04;
    if (inf >= 5 && nOf('medic') < Math.min(3, inf / 8)) wt.medic = 0.08;
    if (this.diff !== 'easy' && inf >= 6 && nOf('chinook') < (this.diff === 'hard' ? 2 : 1)) wt.chinook = 0.12;
    for (const [k, v] of Object.entries(this.prof.wt)) wt[k as UnitKind] += v;
    if (!wantApc) wt.apc = 0;
    if (enemies.length < 3 && own.length > 14) { wt.tank += 0.4; wt.howitzer += 0.25; wt.squad = 0.1; }
    for (const k of Object.keys(wt) as UnitKind[]) if (!this.available(k)) wt[k] = 0;
    const squads = own.filter((u) => u.kind === 'squad').length;
    const have = (k: UnitKind) => all.filter((u) => u.kind === k).length + w.buildings.reduce((n, b) => n + (b.owner === this.pid ? b.queue.filter((q) => q.kind === k).length : 0), 0);
    const centers = w.buildings.filter((b) => b.owner === this.pid && b.type === 'supplycenter' && b.done && !b.dead).length;
    const trucks = this.diff === 'easy' ? 1 : Math.min(this.diff === 'hard' ? 5 : 4, Math.max(2, centers * 2));
    const bk = this.localU('builder'), tk = this.localU('truck'), wantB = this.diff !== 'easy' && own.length >= 8 ? 2 : 1, wantT = Math.min(trucks, 1 + Math.floor(own.length / 4));
    if (bk === tk) { if (have(bk) < wantB + Math.ceil(wantT * 0.8 / w.cfg.supply.workerLoad) && me.money >= c[bk].cost + 50 && this.enqueue(bk)) return; }
    else {
      if (have(bk) < wantB && this.enqueue(bk)) return;
      if (have(tk) < wantT && me.money >= c[tk].cost + 50 && this.enqueue(tk)) return;
    }
    const reserve = this.reserve;
    if (wt.chinook > 0 && !have('chinook') && me.money >= c.chinook.cost + reserve && this.enqueue('chinook')) return;
    const late = LATE.filter((k) => wt[k] > 0).sort((x, y) => wt[y] - wt[x])[0];
    if (late && this.diff !== 'easy') { if (me.money < c[late].cost + reserve) return; if (this.enqueue(late)) return; }
    const batch = this.diff === 'easy' ? 1 : 2;
    for (let n = 0; n < batch; n++) {
      let kind: UnitKind;
      if (squads + n < 2 + this.def.captureSquads) kind = 'squad';
      else if (!this.def.counterBuild && w.rng.next() < 0.5) kind = w.rng.pick(['squad', 'tank', 'squad', 'heli'] as UnitKind[]);
      else { let r = w.rng.next() * Object.values(wt).reduce((a, b) => a + b, 0); kind = 'squad'; for (const k of Object.keys(wt) as UnitKind[]) { r -= wt[k]; if (r <= 0) { kind = k; break; } } }
      if (kind === 'squad' && squads + n >= (own.length + 2) * 0.4) kind = w.rng.pick(['tank', 'tank', 'howitzer', 'heli'] as UnitKind[]);
      if (me.money - reserve < c[kind].cost) { if (kind !== 'squad' && me.money - reserve >= c.squad.cost && w.rng.next() < (this.diff === 'hard' ? 0.08 : 0.3)) kind = 'squad'; else break; }
      if (!this.enqueue(kind)) { if (!this.enqueue('squad')) break; }
    }
  }

  private available(k: UnitKind) { const req = UNIT_REQUIRES[k]; return unitAllowed(this.me.faction, k) && (!req || this.w.has(this.pid, req)) && this.w.cfg.units[k].producedBy.some((t) => this.w.has(this.pid, t)); }

  private buildTask(army: number, enemies: Unit[]) {
    const w = this.w, me = this.me, c = w.cfg.buildings, hard = this.diff === 'hard';
    const mine = w.buildings.filter((b) => b.owner === this.pid && !b.dead);
    const count = (t: BuildingType) => mine.filter((b) => b.type === t).length;
    const hq = mine.find((b) => b.type === 'hq'); this.reserve = 0; if (!hq) return;
    const hurt = mine.find((b) => b.done && damaged(b)), idle = w.units.filter((u) => u.alive && u.owner === this.pid && canBuildWith(u.kind) && u.order.type === 'idle' && !u.ride);
    const orphan = mine.find((b) => !b.done && !w.units.some((u) => u.owner === this.pid && u.alive && u.order.type === 'build' && (u.order.building === b || planned(u, b))));
    if (orphan) w.orderBuild(w.pickBuilders(this.pid, [], orphan.cx, orphan.cz), orphan);
    else if (hurt && idle.length) w.orderBuild(idle.slice(0, 2), hurt);
    const plan = this.plan, airThreat = enemies.some((e) => isAir(e.kind)), trade = incomeBuilding(me.faction, !w.skirmish);
    const have: Record<string, number> = {}; let next: BuildingType | null = null, idx = 0, anchor: { x: number; z: number; id?: number } | undefined;
    for (let i = 0; i < plan.length; i++) {
      const s = plan[i], t = s.t === 'market' ? trade : this.local(s.t); if ((s.air && !airThreat) || !t || count(t) >= (CAP[t] ?? 99)) continue;
      const at = s.at && this.anchorFor(s.at, mine, hq); if (s.at && !at) continue;
      have[t] = (have[t] ?? 0) + 1; if (count(t) < have[t]) { if (army >= s.army) { next = t; idx = i; anchor = at || undefined; } break; }
    }
    const ec = this.econ(mine, hq, count);
    if (ec && (!next || ec.urgent)) { next = ec.t; anchor = ec.at; idx = ec.t === 'supplycenter' ? 0 : plan.length; }
    if (!next && me.money >= 1200) {
      idx = plan.length;
      const expandSpot = this.diff !== 'easy' ? this.anchorFor('expand', mine, hq) : undefined;
      if (count('factory') < (this.diff === 'easy' ? 1 : 3)) { next = 'factory'; anchor = expandSpot; }
      else if (count('barracks') < (this.diff === 'easy' ? 1 : 3)) { next = 'barracks'; anchor = expandSpot; }
      else if (this.diff !== 'easy' && count(trade) < (hard ? 5 : 3)) next = trade;
    }
    if (!next) return;
    if (!w.canConstruct(this.pid, next)) return;
    const reqs = (t: BuildingType) => buildRequires(me.faction, t, !w.skirmish);
    const blocker = (t: BuildingType): BuildingType => { const r = reqs(t).find((x) => !mine.some((b) => b.type === x)); return r ? blocker(r) : t; };
    if (reqs(next).some((r) => !w.has(this.pid, r))) { const b = blocker(next); if (b === next || !w.canConstruct(this.pid, b)) return; next = b; }
    const underway = mine.filter((b) => !b.done).length;
    if (underway >= (hard ? 2 : 1) && next !== 'barracks' && next !== 'supplycenter') return;
    const def = c[next]; this.reserve = me.money >= def.cost * 0.6 ? Math.min(def.cost, 500) : 0;
    const extra = idx >= 3;
    if (me.money < def.cost + (extra ? 300 : 0) || (underway && me.money < def.cost + 200)) return;
    const env = w.buildEnv(), mid = w.size / 2;
    const dep = anchor ?? (next === 'supplycenter' ? w.points.filter((p) => p.kind === 'supply' && Math.hypot(p.x - hq.cx, p.z - hq.cz) < 50).sort((a, b) => Math.hypot(a.x - hq.cx, a.z - hq.cz) - Math.hypot(b.x - hq.cx, b.z - hq.cz))[0] : undefined);
    const ax = dep?.x ?? hq.cx, az = dep?.z ?? hq.cz;
    const rear = next === 'market' || next === 'dropzone' || next === 'techlab' || next === 'farm' || next === 'recoverybay' || next === 'uplink';
    const isDef = DEFENSES.includes(next) || next === 'flak' || next === 'emplacement';
    const r0 = dep ? 12 : isDef ? 22 : rear ? 18 : 16;
    const base = Math.atan2(mid - az, mid - ax) + (rear ? Math.PI : 0);
    const minClear = Math.max(def.w, def.d) + 5;
    let unseen: { x: number; z: number } | null = null;
    for (const spaced of [true, false]) {
      for (let r = r0; r <= 48; r += 5) for (let k = 0; k < 16; k++) {
        const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4 + w.rng.range(-0.1, 0.1);
        const px = ax + Math.cos(a) * r, pz = az + Math.sin(a) * r;
        if (spaced && mine.some((b) => Math.hypot(px - b.cx, pz - b.cz) < Math.max(b.w, b.d) + minClear)) continue;
        const pr = checkPlacement(env, def.w, def.d, px, pz); if (!pr.ok) continue;
        if (!inSight((x, z) => w.visible(me.team, x, z), pr.cx, pr.cz, def.w, def.d)) { unseen ??= { x: pr.cx, z: pr.cz }; continue; }
        if (w.placeBuilding(this.pid, next, px, pz) && anchor?.id !== undefined) this.tried.set(anchor.id, w.time); return;
      }
    }
    const scout = unseen && w.pickBuilders(this.pid, [], unseen.x, unseen.z)[0];
    if (scout && scout.order.type !== 'move') w.orderMove([scout], unseen!.x, unseen!.z);
  }

  // Payback-driven: expand to fresh depots first, then buy passive income (markets/farms, drop zones) once hauling can't keep up with the clock.
  private econ(mine: Building[], hq: Building, count: (t: BuildingType) => number): { t: BuildingType; at?: { x: number; z: number; id?: number }; urgent: boolean } | null {
    const w = this.w, me = this.me, hard = this.diff === 'hard'; if (this.diff === 'easy') return null;
    const home = { x: hq.cx, z: hq.cz }, homeStock = w.points.filter((p) => p.kind === 'supply' && dist(p, home) < 60).reduce((s, p) => s + p.stock, 0);
    if ((homeStock < 7000 || w.time > (hard ? 150 : 260)) && count('supplycenter') < (hard ? 5 : 3)) { const at = this.anchorFor('depot', mine, hq); if (at) return { t: 'supplycenter', at, urgent: homeStock < 4000 }; }
    const want = (hard ? 30 : 20) + w.time / (hard ? 7 : 10); if (me.income >= want || w.time < (hard ? 150 : 300)) return null;
    const trade = incomeBuilding(me.faction, !w.skirmish), drop = this.local('dropzone'), bonus = me.eff.marketIncome;
    const pay = (t: BuildingType) => w.cfg.buildings[t].cost / Math.max(0.5, (t === 'farm' ? w.cfg.fx.farm.max * 0.6 : w.cfg.buildings[t].income ?? 0) + (t === trade && t !== 'dropzone' ? bonus : 0));
    const opts = ([[trade, hard ? 8 : 5], [drop, hard ? 3 : 2]] as [BuildingType | null, number][]).filter(([t, cap]) => t && count(t) < cap && w.canConstruct(this.pid, t)).map(([t]) => t!).sort((a, b) => pay(a) - pay(b));
    return opts[0] ? { t: opts[0], urgent: me.income < want * 0.6 } : null;
  }

  private tried = new Map<number, number>();
  private anchorFor(at: Anchor, mine: Building[], hq: Building): { x: number; z: number; id?: number } | undefined {
    const w = this.w, me = this.me, team = me.team, near = (b: { cx: number; cz: number }, p: { x: number; z: number }, r: number) => Math.hypot(b.cx - p.x, b.cz - p.z) < r;
    const foeD = (p: { x: number; z: number }) => Math.min(...this.enemyBases().map((f) => Math.hypot(p.x - f.baseX, p.z - f.baseZ)), 1e9), homeD = (p: { x: number; z: number }) => Math.hypot(p.x - hq.cx, p.z - hq.cz);
    if (at === 'depot') {
      const centers = mine.filter((b) => b.type === 'supplycenter');
      const foes = this.known();
      return w.points.filter((p) => p.kind === 'supply' && p.stock > 1000 && !centers.some((b) => near(b, p, 46)) && homeD(p) < 220 && homeD(p) <= foeD(p) * 1.15 && (this.tried.get(p.id) ?? -1e9) + 150 < w.time && !foes.some((e) => dist(e, p) < 70)).sort((a, b) => homeD(a) - homeD(b))[0];
    }
    const defs = mine.filter((b) => DEFENSES.includes(b.type) || b.type === 'flak');
    if (at === 'outpost') {
      const c = mine.filter((b) => b.type === 'supplycenter' && b.done && homeD({ x: b.cx, z: b.cz }) > 45 && !defs.some((d) => near(d, { x: b.cx, z: b.cz }, 30)));
      const b = c.sort((a, b2) => foeD({ x: a.cx, z: a.cz }) - foeD({ x: b2.cx, z: b2.cz }))[0]; return b && { x: b.cx, z: b.cz };
    }
    if (at === 'expand') {
      const exp = mine.filter((b) => b.type === 'supplycenter' && b.done && homeD({ x: b.cx, z: b.cz }) > 45);
      const b = exp.sort((a, b2) => foeD({ x: a.cx, z: a.cz }) - foeD({ x: b2.cx, z: b2.cz }))[0];
      return b ? { x: b.cx, z: b.cz } : undefined;
    }
    const tun = mine.filter((b) => b.type === 'tunnel');
    if (at === 'stage') { if (!this.target || !tun.length) return undefined; const st = this.stage(this.target); return tun.some((b) => near(b, st, 40)) ? undefined : st; }
    if (!tun.length) return { x: hq.cx, z: hq.cz };
    const spots = w.points.filter((p) => p.kind !== 'supply' && p.owner === team && p.ownerPlayer === this.pid && !tun.some((b) => near(b, p, 30))).sort((a, b) => foeD(a) - foeD(b));
    if (spots[0]) return spots[0];
    const foe = this.enemyBases().sort((a, b) => homeD({ x: a.baseX, z: a.baseZ }) - homeD({ x: b.baseX, z: b.baseZ }))[0];
    if (!foe) return undefined;
    const fx = hq.cx + (foe.baseX - hq.cx) * 0.45, fz = hq.cz + (foe.baseZ - hq.cz) * 0.45;
    if (!tun.some((b) => near(b, { x: fx, z: fz }, 38))) return { x: fx, z: fz };
    return undefined;
  }

  private captureTask(own: Unit[]) {
    const w = this.w, me = this.me, team = me.team;
    for (const [id, t] of this.tasks) if (t.type === 'capture' && t.pt.owner === team) this.tasks.delete(id);
    const free = own.filter((u) => (u.kind === 'squad' || u.kind === 'jeep') && !this.tasks.has(u.id) && !u.garrison);
    const squadsAll = own.filter((u) => u.kind === 'squad' || u.kind === 'jeep').length;
    let capUsed = [...this.tasks.values()].filter((t) => t.type === 'capture').length;
    const capMax = Math.max(2, Math.floor(squadsAll * 0.45));
    const foes = this.enemyBases();
    const cand = w.points.filter((p) => p.kind !== 'supply' && p.owner !== team).sort((a, b) => dist(a, { x: me.baseX, z: me.baseZ }) - dist(b, { x: me.baseX, z: me.baseZ }));
    for (const p of cand) {
      const ownDist = Math.hypot(p.x - me.baseX, p.z - me.baseZ);
      const foeDist = Math.min(...foes.map((f) => Math.hypot(p.x - f.baseX, p.z - f.baseZ)), 1e9);
      if (ownDist > foeDist * 1.15 && p.owner < 0 && w.time < 150) continue;
      const assigned = [...this.tasks.entries()].filter(([, t]) => t.type === 'capture' && t.pt === p).length;
      let need = this.def.captureSquads - assigned;
      while (need-- > 0 && free.length && capUsed < capMax) {
        capUsed++;
        free.sort((a, b) => dist(a, p) - dist(b, p));
        const u = free.shift()!; this.tasks.set(u.id, { type: 'capture', pt: p });
        w.orderMove([u], p.x, p.z, true);
        if (assigned === 0 && need === this.def.captureSquads - 1 && this.def.markers) this.say(`Taking the ${p.kind === 'rig' ? 'oil rig' : 'depot'}`);
      }
    }
    for (const [id, t] of this.tasks) if (t.type === 'capture') {
      const u = own.find((x) => x.id === id); if (u && u.order.type === 'idle' && dist(u, t.pt) > 8) w.orderMove([u], t.pt.x, t.pt.z, true);
    }
  }

  private defend(own: Unit[], enemies: Unit[]) {
    const w = this.w, me = this.me;
    const assets: { x: number; z: number }[] = [{ x: me.baseX, z: me.baseZ }, ...w.points.filter((p) => p.owner === me.team && p.ownerPlayer === this.pid)];
    let threat: { x: number; z: number; n: number; home: boolean } | null = null;
    for (const a of assets) {
      const near = enemies.filter((e) => dist(e, a) < 42);
      if (near.length && (!threat || near.length > threat.n)) threat = { x: near[0].x, z: near[0].z, n: near.length, home: a === assets[0] };
    }
    if (!threat) { if (w.time > this.defendUntil) for (const [id, t] of this.tasks) if (t.type === 'defend') this.tasks.delete(id); return; }
    this.defendUntil = w.time + 10; if (threat.home) this.homeUntil = w.time + 10;
    let defenders = own.filter((u) => !this.tasks.has(u.id) || this.tasks.get(u.id)!.type === 'defend').filter((u) => dist(u, threat!) < 130 && u.hp > u.maxHp * 0.25);
    if (!threat.home) defenders = defenders.sort((a, b) => dist(a, threat!) - dist(b, threat!)).slice(0, 2 + 2 * threat.n);
    if (!defenders.length) return;
    for (const u of defenders) this.tasks.set(u.id, { type: 'defend', until: this.defendUntil, x: threat.x, z: threat.z });
    this.go(defenders.filter((u) => u.kind !== 'howitzer' || dist(u, threat!) > w.def(this.pid, 'howitzer').range), threat.x, threat.z);
    w.orderUnload(defenders.filter((u) => carryCap(w, u) > 0 && (u.kind === 'apc' || !firePort(w, u))));
    if (threat.home) {
      this.mode = 'gather';
      if (w.tunnelUnits(this.pid).length) {
        const homeTun = w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead).sort((a, b) => dist({ x: a.cx, z: a.cz }, { x: me.baseX, z: me.baseZ }) - dist({ x: b.cx, z: b.cz }, { x: me.baseX, z: me.baseZ }))[0];
        if (homeTun) w.unload(this.pid, homeTun.id);
      }
    }
    if (this.def.markers && threat.home && !w.markers.some((m) => m.owner === this.pid && m.kind === 'defend')) {
      w.addMarker(this.pid, 'defend', me.baseX, me.baseZ); this.say('Base under attack! Need help!');
    }
  }

  private garrisonTask(own: Unit[]) {
    if (!this.def.garrison) return;
    const w = this.w, me = this.me, team = me.team;
    const inf = own.filter((u) => u.kind === 'squad' || u.kind === 'rpg' || u.kind === 'sniper');
    for (const [id, t] of this.tasks) if (t.type === 'garrison') {
      const u = own.find((x) => x.id === id);
      if (!u || t.b.dead || (!u.garrison && u.order.type !== 'garrison')) this.tasks.delete(id);
    }
    let held = [...this.tasks.values()].filter((t) => t.type === 'garrison').length;
    const cap = Math.max(2, Math.floor(inf.length * (this.diff === 'hard' ? 0.5 : 0.4)));
    if (held >= cap) return;
    const free = inf.filter((s) => !this.tasks.has(s.id) && !s.garrison);
    if (!free.length) return;
    const assignedTo = (b: Building) => {
      let n = 0;
      for (const t of this.tasks.values()) if (t.type === 'garrison' && t.b === b) n++;
      return n;
    };
    const hasRoom = (b: Building) => {
      if (b.dead || !b.done || b.capacity <= 0) return false;
      if (b.type === 'tunnel') return b.owner === this.pid && w.tunnelUnits(this.pid).length + assignedTo(b) < b.capacity;
      if (b.owner >= 0 && b.team !== team) return false;
      if (b.gTeam >= 0 && b.gTeam !== team) return false;
      return b.garrison.length + assignedTo(b) < b.capacity;
    };
    const anchors: { x: number; z: number; r: number }[] = [
      ...w.points.filter((p) => p.kind !== 'supply' && (p.owner === team || p.owner < 0)).map((p) => ({ x: p.x, z: p.z, r: 48 })),
      { x: me.baseX, z: me.baseZ, r: 95 },
    ];
    const candidates = w.buildings.filter((b) => {
      if (!hasRoom(b)) return false;
      if (b.owner === this.pid && (b.type === 'bunker' || b.type === 'tunnel')) return true;
      return anchors.some((a) => dist(b, a) < a.r);
    });
    const base = { x: me.baseX, z: me.baseZ };
    candidates.sort((a, b) => {
      const pa = a.owner === this.pid && a.type === 'bunker' ? 0 : 1;
      const pb = b.owner === this.pid && b.type === 'bunker' ? 0 : 1;
      return pa - pb || dist(a, base) - dist(b, base);
    });
    for (const b of candidates) {
      while (held < cap && free.length && hasRoom(b)) {
        free.sort((a, c) => dist(a, b) - dist(c, b));
        const idx = free.findIndex((u) => canEnter(u, b, w));
        if (idx < 0) break;
        const u = free.splice(idx, 1)[0];
        this.tasks.set(u.id, { type: 'garrison', b });
        w.orderGarrison([u], b);
        held++;
      }
      if (held >= cap || !free.length) break;
    }
  }

  private ambush(enemies: Unit[]) {
    const w = this.w; if (!w.tunnelUnits(this.pid).length) return;
    const t = w.buildings.find((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead && enemies.some((e) => dist(e, { x: b.cx, z: b.cz }) < 40));
    if (t) w.unload(this.pid, t.id);
  }

  private tunnelManeuver(own: Unit[]) {
    if (this.diff === 'easy' || this.me.faction !== 'militia' || !this.target || this.homeUntil > this.w.time) return;
    const w = this.w, me = this.me, tuns = w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead);
    if (tuns.length < 2) return;
    const home = { x: me.baseX, z: me.baseZ }, tgt = this.target;
    const homeTun = [...tuns].sort((a, b) => dist({ x: a.cx, z: a.cz }, home) - dist({ x: b.cx, z: b.cz }, home))[0];
    const fwdTun = [...tuns].sort((a, b) => dist({ x: a.cx, z: a.cz }, tgt) - dist({ x: b.cx, z: b.cz }, tgt))[0];
    if (!homeTun || !fwdTun || homeTun === fwdTun) return;
    const fwdDist = dist({ x: fwdTun.cx, z: fwdTun.cz }, tgt);
    if (dist({ x: homeTun.cx, z: homeTun.cz }, tgt) <= fwdDist + 35) return;
    const inTun = w.tunnelUnits(this.pid);
    if (inTun.length >= 4 || (this.mode === 'attack' && inTun.length > 0)) {
      w.unload(this.pid, fwdTun.id);
      return;
    }
    const room = homeTun.capacity - inTun.length;
    if (room <= 0) return;
    const riders = own.filter((u) => !this.tasks.has(u.id) && !u.garrison && u.kind !== 'heli' && u.kind !== 'howitzer' && u.kind !== 'apc' && dist(u, { x: homeTun.cx, z: homeTun.cz }) < 55 && dist(u, tgt) > fwdDist + 35 && canEnter(u, homeTun, w)).slice(0, Math.min(6, room));
    if (riders.length) w.orderGarrison(riders, homeTun);
  }

  private repairTask(own: Unit[]) {
    const tuns = this.diff === 'easy' ? [] : this.tunnels();
    for (const u of own) {
      const hero = isHero(u.kind) || u.kind === 'medic', hole = tuns.filter((b) => dist(u, { x: b.cx, z: b.cz }) < 70 && canEnter(u, b, this.w)).sort((a, b) => dist(u, { x: a.cx, z: a.cz }) - dist(u, { x: b.cx, z: b.cz }))[0];
      if (u.garrison || (!hero && !hole && (!this.def.retreat || isInf(u.kind)))) continue;
      const t = this.tasks.get(u.id);
      if ((!t || t.type === 'defend') && u.hp < u.maxHp * (hero ? 0.4 : 0.3)) { this.tasks.set(u.id, { type: 'repair' }); if (hole) this.w.orderGarrison([u], hole); else this.w.orderMove([u], this.me.baseX, this.me.baseZ); }
      else if (t?.type === 'repair' && u.hp > u.maxHp * 0.85) this.tasks.delete(u.id);
    }
  }

  private pickTarget(): { x: number; z: number; label: string } | null {
    const w = this.w, me = this.me, foes = this.enemyBases(); if (!foes.length) return null;
    let best: { x: number; z: number; label: string } | null = null, bs = Infinity;
    const eps = w.units.filter((u) => u.team !== me.team && u.alive), late = w.time > this.def.push;
    if (!late) for (const p of w.points) if (p.owner >= 0 && p.owner !== me.team) {
      const s = dist(p, { x: me.baseX, z: me.baseZ }) + eps.filter((u) => dist(u, p) < 30).length * 15;
      if (s < bs) { bs = s; best = { x: p.x, z: p.z, label: 'their oil position' }; }
    }
    for (const f of foes) {
      const mine = w.buildings.filter((b) => b.owner === f.id && !b.dead);
      const sites = mine.some((b) => b.type === 'hq') ? [{ x: f.baseX, z: f.baseZ }] : mine.map((b) => ({ x: b.cx, z: b.cz }));
      for (const site of sites) {
        const s = dist(site, { x: me.baseX, z: me.baseZ }) * 1.3 + eps.filter((u) => dist(u, site) < 35).length * 15;
        if (s < bs) { bs = s; best = { x: site.x, z: site.z, label: f.human ? 'your base' : `${f.name}'s base` }; }
      }
    }
    return best;
  }

  private stage(t: { x: number; z: number }) {
    const me = this.me, d = dist(t, { x: me.baseX, z: me.baseZ }) || 1, k = Math.min(75, d * 0.45) / d;
    let x = me.baseX + (t.x - me.baseX) * k, z = me.baseZ + (t.z - me.baseZ) * k;
    if (this.def.heightPlay) {
      let bh = -1e9; const bx = x, bz = z;
      for (let i = 0; i < 24; i++) {
        const a = i * 0.26, r = (i % 3) * 8 + 6, cx = bx + Math.cos(a * 4) * r, cz = bz + Math.sin(a * 4) * r;
        const h = this.w.terrain.heightAt(cx, cz) - this.w.terrain.slopeAt(cx, cz, 2) * 6;
        if (this.w.terrain.heightAt(cx, cz) > this.w.terrain.waterLevel + 1 && h > bh) { bh = h; x = cx; z = cz; }
      }
    }
    return { x, z };
  }

  private strike(own: Unit[], enemies: Unit[]) {
    const w = this.w, me = this.me, board = this.board, def = this.def;
    const S = own.filter((u) => !this.tasks.has(u.id));
    const sup = S.filter((u) => u.kind === 'howitzer'), docs = S.filter((u) => u.kind === 'medic'), lift = S.filter((u) => u.kind === 'chinook'); let main = S.filter((u) => u.kind !== 'howitzer' && u.kind !== 'medic' && u.kind !== 'chinook');
    if (def.markers) this.readMarkers(main);
    if (w.time < this.overrideUntil || w.time < this.homeUntil) return;
    const foes = this.enemyBases(), held = this.mode === 'attack' && this.target && foes.length > 1 && foes.some((f) => dist({ x: f.baseX, z: f.baseZ }, this.target!) < 5 && w.buildings.some((b) => b.owner === f.id && b.type === 'hq' && !b.dead));
    if (w.time >= this.retargetAt && !held || !this.target) { this.target = this.pickTarget(); this.retargetAt = w.time + 60; }
    const target = this.target; if (!target) return;
    const stage = this.stage(target), pow = this.power([...S, ...own.filter((u) => { const t = this.tasks.get(u.id); return t?.type === 'ferry' || t?.type === 'board'; }), ...w.units.filter((u) => u.ride?.owner === this.pid)]);
    const near = this.power(enemies.filter((e) => dist(e, target) < 50));
    if (this.mode === 'gather') {
      const stale = w.time > 600 && w.time - this.launchedAt > 300;
      const ok = w.time >= def.firstWave && main.length + w.units.filter((u) => u.ride?.owner === this.pid).length >= (stale ? 6 : def.minStrike * this.prof.strike) && (stale || pow >= near * (w.time > 480 ? 1 : def.attackRatio * this.prof.ratio));
      const ph = !ok && this.diff === 'hard' ? S.find((u) => u.kind === 'phantom') : undefined, tun = ph && w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead && canEnter(ph, b, w)).sort((a, b) => dist({ x: a.cx, z: a.cz }, stage) - dist({ x: b.cx, z: b.cz }, stage))[0];
      if (ph && tun) { this.tasks.set(ph.id, { type: 'garrison', b: tun }); w.orderGarrison([ph], tun); }
      this.go(S.filter((u) => u.kind !== 'heli' && !(u === ph && tun)), stage.x, stage.z, true);
      for (const u of S.filter((u) => u.kind === 'heli')) this.go([u], me.baseX, me.baseZ, false);
      this.loadCarriers(S, stage);
      if (!ok) { board.ready.delete(this.pid); return; }
      if (!board.ready.has(this.pid)) { board.ready.set(this.pid, w.time); if (def.powers) for (const k of ['reveal', 'scan', 'storm', 'smoke'] as const) if (w.canPower(this.pid, k)) w.usePower(this.pid, k, target.x, target.z); }
      if (def.coordinates) {
        const mates = w.players.filter((p) => p.team === me.team && p.id !== this.pid && !p.defeated && !p.human && this.board.ready !== undefined);
        const waiting = mates.some((p) => !board.ready.has(p.id));
        const waited = w.time - (board.ready.get(this.pid) ?? w.time);
        if (waiting && waited < (this.diff === 'hard' ? 40 : 20)) { if (waited < 2) this.say('Staged. Waiting for the others...'); return; }
      }
      this.mode = 'attack'; this.startPower = pow; this.last = target; this.launchedAt = w.time;
      if (this.ferry(S, target)) main = main.filter((u) => !this.tasks.has(u.id));
      const tn = w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead).sort((a, b) => dist({ x: a.cx, z: a.cz }, target) - dist({ x: b.cx, z: b.cz }, target))[0]; if (tn) w.unload(this.pid, tn.id);
      if (def.markers) { w.addMarker(this.pid, 'attack', target.x, target.z); this.say(`Attacking ${target.label}!`); }
    }
    if (def.retreat && w.time < def.push && pow < this.startPower * 0.4 && !enemies.every((e) => dist(e, target) > 60)) {
      this.mode = 'gather'; board.ready.delete(this.pid); this.say('Falling back to regroup'); this.go(S, stage.x, stage.z, false); return;
    }
    if (pow < this.startPower * 0.25) { this.mode = 'gather'; board.ready.delete(this.pid); return; }
    if (lift.length) { this.shuttle(S, target); main = main.filter((u) => !this.tasks.has(u.id)); }
    const inf = me.faction === 'dominion' ? main.filter((u) => isInf(u.kind)) : [];
    if (inf.length >= 5) {
      const mid = inf.sort((a, b) => dist(a, target) - dist(b, target))[inf.length >> 1], cx = Math.round(mid.x / 12) * 12, cz = Math.round(mid.z / 12) * 12;
      const lag = inf.filter((u) => dist(u, mid) > 30 && dist(u, mid) < 110 && dist(u, target) > dist(mid, target) + 20);
      if (lag.length) this.go(lag, cx, cz, true);
      this.go(main.filter((u) => !lag.includes(u)), target.x, target.z, true);
    } else this.go(main, target.x, target.z, true);
    const sd = dist({ x: me.baseX, z: me.baseZ }, target) || 1, k = Math.max(0, 1 - 55 / sd);
    this.go(sup.filter((u) => !(u.deployT >= 0 && this.inRange(u))), me.baseX + (target.x - me.baseX) * k, me.baseZ + (target.z - me.baseZ) * k, true);
    for (const m of docs) { const f = main.filter((u) => isInf(u.kind)).sort((a, b) => dist(a, m) - dist(b, m))[0] ?? main[0]; if (f) this.go([m], f.x, f.z, false); }
  }

  private loadCarriers(S: Unit[], at: { x: number; z: number }) {
    if (this.diff === 'easy') return;
    const w = this.w;
    for (const v of S.filter((u) => !u.garrison && u.riders.length < carryCap(w, u) && dist(u, at) < 25)) {
      const free = carryCap(w, v) - v.riders.length - [...this.tasks.values()].filter((t) => t.type === 'board' && t.apc === v).length;
      const inf = S.filter((u) => isInf(u.kind) && !isHero(u.kind) && u.kind !== 'medic' && !this.tasks.has(u.id) && dist(u, v) < 30).sort((a, b) => dist(a, v) - dist(b, v)).slice(0, Math.max(0, free));
      for (const u of inf) this.tasks.set(u.id, { type: 'board', apc: v, until: w.time + 20 });
      if (inf.length) w.orderBoard(inf, v);
    }
  }
  private shuttle(S: Unit[], target: { x: number; z: number }) {
    const w = this.w, home = { x: this.me.baseX, z: this.me.baseZ };
    for (const v of S.filter((u) => u.kind === 'chinook' && !this.tasks.has(u.id))) {
      const pax = S.filter((u) => isInf(u.kind) && !isHero(u.kind) && u.kind !== 'medic' && !this.tasks.has(u.id) && dist(u, target) > 120 && dist(u, v) < 70);
      if (v.riders.length >= Math.min(carryCap(w, v), 4) || (v.riders.length && !pax.length)) this.ferry([v], target);
      else if (pax.length) this.loadCarriers([v, ...pax], v);
      else this.go([v], home.x, home.z, false);
    }
  }

  private ferry(S: Unit[], target: { x: number; z: number }) {
    const w = this.w; let any = false;
    for (const v of S.filter((u) => u.riders.length && (u.kind === 'apc' || !firePort(w, u)))) {
      const d = dist(v, target) || 1, k = Math.max(0, (d - (v.kind === 'chinook' ? 60 : 24)) / d);
      this.tasks.set(v.id, { type: 'ferry', x: v.x + (target.x - v.x) * k, z: v.z + (target.z - v.z) * k, until: w.time }); any = true;
      for (const [id, t] of this.tasks) if (t.type === 'board' && t.apc === v) this.tasks.delete(id);
    }
    return any;
  }

  private transport(own: Unit[]) {
    const w = this.w;
    for (const [id, t] of this.tasks) {
      if (t.type === 'board') { const u = own.find((x) => x.id === id); if (!t.apc.alive || w.time > t.until || u?.order.type !== 'board') this.tasks.delete(id); continue; }
      if (t.type !== 'ferry') continue;
      const v = own.find((x) => x.id === id); if (!v) continue;
      if ([...this.tasks.values()].some((b) => b.type === 'board' && b.apc === v) && w.time < t.until) continue;
      if (!v.riders.length) { if (v.order.type !== 'unload') this.tasks.delete(id); continue; }
      if (v.order.type === 'unload') continue;
      if (dist(v, t) > 8) { w.orderMove([v], t.x, t.z); w.orderUnload([v]); } else w.unloadApc([v]);
    }
  }

  private readMarkers(main: Unit[]) {
    const w = this.w, me = this.me;
    for (const m of w.markers) {
      if (m.team !== me.team || m.owner === this.pid || this.lastMarker.has(m.id)) continue;
      if (this.def.coordinates === false) continue;
      const mates = main.length >= (this.diff === 'hard' ? 1 : 3);
      this.lastMarker.add(m.id);
      if (!mates) { this.say('Sorry, nothing to spare.'); continue; }
      if (m.kind === 'attack') {
        this.mode = 'attack'; this.startPower = this.power(main); this.overrideUntil = w.time + 45;
        this.go(main, m.x, m.z, true); this.say('Roger, joining the attack!');
      } else {
        this.overrideUntil = w.time + 45; const half = main.slice(0, Math.ceil(main.length / 2));
        this.go(half, m.x, m.z, true); this.say('On my way to defend!');
      }
    }
  }

  private powers(enemies: Unit[], own: Unit[]) {
    const w = this.w, me = this.me, P = w.cfg.powers, field = own.filter((u) => !u.garrison);
    for (const [id] of [...treeOf(me.faction)].sort((a, b) => b[1] - a[1])) if (!pickLock(w, this.pid, id)) w.pick(this.pid, id);
    const around = (x: number, z: number, r: number, f: (u: Unit) => number) => { let v = 0; for (const u of field) if (Math.hypot(u.x - x, u.z - z) <= r) v += f(u); return v; };
    if (w.canPower(this.pid, 'repair')) {
      let best = 0, at: Unit | null = null;
      for (const u of field) if (u.hp < u.maxHp * 0.8 && !enemies.some((e) => dist(e, u) < 35)) { const v = around(u.x, u.z, P.repair.radius * 0.9, (o) => w.unitCost(this.pid, o.kind) * Math.min(P.repair.heal, 1 - o.hp / o.maxHp)); if (v > best) { best = v; at = u; } }
      if (at && best >= P.repair.worth * 1.2) w.usePower(this.pid, 'repair', at.x, at.z);
    }
    if (!enemies.length) return;
    if (w.canPower(this.pid, 'conscript') && enemies.some((e) => Math.hypot(e.x - me.baseX, e.z - me.baseZ) < 60)) w.usePower(this.pid, 'conscript', me.baseX, me.baseZ);
    for (const k of ['frenzy', 'promote'] as const) if (w.canPower(this.pid, k)) {
      let best = 0, at: Unit | null = null;
      for (const u of field) { const n = around(u.x, u.z, P[k].radius * 0.8, () => 1); if (n < 6) continue; let v = 0; for (const e of enemies) if (dist(e, u) < 45) v += w.cfg.units[e.kind].cost; if (v * n > best) { best = v * n; at = u; } }
      if (at && best >= (this.diff === 'hard' ? 800 : 1200) * 6) w.usePower(this.pid, k, at.x, at.z);
    }
    const friends = w.units.filter((u) => u.team === me.team && u.alive && !u.garrison);
    const value = (x: number, z: number, r: number) => {
      let v = 0;
      for (const e of enemies) if (Math.hypot(e.x - x, e.z - z) < r) v += w.cfg.units[e.kind].cost;
      for (const b of w.buildings) if (b.garrison.length && b.gTeam !== me.team && Math.hypot(b.cx - x, b.cz - z) < r) v += 300;
      return v;
    };
    const safe = (x: number, z: number, r: number) => !friends.some((f) => Math.hypot(f.x - x, f.z - z) < r + 5);
    const hard = this.diff === 'hard';
    for (const [k, r] of [['barrage', P.barrage.radius], ['precision', P.precision.splash * 2], ['scud', P.scud.radius], ['fuelair', P.fuelair.radius]] as const) if (w.canPower(this.pid, k)) {
      let best = 0, bx = 0, bz = 0;
      for (const e of enemies) { const v = value(e.x, e.z, r * 0.8); if (v > best && safe(e.x, e.z, r)) { best = v; bx = e.x; bz = e.z; } }
      if (best >= P[k].worth * (hard ? 1.5 : 1.9)) w.usePower(this.pid, k, bx, bz);
    }
    const engaged = (x: number, z: number, r: number) => field.some((u) => Math.hypot(u.x - x, u.z - z) < r);
    if (w.canPower(this.pid, 'smoke')) {
      let best = 0, bx = 0, bz = 0;
      for (const e of enemies) { const v = value(e.x, e.z, P.smoke.radius * 0.8); if (v > best && safe(e.x, e.z, P.smoke.radius) && engaged(e.x, e.z, P.smoke.radius + 25)) { best = v; bx = e.x; bz = e.z; } }
      if (best >= P.smoke.worth * (hard ? 2 : 2.5)) w.usePower(this.pid, 'smoke', bx, bz);
    }
    if (w.canPower(this.pid, 'ambush')) {
      let best = 0, bx = 0, bz = 0;
      for (const e of enemies) {
        const v = value(e.x, e.z, 20); if (v <= best || (Math.hypot(e.x - me.baseX, e.z - me.baseZ) > 60 && !engaged(e.x, e.z, 35))) continue;
        const dx = me.baseX - e.x, dz = me.baseZ - e.z, l = Math.hypot(dx, dz) || 1, x = e.x + (dx / l) * 12, z = e.z + (dz / l) * 12;
        if (w.visible(me.team, x, z) && !w.nav.isBlocked(0, x, z)) { best = v; bx = x; bz = z; }
      }
      if (best >= P.ambush.worth * (hard ? 1.5 : 2)) w.usePower(this.pid, 'ambush', bx, bz);
    }
    if (w.canPower(this.pid, 'storm')) {
      let best = 0, bx = 0, bz = 0;
      for (const e of enemies) { const v = value(e.x, e.z, P.storm.radius * 0.8); if (v > best) { best = v; bx = e.x; bz = e.z; } }
      if (best >= P.storm.worth * (hard ? 3 : 4)) w.usePower(this.pid, 'storm', bx, bz);
    }
    for (const k of ['carpet', 'strafe'] as const) if (w.canPower(this.pid, k) && this.target) {
      const L = P[k].length; let best = 0, bx = 0, bz = 0, dx = 0, dz = 0;
      for (const e of enemies) {
        let ax = e.x - me.baseX, az = e.z - me.baseZ; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
        const sx = e.x - ax * L / 2, sz = e.z - az * L / 2;
        let v = 0, ok = true;
        for (let s = 0; s <= L; s += 10) { const x = sx + ax * s, z = sz + az * s; v += value(x, z, 10); if (!safe(x, z, 8)) { ok = false; break; } }
        if (ok && v > best) { best = v; bx = sx; bz = sz; dx = sx + ax * L; dz = sz + az * L; }
      }
      if (best >= P[k].worth * (hard ? 1.6 : 2.1)) w.usePower(this.pid, k, bx, bz, dx, dz);
    }
  }
}

export function installAI(w: World, ai: { pid: number; diff: Difficulty }[]) {
  const boards = new Map<number, Board>();
  for (const a of ai) {
    const team = w.players[a.pid].team, d = w.cfg.ai[a.diff], eff = w.players[a.pid].eff;
    eff.income *= d.income; eff.buildTime *= d.build;
    if (!boards.has(team)) boards.set(team, { ready: new Map(), launchAt: 0, handled: new Set() });
    w.ais.push(new AIPlayer(w, a.pid, a.diff, boards.get(team)!));
  }
}
