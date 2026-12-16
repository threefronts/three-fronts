import { isInf } from '../sim/config';
import { bridgePoint, blowBridge, dropBridge } from '../sim/bridges';
import { explode } from '../sim/combat';
import { stealthed } from '../sim/abilities';
import type { Building, Unit } from '../sim/entities';
import { promote } from '../sim/world/damage';
import { ASHFORD, ASHFORD_BRIDGE, northOfRiver } from '../sim/ashford';
import type { World } from '../sim/world';
import { Run, type Camp, type MissionDef, type P, type Side } from './run';

const NONE = { units: [], buildings: [], powers: [], upgrades: [] };
const USA: Side = { name: 'US Army', faction: 'aegis', sub: 'armor', team: 0, slot: 0 };
const COALITION: Side = { name: 'Coalition', faction: 'militia', sub: 'insurgents', team: 1, slot: 1 };
const TERRITORIALS: Side = { name: 'Ashford Territorials', faction: 'aegis', sub: 'strike', team: 0, slot: 2 };
const STATION = ASHFORD.station, FARM = ASHFORD.farm, MOTOR = ASHFORD.camp, BRIDGE_MID = bridgePoint(ASHFORD_BRIDGE, 0.5);
const RIG: P = [123, 93], EAST: P = [440, 250], SOUTH: P = [286, 440], CHURCH: P = [244, 196];
const fighters = (u: Unit) => isInf(u.kind) && u.kind !== 'worker';
const home = (u: Unit) => northOfRiver(u.x, u.z) && !u.ride;

function demolish(r: Run, b: Building) {
  const y = r.w.terrain.heightAt(b.cx, b.cz);
  for (let k = 0; k < 3; k++) explode(r.w, b.cx + (k - 1) * 3, y + 2, b.cz, 7, 6000, 'bomb', r.foe, r.w.players[r.foe].team, null, true);
}
const FARM_CAP = 4;
function farmhouse(r: Run) { const b = r.prop('house', ...FARM) ?? r.place('house', -1, ...FARM); b.capacity = FARM_CAP; return b; }

const HOLD = 300, RIG_SECS = 8, RIG_R = 9, CLEAR_R = 20, CROSS_DELAY = 35, BLOW_DELAY = 2.2, FARM_SEEN = 26, HOME_GOAL = 4;

