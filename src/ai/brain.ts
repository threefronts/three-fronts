import { BUILD_REQUIRES, DEFENSES, FACTION_ONLY, UNIT_REQUIRES, isInf, type AiDef, type BuildingType, type Difficulty, type UnitKind } from '../sim/config';
import { getFaction } from '../sim/factions';
import { checkPlacement } from '../sim/placement';
import type { Building, CapturePoint, Unit } from '../sim/entities';
import { canEnter } from '../sim/movement';
import { damaged } from '../sim/buildings';
import type { Ticker, World } from '../sim/world';

interface Board { ready: Map<number, number>; launchAt: number; handled: Set<number> }
type Task = { type: 'capture'; pt: CapturePoint } | { type: 'garrison'; b: Building } | { type: 'repair' } | { type: 'defend'; until: number; x: number; z: number };

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

type Anchor = 'depot' | 'outpost' | 'front';
type Step = { t: BuildingType; army: number; air?: boolean; at?: Anchor };
const PLANS: Record<Difficulty, Step[]> = {
  easy: [{ t: 'barracks', army: 0 }, { t: 'supplycenter', army: 0 }, { t: 'factory', army: 4 }, { t: 'supplycenter', army: 10, at: 'depot' }, { t: 'helipad', army: 14 }],
  medium: [{ t: 'barracks', army: 0 }, { t: 'supplycenter', army: 0 }, { t: 'factory', army: 4 }, { t: 'dropzone', army: 6 }, { t: 'supplycenter', army: 8, at: 'depot' }, { t: 'helipad', army: 10 }, { t: 'turret', army: 10, at: 'outpost' }, { t: 'tunnel', army: 10, at: 'front' }, { t: 'turret', army: 12 }, { t: 'techlab', army: 14 }, { t: 'flak', army: 16, air: true }, { t: 'factory', army: 16 }, { t: 'supplycenter', army: 16, at: 'depot' }, { t: 'emplacement', army: 18 }, { t: 'tunnel', army: 18, at: 'front' }],
  hard: [{ t: 'barracks', army: 0 }, { t: 'supplycenter', army: 0 }, { t: 'factory', army: 3 }, { t: 'dropzone', army: 5 }, { t: 'supplycenter', army: 6, at: 'depot' }, { t: 'helipad', army: 8 }, { t: 'tunnel', army: 8, at: 'front' }, { t: 'turret', army: 9 }, { t: 'techlab', army: 10 }, { t: 'turret', army: 10, at: 'outpost' }, { t: 'flak', army: 11, air: true }, { t: 'radar', army: 12 }, { t: 'supplycenter', army: 12, at: 'depot' }, { t: 'emplacement', army: 14 }, { t: 'factory', army: 12 }, { t: 'tunnel', army: 14, at: 'front' }, { t: 'turret', army: 16, at: 'outpost' }, { t: 'supplycenter', army: 18, at: 'depot' }, { t: 'turret', army: 24 }],
};

export class AIPlayer implements Ticker {
  def: AiDef; acc = 0; tasks = new Map<number, Task>();
  phase: 'gather' | 'attack' = 'gather'; target: { x: number; z: number; label: string } | null = null;
  startPower = 0; overrideUntil = 0; defendUntil = 0; homeUntil = 0; last = { x: 0, z: 0 };
  readyAt = -1; lastMarker = new Set<number>(); reserve = 0; retargetAt = 0;
  constructor(private w: World, public pid: number, public diff: Difficulty, private board: Board) {
    this.def = w.cfg.ai[diff]; this.acc = w.rng.range(0, 1);
  }

  get me() { return this.w.players[this.pid]; }
  update(dt: number) {
    this.acc += dt; this.def = this.w.cfg.ai[this.diff];
    if (this.acc < this.def.think || this.me.defeated) return;
    this.acc = 0;
    if (this.w.rng.next() < this.def.sloppy) return;
    const all = this.w.units.filter((u) => u.owner === this.pid && u.alive), own = all.filter((u) => u.kind !== 'builder' && u.kind !== 'truck');
    for (const [id] of this.tasks) if (!own.some((u) => u.id === id)) this.tasks.delete(id);
    const enemies = this.known();
    this.buildTask(own.length, enemies);
    this.spend(own, enemies, all);
    this.captureTask(own);
    this.defend(own, enemies);
    this.garrisonTask(own);
    this.ambush(enemies);
    this.repairTask(own);
    this.strike(own, enemies);
    if (this.def.powers) this.powers(enemies);
  }