const usa1: MissionDef = {
  id: 'usa1', campaign: 'aegis', name: 'Hold the line', date: '04 May · 05:40', place: 'Ashford Crossing', requires: [],
  me: USA, foe: COALITION, ally: TERRITORIALS, map: 'ashford', daynight: 'day', money: 0, allow: NONE, start: STATION,
  brief: [
    'Ashford crossroads sits a few kilometres south of the only road bridge over the river. A Coalition brigade is massing on the east road.',
    'Your Rangers and Javelin teams dig in at the crossroads beside Captain Hale\'s Territorials. Hold for about five minutes.',
    'When the line breaks, get the engineer dozer back over the bridge, rig the span and drop it into the river. Every soldier you bring home fights again.',
  ],
  goals: [
    { id: 'hold', text: 'Hold Ashford crossroads' },
    { id: 'fallback', text: 'Get the dozer to the north end of the bridge and rig the charges', hidden: true },
    { id: 'blow', text: 'Pull the dozer clear to blow the bridge', hidden: true },
    { id: 'mop', text: 'Destroy every Coalition unit that made it across', hidden: true },
    { id: 'home', text: `Bring at least ${HOME_GOAL} infantry units home`, bonus: true },
    { id: 'intel', text: 'Get the intel truck across the river', bonus: true },
    { id: 'stay', text: 'Stay-behind: leave infantry hidden in Miller\'s Farm when the bridge blows', bonus: true, hidden: true },
  ],
  cines: {
    intro: [
      { at: BRIDGE_MID, to: [150, 150], zoom: 120, zoomTo: 84, yaw: 200, yawTo: 236, pitch: 30, dur: 7, caption: 'Ashford Crossing · 04 May · 05:40', who: 'Overwatch', line: 'Ashford, Overwatch. That bridge is the only crossing for forty kilometres. Nothing gets over it without our say-so.' },
      { at: [420, 250], to: [370, 248], zoom: 86, zoomTo: 66, yaw: 70, yawTo: 96, pitch: 32, dur: 6, caption: 'East road · Coalition staging area', who: 'Overwatch', line: 'Coalition armour is massing on the east road. Expect them at first light.' },
      { at: [236, 210], to: STATION, zoom: 58, zoomTo: 44, yaw: 140, yawTo: 70, pitch: 34, dur: 6, caption: 'Ashford crossroads', who: 'Lt. Moreno', line: 'Rangers are dug in at the crossroads, Hale\'s Territorials hold the village. The dozer is standing by.' },
      { at: STATION, zoom: 44, zoomTo: 70, yaw: 70, yawTo: 45, dur: 2 },
    ],
    column: [{ at: [410, 250], to: [360, 248], zoom: 70, zoomTo: 58, yaw: 90, yawTo: 70, pitch: 30, dur: 5, caption: 'The Coalition main column', who: 'Overwatch', line: 'That is the main column. You cannot hold against that.' }],
    overrun: [{ at: STATION, zoom: 60, zoomTo: 52, yaw: 30, yawTo: 60, pitch: 36, dur: 4.5, caption: 'Ashford crossroads is falling', who: 'Capt. Hale', line: 'We will hold them at the crossroads. Get your people over that bridge and blow it. That is an order.' }],
    blow: [
      { at: [118, 86], to: BRIDGE_MID, zoom: 64, zoomTo: 54, yaw: 210, yawTo: 236, pitch: 22, dur: 2.4, caption: 'Ashford bridge', who: 'Dozer', line: 'Fire in the hole!' },
      { at: BRIDGE_MID, zoom: 54, zoomTo: 72, yaw: 236, yawTo: 268, pitch: 26, dur: 5, shake: 1.2 },
    ],
  },
  setup(r) {
    const f = r.foe, w = r.w;
    r.place('radar', r.me, STATION[0], STATION[1] + 4, 'station'); r.place('barracks', r.me, 208, 208, 'station');
    r.spawn('squad', r.me, 218, 222, 5); r.spawn('rpg', r.me, 222, 236, 2);
    r.spawn('builder', r.me, 196, 218, 1, 'dozer'); w.orderHold(r.spawn('truck', r.me, 192, 226, 1, 'intel'));
    const hold = (type: 'house' | 'tower', x: number, z: number, n: number) => { const b = r.prop(type, x, z); if (!b) return; for (const u of r.spawn('squad', r.ally, x, z + 6, n, 'hale')) w.enterGarrison(u, b); };
    hold('tower', ...CHURCH, 2); hold('house', 232, 216, 1); hold('house', 232, 252, 1);
    r.spawn('rpg', r.ally, 246, 228, 1, 'hale'); r.spawn('squad', r.ally, 240, 240, 2, 'hale');
    r.tag('church', ...([r.prop('tower', ...CHURCH)].filter(Boolean) as Building[]));
    r.spawn('tank', f, 420, 242, 3); r.spawn('jeep', f, 414, 262, 2); r.spawn('squad', f, 426, 256, 4);
    r.timer('Hold the crossroads', HOLD);
  },
  tick(r, dt) {
    const f = r.foe, t = r.t, w = r.w, live = !r.did('overrun'), at = (k: string, s: number, fn: () => void) => r.once(k, live && t >= s, fn);
    r.once('hello', true, () => { farmhouse(r); r.say('Overwatch', 'Hold that crossroads, Ashford. Overwatch out.'); });
    at('w1', 30, () => { r.wave(f, { squad: 3 }, [380, 150], STATION); r.say('Lt. Moreno', 'Contacts north-east. Militia on foot.'); });
    at('w2', 85, () => { r.wave(f, { squad: 3, rpg: 1 }, EAST, STATION); r.say('Lt. Moreno', 'More of them on the east road. RPGs.'); });
    at('w3', 140, () => { r.wave(f, { squad: 2, jeep: 1 }, SOUTH, STATION); r.wave(f, { squad: 2, jeep: 1 }, [380, 150], STATION); r.say('Capt. Hale', 'Technicals on both flanks.'); });
    at('w4', 195, () => { r.wave(f, { squad: 4, rpg: 2, tank: 1 }, EAST, STATION); r.say('Overwatch', 'Light armour inbound. Javelins, that one is yours.'); });
    at('column', 240, () => {
      r.wave(f, { tank: 4, jeep: 3, squad: 9, rpg: 4 }, [430, 236], [380, 248], 'column'); r.spawn('vbied', f, 438, 262, 1, 'vbied');
      r.cine('column'); r.stamp('Enemy column sighted', 'The whole Coalition brigade is on the road', 'warn');
      r.say('Overwatch', 'Get ready to fall back across the bridge. Dozer, start your engine.');
    });
    at('push', 266, () => { w.orderMove(r.tagged('column'), ...STATION, true); const st = r.tagged<Building>('station')[0]; if (st) w.orderAttack(r.tagged('vbied'), st); });
    r.once('churchDown', !r.tagged<Building>('church').length && t > 5, () => { r.flags['usa1.church'] = 1; r.say('Capt. Hale', 'They brought down the church tower. My grandfather rang that bell.'); });
    if (!r.did('farmSeen') && r.near(r.me, ...FARM, FARM_SEEN).length) r.once('farmSeen', true, () => {
      r.reveal('stay'); r.mark('farm', ...FARM, "Miller's Farm"); r.stamp('Secret objective', "Miller's Farm has a root cellar", 'aegis');
      r.say('Lt. Moreno', 'Root cellar under this farmhouse. A team hidden here would be behind their lines when we come back.');
    });

    const station = r.tagged<Building>('station');
    r.once('overrun', t >= HOLD || station.length < 2, () => {
      for (const b of station) demolish(r, b);
      r.goal('hold', 'done'); r.reveal('fallback'); r.untimer(); r.cine('overrun');
      r.stamp('Crossroads overrun', 'Fall back across the bridge', 'warn'); r.mark('rig', ...RIG, 'Rig charges');
      r.say('Lt. Moreno', 'Station is gone. Everybody back over the bridge, move, move.');
      r.say('Overwatch', 'Dozer, get to the north abutment and rig that span. Nobody follows us across.');
      w.orderHold(r.units(r.ally)); r.v.overrunAt = t;
    });
    if (!r.did('overrun')) return;
    r.once('cross', t >= r.v.overrunAt + CROSS_DELAY && !w.bridges[0].down, () => { w.orderMove(r.units(f, (u) => !u.garrison), ...RIG, true); r.say('Lt. Moreno', 'They are pushing for the bridge.'); });

    const dozer = r.tagged('dozer')[0], bridge = w.bridges[0];
    if (!bridge.down) {
      if (r.v.blowAt) { if (t >= r.v.blowAt) blowBridge(w, 0, r.me); return; }
      if (!dozer) { r.lose('The dozer was destroyed before the bridge came down.'); return; }
      const d = Math.hypot(dozer.x - RIG[0], dozer.z - RIG[1]), armed = (r.v.rig ?? 0) >= RIG_SECS;
      if (d < RIG_R && !armed) { r.v.rig = Math.min(RIG_SECS, (r.v.rig ?? 0) + dt); r.meter('Rigging charges', r.v.rig / RIG_SECS); }
      if (!armed) return;
      r.once('armed', true, () => { r.goal('fallback', 'done'); r.reveal('blow'); r.unmark('rig'); r.meter('Charges armed: pull the dozer clear', 1); r.stamp('Charges armed', 'Pull the dozer clear to detonate', 'aegis'); r.say('Dozer', 'Charges set. Say when, and I am out of here.'); });
      if (d > CLEAR_R) { r.v.blowAt = t + BLOW_DELAY; r.meter('', 0); r.cine('blow'); }
      return;
    }
    r.once('count', true, () => {
      r.goal('blow', 'done'); r.v.blownAt = t;
      const farm = farmhouse(r), stay = farm.garrison.filter((u) => u.owner === r.me && fighters(u)).length;
      const back = r.units(r.me, (u) => fighters(u) && home(u)).length, intel = r.tagged('intel').some(home);
      const captured = r.units(r.ally).length + r.units(r.me, (u) => fighters(u) && !home(u) && u.garrison !== farm).length;
      Object.assign(r.flags, { 'usa1.home': back, 'usa1.intel': intel ? 1 : 0, 'usa1.stay': stay, 'usa1.captured': captured });
      r.goal('home', back >= HOME_GOAL ? 'done' : 'failed'); r.goal('intel', intel ? 'done' : 'failed'); r.goal('stay', stay ? 'done' : 'failed'); r.unmark('farm');
      r.stamp('Bridge down', 'The Ashford span is in the river', 'warn');
      r.say('Overwatch', `Bridge is down. ${back} infantry made it back.`);
      if (captured) r.say('Lt. Moreno', `Hale and ${captured} of ours are still on the far bank. We will come back for them.`);
      if (stay) r.say('Lt. Moreno', 'The farm team has gone quiet. Good luck, boys.');
    });
    if (t < r.v.blownAt + 3) return;
    const across = r.units(f, (u) => home(u));
    if (across.length) {
      r.reveal('mop'); r.once('mopSay', true, () => r.say('Lt. Moreno', 'Some of them got across before it blew. Clean them up.'));
      for (const u of across) if (u.order.type === 'idle') w.orderMove([u], 80, 40, true);
      return;
    }
    if (!r.units(r.me).length) { r.lose('Nobody made it home.'); return; }
    r.goal('mop', 'done'); r.win();
  },
};

const ALERT_SECS = 4, ALERT_DECAY = 0.2, SENTRY_EYE = 28, BODY_EAR = 20, BODY_ALERT = 1.6, ALARM_SECS = 30, EDGE = 0.4, MOVED_PER_ALARM = 2;
const NVG = 1.8, KANE_DMG = 2, KANE_HP = 220, KANE_REGEN = 3, KANE_CALM = 8, SENTRY_HP = 40, LINK_R = 30, FREE_R = 26, SECURE_R = 45, EVAC_SECS = 90, EVAC_WAVE = 40, EVAC_BIRDS = 25, LIFT_FIRST = 40;
const SENTRIES: P[] = [[124, 236], [150, 266], [176, 168], [186, 196], [228, 196], [242, 262], [292, 244], [262, 330]];
const ROUTES: P[][] = [[[170, 186], [124, 232], [150, 262]], [[232, 290], [262, 368], [292, 246]]];
const PRISON: P = [STATION[0], STATION[1] + 2];
const watchTags = ['sentry', 'patrol0', 'patrol1', 'guard', 'motor'];

const usa2: MissionDef = {
  id: 'usa2', campaign: 'aegis', name: 'Behind the lines', date: '06 May · 01:30', place: 'Ashford Crossing, south bank', requires: ['usa1'],
  me: USA, foe: COALITION, ally: TERRITORIALS, map: 'ashford', daynight: 'night', money: 0, allow: { ...NONE, powers: ['airlift'] }, start: [40, 214],
  brief: [
    'The Coalition holds Captain Hale and his Territorials in a pen at Ashford crossroads, the position we lost two days ago.',
    'Sgt. Kane goes in by boat on the west bank. With night-vision optics he outranges every sentry, and he stays invisible while he holds fire. Every 2 minutes Overwatch can fly a Chinook in with Rangers and Javelins: call it from the support panel.',
    'Stay quiet. Each time the alarm goes up the guards move prisoners out of reach and send a quick reaction force. Free the motor pool in the east hamlet if you want armour.',
  ],
  notes: (c) => [
    c['usa1.stay'] ? `${c['usa1.stay']} Rangers from Miller's Farm are waiting for Kane.` : 'Nobody stayed behind at Miller\'s Farm.',
    c['usa1.intel'] ? 'The intel truck\'s map marks every sentry post at the start.' : 'Without the intel truck the sentry posts are unknown.',
    `${prisoners(c)} prisoners are held at the crossroads.`,
  ],
  goals: [
    { id: 'kane', text: 'Sgt. Kane must survive' },
    { id: 'prison', text: 'Free the prisoners at Ashford crossroads' },
    { id: 'evac', text: 'Hold the crossroads until the evac Chinooks arrive', hidden: true },
    { id: 'stay', text: "Link up with the stay-behind team at Miller's Farm", bonus: true, hidden: true },
    { id: 'motor', text: 'Free the motor pool in the east hamlet: a tank is waiting', bonus: true },
    { id: 'ghost', text: 'Reach the prisoners without raising the alarm', bonus: true },
  ],
  cines: {
    intro: [
      { at: BRIDGE_MID, zoom: 74, zoomTo: 58, yaw: 220, yawTo: 250, pitch: 26, dur: 6, caption: 'Ashford Crossing · 06 May · 01:30', who: 'Overwatch', line: 'Two nights ago this bridge went into the river. The men we left behind are still out there.' },
      { at: STATION, to: [212, 236], zoom: 62, zoomTo: 48, yaw: 40, yawTo: 80, pitch: 30, dur: 6, caption: 'Prisoner pen · Ashford crossroads', who: 'Overwatch', line: 'Hale and his Territorials are in a pen at the crossroads. A rocket nest and a flak truck cover it. Keep the Chinooks clear.' },
      { at: MOTOR, zoom: 56, zoomTo: 48, yaw: 110, yawTo: 140, pitch: 30, dur: 4.5, caption: 'East hamlet motor pool', who: 'Overwatch', line: 'Their motor pool still has one of our tanks. Free it and it is yours.' },
      { at: [40, 214], zoom: 40, zoomTo: 60, yaw: 30, yawTo: 45, pitch: 34, dur: 4.5, caption: 'West bank landing', who: 'Sgt. Kane', line: 'Boat is out. Going quiet.' },
    ],
    alarm: [{ at: PRISON, zoom: 56, zoomTo: 50, yaw: 60, yawTo: 80, pitch: 32, dur: 3.5, caption: 'Alarm', who: 'Coalition radio', line: 'Americans on the south bank. Move the prisoners.' }],
    freed: [{ at: PRISON, zoom: 48, zoomTo: 58, yaw: 80, yawTo: 120, pitch: 30, dur: 4.5, caption: 'Prisoners free', who: 'Capt. Hale', line: 'Took you long enough, Kane. My lads just blew their rocket nest with its own ammo. Point us east.' }],
    evac: [
      { at: [140, 120], to: PRISON, zoom: 90, zoomTo: 60, yaw: 200, yawTo: 240, pitch: 26, dur: 5, caption: 'Evac inbound', who: 'Overwatch', line: 'Birds are over the river. Get everyone aboard.' },
      { at: PRISON, zoom: 60, zoomTo: 80, yaw: 240, yawTo: 280, pitch: 30, dur: 4 },
    ],
  },
  setup(r) {
    const f = r.foe, w = r.w, c = r.camp;
    dropBridge(w, 0);
    if (c['usa1.church']) { const ch = r.prop('tower', ...CHURCH); if (ch) demolish(r, ch); }
    const [kane] = r.spawn('sniper', r.me, 40, 214, 1, 'kane'); kane.cloak = true; kane.hp = kane.maxHp = KANE_HP; for (let i = 0; i < 3; i++) promote(w, kane);
    r.p.defs.sniper = { ...r.p.defs.sniper, vision: r.p.defs.sniper.vision * NVG, dmg: r.p.defs.sniper.dmg * KANE_DMG };
    r.spawn('squad', r.me, 32, 222, 2);
    const stay = Math.min(FARM_CAP, c['usa1.stay'] ?? 0);
    if (stay) { const farm = farmhouse(r); for (const u of r.spawn('squad', r.me, FARM[0], FARM[1] + 8, stay, 'stay')) { promote(w, u); w.enterGarrison(u, farm); } r.reveal('stay'); r.mark('farm', ...FARM, "Miller's Farm"); }
    r.p.cd.airlift = LIFT_FIRST;
    const sentry = (x: number, z: number, tag: string) => { const [u] = r.spawn('squad', f, x, z, 1, tag); u.hp = u.maxHp = SENTRY_HP; w.orderHold([u]); return u; };
    for (const [x, z] of SENTRIES) sentry(x, z, 'sentry');
    ROUTES.forEach((rt, i) => r.spawn('squad', f, ...rt[0], 2, `patrol${i}`));
    r.place('barracks', f, 214, 214, 'pen'); r.place('rocketpit', f, 226, 240, 'nest');
    for (const u of [...r.spawn('squad', f, 216, 232, 3, 'guard'), ...r.spawn('rpg', f, 200, 226, 2, 'guard'), ...r.spawn('aa', f, 210, 244, 1, 'guard')]) w.orderHold([u]);
    for (const u of [...r.spawn('squad', f, MOTOR[0] - 4, MOTOR[1] - 8, 2, 'motor'), ...r.spawn('jeep', f, MOTOR[0] + 8, MOTOR[1], 1, 'motor')]) w.orderHold([u]);
    r.mark('pen', ...PRISON, 'Prisoners'); r.mark('motor', ...MOTOR, 'Motor pool');
    if (c['usa1.intel']) for (const [x, z] of SENTRIES) r.sight(x, z, 8, 90);
    r.v.held = prisoners(c);
  },
  tick(r, dt) {
    const f = r.foe, w = r.w, t = r.t, kane = r.tagged('kane')[0];
    r.once('hello', true, () => { r.say('Sgt. Kane', 'On the south bank. Nobody saw me.'); if (r.camp['usa1.intel']) r.say('Overwatch', 'Intel from the station marks their sentry posts. Use it.'); });
    if (!kane) { r.goal('kane', 'failed'); r.lose('Sgt. Kane was killed.'); return; }
    if (t - kane.lastHit > KANE_CALM) kane.hp = Math.min(kane.maxHp, kane.hp + KANE_REGEN * dt);
    ROUTES.forEach((rt, i) => { const ps = r.tagged(`patrol${i}`); if (!r.v.alarm && ps.length && ps.every((u) => u.order.type === 'idle')) { const k = ((r.v[`pr${i}`] ?? 0) + 1) % rt.length; r.v[`pr${i}`] = k; w.orderMove(ps, ...rt[k]); } });

    if (r.st('stay') === 'active' && Math.hypot(kane.x - FARM[0], kane.z - FARM[1]) < LINK_R) {
      r.goal('stay', 'done'); r.unmark('farm'); const farm = farmhouse(r); for (const u of farm.garrison.slice()) if (u.owner === r.me) w.ejectUnit(u, farm);
      r.say('Ranger', 'Kane! About time. We counted their posts from the cellar.'); for (const [x, z] of SENTRIES) r.sight(x, z, 8, 30);
    }
    r.once('motorFree', !r.tagged('motor').length && r.near(r.me, ...MOTOR, FREE_R).length > 0, () => {
      r.goal('motor', 'done'); r.unmark('motor'); r.spawn('tank', r.me, MOTOR[0], MOTOR[1] + 6, 1); r.spawn('jeep', r.me, MOTOR[0] + 6, MOTOR[1] + 6, 1);
      r.stamp('Motor pool freed', 'An Abrams and a Humvee join you', 'aegis'); r.say('Mechanic', 'She has half a tank of fuel and a full rack. Go get them.');
    });

    if (!r.did('freed')) alertTick(r, dt);
    if (!r.did('freed') && r.v.held <= 0) { r.goal('prison', 'failed'); r.lose('The guards moved every prisoner out of reach.'); return; }
    const guards = r.near(f, ...PRISON, SECURE_R);
    r.once('freed', !guards.length && r.near(r.me, ...PRISON, FREE_R).length > 0, () => {
      for (const b of [...r.tagged<Building>('pen'), ...r.tagged<Building>('nest')]) demolish(r, b);
      const n = r.v.held; r.spawn('squad', r.me, PRISON[0] + 6, PRISON[1], Math.max(1, n - 1), 'pow'); r.spawn('rpg', r.me, PRISON[0] + 10, PRISON[1] + 4, 1, 'pow'); shelter(r, r.tagged('pow'));
      r.goal('prison', 'done'); if (!r.v.alarms) r.goal('ghost', 'done'); r.unmark('pen'); r.meter('', 0);
      r.reveal('evac'); r.cine('freed'); r.timer('Evac Chinooks inbound', EVAC_SECS); r.v.evacAt = t + EVAC_SECS; r.v.nextWave = t + 12;
      r.stamp('Prisoners freed', `${n} Territorials are back in the fight`, 'aegis');
      r.say('Overwatch', 'Evac is ninety seconds out. Hold the crossroads.');
    });
    if (!r.did('freed')) return;
    if (t >= r.v.nextWave && t < r.v.evacAt - 10) {
      const k = (r.v.ew = (r.v.ew ?? 0) + 1); r.v.nextWave = t + EVAC_WAVE;
      r.wave(f, { squad: 1 + k, rpg: 1, jeep: k >= 2 ? 1 : 0, tank: k >= 3 ? 1 : 0 }, k % 2 ? EAST : SOUTH, PRISON); r.say('Lt. Moreno', k % 2 ? 'Counter-attack from the east road.' : 'Contacts on the south road.');
    }
    r.once('birds', t >= r.v.evacAt - EVAC_BIRDS, () => { const bs = r.spawn('chinook', r.me, 90, 10, 2, 'evac'); w.orderMove(bs, PRISON[0] - 14, PRISON[1] - 10); r.cine('evac'); });
    if (t >= r.v.evacAt) {
      r.goal('evac', 'done'); const saved = r.tagged('pow').length;
      Object.assign(r.flags, { 'usa2.saved': saved, 'usa2.ghost': r.v.alarms ? 0 : 1, 'usa2.motor': r.st('motor') === 'done' ? 1 : 0 });
      r.say('Capt. Hale', saved ? `${saved} of my lads are going home. I owe you a drink, Kane.` : 'They are all gone, Kane. You tried.'); r.goal('kane', 'done'); r.win();
    }
  },
};