  private known(): Unit[] {
    const w = this.w, t = this.me.team;
    return w.units.filter((u) => u.alive && u.team !== t && !u.garrison && w.visible(t, u.x, u.z));
  }
  private power(us: Unit[]) { let s = 0; for (const u of us) s += this.w.cfg.units[u.kind].cost * (u.hp / u.maxHp); return s; }
  private go(us: Unit[], x: number, z: number, attack = true) {
    const todo = us.filter((u) => u.order.type === 'idle' || Math.hypot(u.order.x - x, u.order.z - z) > 6);
    if (todo.length) this.w.orderMove(todo, x, z, attack);
  }
  private enemyBases() { return this.w.players.filter((p) => p.team !== this.me.team && !p.defeated); }

  private spend(own: Unit[], enemies: Unit[], all: Unit[]) {
    const w = this.w, c = w.cfg.units, me = this.me;
    const wt: Record<UnitKind, number> = { squad: 0.3, rpg: 0.12, tank: this.diff === 'hard' ? 0.4 : 0.28, heli: 0.14, howitzer: 0.1, builder: 0, truck: 0, jeep: 0.05, aa: 0, sniper: 0.05 };
    if (this.def.counterBuild) {
      const n = { squad: 0, rpg: 0, tank: 0, heli: 0, howitzer: 0, builder: 0, truck: 0, jeep: 0, aa: 0, sniper: 0 } as Record<UnitKind, number>;
      for (const e of enemies) n[e.kind]++;
      const tot = enemies.length || 1;
      wt.heli += 0.4 * n.tank / tot; wt.squad += 0.4 * n.heli / tot; wt.aa += 0.6 * n.heli / tot;
      wt.tank += 0.3 * n.squad / tot; wt.rpg += 0.5 * n.tank / tot; wt.sniper += 0.5 * (n.squad + n.rpg + n.sniper) / tot;
      wt.howitzer += 0.2 * (w.buildings.filter((b) => b.garrison.length && b.gTeam !== me.team).length > 0 ? 1 : 0.2);
    }
    if (enemies.length < 3 && own.length > 14) { wt.tank += 0.4; wt.howitzer += 0.25; wt.squad = 0.1; }
    for (const k of Object.keys(wt) as UnitKind[]) if (!this.available(k)) wt[k] = 0;
    const squads = own.filter((u) => u.kind === 'squad').length;
    const have = (k: UnitKind) => all.filter((u) => u.kind === k).length + w.buildings.reduce((n, b) => n + (b.owner === this.pid ? b.queue.filter((q) => q.kind === k).length : 0), 0);
    const centers = w.buildings.filter((b) => b.owner === this.pid && b.type === 'supplycenter' && b.done && !b.dead).length, trucks = (this.diff === 'easy' ? 1 : 2) + Math.max(0, centers - 1);
    if (have('builder') < (this.diff !== 'easy' && own.length >= 8 ? 2 : 1) && w.queueUnit(this.pid, 'builder')) return;
    if (have('truck') < Math.min(trucks, 1 + Math.floor(own.length / 5)) && me.money >= c.truck.cost + 50 && w.queueUnit(this.pid, 'truck')) return;
    const reserve = (this.def.powers && me.cd.barrage <= 10 && w.has(this.pid, 'techlab') ? this.def.reserve : 0) + this.reserve;
    for (let n = 0; n < 2; n++) {
      let kind: UnitKind;
      if (squads + n < 2 + this.def.captureSquads) kind = 'squad';
      else if (!this.def.counterBuild && w.rng.next() < 0.5) kind = w.rng.pick(['squad', 'tank', 'squad', 'heli'] as UnitKind[]);
      else { let r = w.rng.next() * Object.values(wt).reduce((a, b) => a + b, 0); kind = 'squad'; for (const k of Object.keys(wt) as UnitKind[]) { r -= wt[k]; if (r <= 0) { kind = k; break; } } }
      if (kind === 'squad' && squads + n >= (own.length + 2) * 0.4) kind = w.rng.pick(['tank', 'tank', 'howitzer', 'heli'] as UnitKind[]);
      if (me.money - reserve < c[kind].cost) { if (kind !== 'squad' && me.money - reserve >= c.squad.cost && w.rng.next() < (this.diff === 'hard' ? 0.08 : 0.3)) kind = 'squad'; else break; }
      if (!w.queueUnit(this.pid, kind)) { if (!w.queueUnit(this.pid, 'squad')) break; }
    }
  }