const POW_BASE = 6, POW_MAX = 10;
// Freed prisoners take cover in the village houses around the pen instead of standing in the open.
function shelter(r: Run, us: Unit[]) {
  const houses = r.w.buildings.filter((b) => !b.dead && b.capacity > 0 && Math.hypot(b.cx - PRISON[0], b.cz - PRISON[1]) < 60);
  for (const u of us) { const b = houses.filter((h) => h.garrison.length < h.capacity).sort((a, c) => Math.hypot(a.cx - u.x, a.cz - u.z) - Math.hypot(c.cx - u.x, c.cz - u.z))[0]; if (b) r.w.orderGarrison([u], b); }
}

function prisoners(c: Camp) { return Math.min(POW_MAX, POW_BASE + (c['usa1.captured'] ?? 0)); }

function alertTick(r: Run, dt: number) {
  const w = r.w, t = r.t, watchers = watchTags.flatMap((k) => r.tagged(k));
  const alive = new Set(watchers.map((u) => u.id));
  const lost = (r.s.tags.watch ?? []).filter((u) => u && !alive.has(u.id)) as Unit[];
  r.s.tags.watch = watchers;
  let noise = 0;
  for (const d of lost) if (watchers.some((s) => Math.hypot(s.x - d.x, s.z - d.z) < BODY_EAR)) noise += BODY_ALERT;
  if (r.v.alarm) {
    if (t >= r.v.alarmEnd) { r.v.alarm = 0; r.v.alert = ALERT_SECS * EDGE; r.say('Sgt. Kane', 'They are settling down. Still twitchy.'); }
    else { r.meter('ALARM', 1, true); return; }
  }
  const seen = watchers.some((s) => r.near(r.me, s.x, s.z, SENTRY_EYE, true).some((u) => !stealthed(w, u) && w.visible(s.team, u.x, u.z)));
  const hit = watchers.some((s) => t - s.lastHit < 1 && s.alive);
  r.v.alert = Math.max(0, (r.v.alert ?? 0) + noise + (seen ? dt : hit ? dt * 0.5 : -dt * ALERT_DECAY));
  r.meter('Alert · seen by sentries', r.v.alert / ALERT_SECS);
  r.once('alertHint', r.v.alert > 0.5, () => r.say('Sgt. Kane', 'A sentry is looking my way. If that meter fills, the whole camp wakes up.'));
  if (r.v.alert < ALERT_SECS) return;
  const k = (r.v.alarms = (r.v.alarms ?? 0) + 1), mine = r.units(r.me, (u) => !u.ride && !u.garrison && u.kind !== 'chinook');
  const c = mine.sort((a, b) => Math.min(...watchers.map((s) => Math.hypot(s.x - a.x, s.z - a.z))) - Math.min(...watchers.map((s) => Math.hypot(s.x - b.x, s.z - b.z))))[0];
  r.v.alarm = 1; r.v.alarmEnd = t + ALARM_SECS; r.v.held = Math.max(0, r.v.held - MOVED_PER_ALARM); r.goal('ghost', 'failed'); r.cine('alarm');
  r.stamp('Alarm raised', r.v.held > 0 ? `Guards moved ${MOVED_PER_ALARM} prisoners · ${r.v.held} still held` : 'The last prisoners are being moved', 'warn');
  if (c) { r.wave(r.foe, { squad: 2 + k, rpg: 1, jeep: k >= 2 ? 1 : 0, tank: k >= 3 ? 1 : 0 }, EAST, [c.x, c.z]); w.orderMove(r.units(r.foe, (u) => u.order.type === 'idle' && Math.hypot(u.x - c.x, u.z - c.z) < 90 && !r.tagged('guard').includes(u)), c.x, c.z, true); }
  r.say('Overwatch', k === 1 ? 'They know you are there. Quick reaction force on the east road.' : 'Another alarm. They are moving more prisoners out.');
}

export const MISSIONS: MissionDef[] = [usa1, usa2];
export const getMission = (id: string) => MISSIONS.find((m) => m.id === id);
export const sidesOf = (m: MissionDef) => [m.me, m.foe, m.ally ?? { ...m.me, name: 'Reserve', slot: 2 }];

export function startMission(w: World, id: string, camp: Camp) {
  const m = getMission(id); if (!m) throw new Error(`Unknown mission ${id}`);
  w.campaign = { id, camp, s: Run.fresh(m) }; w.autoWin = false; w.hqDefeat = false; w.allowed = { pid: 0, ...m.allow }; w.players[0].money = m.money;
  const r = new Run(w, m); m.setup(r); w.nav.rebuild(); w.ais.push(r);
}
export function resumeMission(w: World) { const m = w.campaign && getMission(w.campaign.id); if (m) w.ais.push(new Run(w, m)); }
export const missionInfo = (w: World) => (w.ais.find((a) => a instanceof Run) as Run | undefined)?.info();