  private available(k: UnitKind) { const req = UNIT_REQUIRES[k]; return (!req || this.w.has(this.pid, req)) && this.w.cfg.units[k].producedBy.some((t) => this.w.has(this.pid, t)); }

  private buildTask(army: number, enemies: Unit[]) {
    const w = this.w, me = this.me, c = w.cfg.buildings, hard = this.diff === 'hard';
    const mine = w.buildings.filter((b) => b.owner === this.pid && !b.dead);
    const count = (t: BuildingType) => mine.filter((b) => b.type === t).length;
    const hq = mine.find((b) => b.type === 'hq'); this.reserve = 0; if (!hq) return;
    const hurt = mine.find((b) => b.done && damaged(b)), idle = w.units.filter((u) => u.alive && u.owner === this.pid && u.kind === 'builder' && u.order.type === 'idle');
    if (hurt && idle.length) w.orderBuild(idle, hurt);
    const plan = PLANS[this.diff], airThreat = enemies.some((e) => e.kind === 'heli');
    const have: Record<string, number> = {}; let next: BuildingType | null = null, idx = 0, anchor: { x: number; z: number; id?: number } | undefined;
    const def0 = getFaction(me.faction).defense;
    for (let i = 0; i < plan.length; i++) {
      const s = plan[i]; if ((s.air && !airThreat) || (FACTION_ONLY[s.t] && FACTION_ONLY[s.t] !== me.faction)) continue;
      const at = s.at && this.anchorFor(s.at, mine, hq); if (s.at && !at) continue;
      const t = DEFENSES.includes(s.t) ? def0 : s.t; have[t] = (have[t] ?? 0) + 1; if (count(t) < have[t]) { if (army >= s.army) { next = t; idx = i; anchor = at || undefined; } break; }
    }
    if (!next && me.money >= 1200) { idx = plan.length; next = count('factory') < 3 ? 'factory' : count('barracks') < 3 ? 'barracks' : null; }
    if (!next) return;
    const blocker = (t: BuildingType): BuildingType => { const r = (BUILD_REQUIRES[t] ?? []).find((x) => !mine.some((b) => b.type === x)); return r ? blocker(r) : t; };
    if ((BUILD_REQUIRES[next] ?? []).some((r) => !w.has(this.pid, r))) { const b = blocker(next); if (b === next) return; next = b; }
    const underway = mine.filter((b) => !b.done).length;
    if (underway >= 1 && next !== 'barracks' && next !== 'supplycenter') return;
    const def = c[next]; this.reserve = me.money >= def.cost * 0.6 ? Math.min(def.cost, 500) : 0;
    const extra = idx >= 3;
    if (me.money < def.cost + (extra ? 300 : 0) || (underway && me.money < def.cost + 200)) return;
    const env = w.buildEnv(), mid = w.size / 2;
    const dep = anchor ?? (next === 'supplycenter' ? w.points.filter((p) => p.kind === 'supply' && Math.hypot(p.x - hq.cx, p.z - hq.cz) < 50).sort((a, b) => Math.hypot(a.x - hq.cx, a.z - hq.cz) - Math.hypot(b.x - hq.cx, b.z - hq.cz))[0] : undefined);
    const ax = dep?.x ?? hq.cx, az = dep?.z ?? hq.cz, r0 = dep ? 12 : 14, base = Math.atan2(mid - az, mid - ax);
    for (let r = r0; r <= 40; r += 5) for (let k = 0; k < 16; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4 + w.rng.range(-0.1, 0.1);
      if (checkPlacement(env, def.w, def.d, ax + Math.cos(a) * r, az + Math.sin(a) * r).ok) { if (w.placeBuilding(this.pid, next, ax + Math.cos(a) * r, az + Math.sin(a) * r) && anchor?.id !== undefined) this.tried.set(anchor.id, w.time); return; }
    }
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
    const tun = mine.filter((b) => b.type === 'tunnel');
    const spots = w.points.filter((p) => p.kind !== 'supply' && p.owner === team && p.ownerPlayer === this.pid && !tun.some((b) => near(b, p, 30))).sort((a, b) => tun.length ? foeD(a) - foeD(b) : homeD(a) - homeD(b));
    return spots[0] ?? (tun.length ? undefined : { x: hq.cx, z: hq.cz });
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
        if (assigned === 0 && need === this.def.captureSquads - 1 && this.def.markers) w.say(this.pid, `Taking the ${p.kind === 'rig' ? 'oil rig' : 'depot'}`);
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
    this.go(defenders, threat.x, threat.z);
    if (threat.home) this.phase = 'gather';
    if (this.def.markers && threat.home && !w.markers.some((m) => m.owner === this.pid && m.kind === 'defend')) {
      w.addMarker(this.pid, 'defend', me.baseX, me.baseZ); w.say(this.pid, 'Base under attack! Need help!');
    }
  }

  private garrisonTask(own: Unit[]) {
    if (!this.def.garrison) return;
    const w = this.w, squads = own.filter((u) => u.kind === 'squad');
    for (const [id, t] of this.tasks) if (t.type === 'garrison') { const u = own.find((x) => x.id === id); if (u && !u.garrison && u.order.type !== 'garrison') this.tasks.delete(id); }
    const held = [...this.tasks.values()].filter((t) => t.type === 'garrison').length;
    if (held >= Math.max(1, Math.floor(squads.length * 0.4))) return;
    const spots: { x: number; z: number }[] = [...w.points.filter((p) => p.owner === this.me.team), ...w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead)];
    for (const p of spots) {
      const b = w.buildings.filter((x) => x.capacity > 0 && !x.dead && x.done && dist(x, p) < 24).sort((a, c) => dist(a, p) - dist(c, p)).find((x) => (x.type === 'tunnel' ? w.tunnelUnits(this.pid).length < x.capacity && x.owner === this.pid : x.garrison.length < x.capacity) && !([...this.tasks.values()].some((t) => t.type === 'garrison' && t.b === x)));
      if (!b) continue;
      const u = squads.filter((s) => !this.tasks.has(s.id) && !s.garrison).sort((a, c) => dist(a, b) - dist(c, b))[0];
      if (!u || !canEnter(u, b, w)) continue;
      this.tasks.set(u.id, { type: 'garrison', b }); w.orderGarrison([u], b); return;
    }
  }

  private ambush(enemies: Unit[]) {
    const w = this.w; if (!w.tunnelUnits(this.pid).length) return;
    const t = w.buildings.find((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead && enemies.some((e) => dist(e, { x: b.cx, z: b.cz }) < 40));
    if (t) w.unload(this.pid, t.id);
  }

  private repairTask(own: Unit[]) {
    if (!this.def.retreat) return;
    for (const u of own) {
      if (isInf(u.kind) || u.garrison) continue;
      const t = this.tasks.get(u.id);
      if (!t && u.hp < u.maxHp * 0.3) { this.tasks.set(u.id, { type: 'repair' }); this.w.orderMove([u], this.me.baseX, this.me.baseZ); }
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
      const s = dist({ x: f.baseX, z: f.baseZ }, { x: me.baseX, z: me.baseZ }) * 1.3 + eps.filter((u) => dist(u, { x: f.baseX, z: f.baseZ }) < 35).length * 15;
      if (s < bs) { bs = s; best = { x: f.baseX, z: f.baseZ, label: `${f.name}'s base` }; }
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
    const sup = S.filter((u) => u.kind === 'howitzer'), main = S.filter((u) => u.kind !== 'howitzer');
    if (def.markers) this.readMarkers(main);
    if (w.time < this.overrideUntil || w.time < this.homeUntil) return;
    if (w.time >= this.retargetAt || !this.target) { this.target = this.pickTarget(); this.retargetAt = w.time + 60; }
    const target = this.target; if (!target) return;
    const stage = this.stage(target), pow = this.power(S);
    const near = this.power(enemies.filter((e) => dist(e, target) < 50));
    if (this.phase === 'gather') {
      this.go(S.filter((u) => u.kind !== 'heli'), stage.x, stage.z, true);
      for (const u of S.filter((u) => u.kind === 'heli')) this.go([u], me.baseX, me.baseZ, false);
      const ok = main.length >= def.minStrike && pow >= near * (w.time > 480 ? 1 : def.attackRatio);
      if (!ok) { board.ready.delete(this.pid); return; }
      if (!board.ready.has(this.pid)) board.ready.set(this.pid, w.time);
      if (def.coordinates) {
        const mates = w.players.filter((p) => p.team === me.team && p.id !== this.pid && !p.defeated && !p.human && this.board.ready !== undefined);
        const waiting = mates.some((p) => !board.ready.has(p.id));
        const waited = w.time - (board.ready.get(this.pid) ?? w.time);
        if (waiting && waited < (this.diff === 'hard' ? 40 : 20)) { if (waited < 2) w.say(this.pid, 'Staged. Waiting for the others...'); return; }
      }
      this.phase = 'attack'; this.startPower = pow; this.last = target;
      const tn = w.buildings.filter((b) => b.type === 'tunnel' && b.owner === this.pid && b.done && !b.dead).sort((a, b) => dist({ x: a.cx, z: a.cz }, target) - dist({ x: b.cx, z: b.cz }, target))[0]; if (tn) w.unload(this.pid, tn.id);
      if (def.markers) { w.addMarker(this.pid, 'attack', target.x, target.z); w.say(this.pid, `Attacking ${target.label}!`); }
    }
    if (def.retreat && w.time < def.push && pow < this.startPower * 0.4 && !enemies.every((e) => dist(e, target) > 60)) {
      this.phase = 'gather'; board.ready.delete(this.pid); w.say(this.pid, 'Falling back to regroup'); this.go(S, stage.x, stage.z, false); return;
    }
    if (pow < this.startPower * 0.25) { this.phase = 'gather'; board.ready.delete(this.pid); return; }
    this.go(main, target.x, target.z, true);
    const sd = dist({ x: me.baseX, z: me.baseZ }, target) || 1, k = Math.max(0, 1 - 55 / sd);
    this.go(sup, me.baseX + (target.x - me.baseX) * k, me.baseZ + (target.z - me.baseZ) * k, true);
  }

  private readMarkers(main: Unit[]) {
    const w = this.w, me = this.me;
    for (const m of w.markers) {
      if (m.team !== me.team || m.owner === this.pid || this.lastMarker.has(m.id)) continue;
      if (this.def.coordinates === false) continue;
      const mates = main.length >= (this.diff === 'hard' ? 1 : 3);
      this.lastMarker.add(m.id);
      if (!mates) { w.say(this.pid, 'Sorry, nothing to spare.'); continue; }
      if (m.kind === 'attack') {
        this.phase = 'attack'; this.startPower = this.power(main); this.overrideUntil = w.time + 45;
        this.go(main, m.x, m.z, true); w.say(this.pid, 'Roger, joining the attack!');
      } else {
        this.overrideUntil = w.time + 45; const half = main.slice(0, Math.ceil(main.length / 2));
        this.go(half, m.x, m.z, true); w.say(this.pid, 'On my way to defend!');
      }
    }
  }

  private powers(enemies: Unit[]) {
    const w = this.w, me = this.me, P = w.cfg.powers;
    if (!enemies.length) return;
    const friends = w.units.filter((u) => u.team === me.team && u.alive && !u.garrison);
    const value = (x: number, z: number, r: number) => {
      let v = 0;
      for (const e of enemies) if (Math.hypot(e.x - x, e.z - z) < r) v += w.cfg.units[e.kind].cost;
      for (const b of w.buildings) if (b.garrison.length && b.gTeam !== me.team && Math.hypot(b.cx - x, b.cz - z) < r) v += 300;
      return v;
    };
    const safe = (x: number, z: number, r: number) => !friends.some((f) => Math.hypot(f.x - x, f.z - z) < r + 5);
    const hard = this.diff === 'hard';
    if (me.cd.barrage <= 0 && me.money >= P.barrage.cost) {
      let best = 0, bx = 0, bz = 0;
      for (const e of enemies) { const v = value(e.x, e.z, P.barrage.radius * 0.8); if (v > best && safe(e.x, e.z, P.barrage.radius)) { best = v; bx = e.x; bz = e.z; } }
      if (best >= P.barrage.cost * (hard ? 1.5 : 1.9)) w.usePower(this.pid, 'barrage', bx, bz);
    }
    if (me.cd.carpet <= 0 && me.money >= P.carpet.cost + 100 && this.target) {
      let best = 0, bx = 0, bz = 0, dx = 0, dz = 0;
      for (const e of enemies) {
        let ax = e.x - me.baseX, az = e.z - me.baseZ; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
        const sx = e.x - ax * P.carpet.length / 2, sz = e.z - az * P.carpet.length / 2;
        let v = 0, ok = true;
        for (let s = 0; s <= P.carpet.length; s += 10) { const x = sx + ax * s, z = sz + az * s; v += value(x, z, 10) * 1.0; if (!safe(x, z, 8)) { ok = false; break; } }
        if (ok && v > best) { best = v; bx = sx; bz = sz; dx = sx + ax * P.carpet.length; dz = sz + az * P.carpet.length; }
      }
      if (best >= P.carpet.cost * (hard ? 1.6 : 2.1)) w.usePower(this.pid, 'carpet', bx, bz, dx, dz);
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
