import * as C from '../sim/config';
import { DEFAULT_BALANCE, type BuildingType, type UnitKind } from '../sim/config';
import type { Unit } from '../sim/entities';
import { getFaction } from '../sim/factions';
import {
  allyStands, army, built, builtAll, capture, destroy, escort, hold, hqDown, infantry, inOrder, kills, noAlarm, protect, reach, researched, sabotage, survive, timed, within,
  type Goal, type MissionDef, type Run,
} from './mission';
import './maps';
import { designDefs } from './fromDesign';
import { ORDER } from './story';

const P = 'primary', S = 'secondary', X = 'bonus';
// Looked up rather than imported so missions keep working if the hero table changes shape or disappears.
const HEROES = (C as { HERO?: Record<string, UnitKind> }).HERO ?? {};
const heroOf = (faction: string) => (HEROES[faction] && HEROES[faction] in DEFAULT_BALANCE.units ? HEROES[faction] : undefined);
const heroGoal = (faction: string): Goal[] => (heroOf(faction) ? [{ id: 'hero', tier: S, text: 'Keep your hero alive', ...protect('hero') }] : []);
const giveHero = (r: Run, x: number, z: number, tags = ['hero']) => { const k = heroOf(r.p.faction); if (k) { const u = r.spawn(k, r.me, x, z); for (const t of tags) r.tag(t, u); } };
const upgrade = (id: string): Goal[] => (id in DEFAULT_BALANCE.upgrades ? [{ id, tier: S, text: `Research ${DEFAULT_BALANCE.upgrades[id].name}`, ...researched(id) }] : []);
const towardCenter = (r: Run, d: number, spread: number, i: number) => {
  const p = r.p, a = Math.atan2(r.w.size / 2 - p.baseZ, r.w.size / 2 - p.baseX) + spread * i;
  return [p.baseX + Math.cos(a) * d, p.baseZ + Math.sin(a) * d] as [number, number];
};
const base = (r: Run, types: BuildingType[]) => types.forEach((t, i) => r.place(t, r.me, ...towardCenter(r, 34, 0.75, i - (types.length - 1) / 2)));
const army0 = (r: Run, comp: Partial<Record<UnitKind, number>>) => Object.entries(comp).forEach(([k, n], i) => r.spawn(k as UnitKind, r.me, ...towardCenter(r, 22, 0.5, i - 1), n));
const hqOf = (r: Run, pid: number): [number, number] => [r.w.players[pid].baseX, r.w.players[pid].baseZ];
const center = (us: Unit[]): [number, number] => [us.reduce((s, u) => s + u.x, 0) / (us.length || 1), us.reduce((s, u) => s + u.z, 0) / (us.length || 1)];

const BUILT: MissionDef[] = [
  {
    id: 'usa1', campaign: 'usa', name: 'First Light', kind: 'Assault', faction: 'aegis', sub: 'armor', map: 'm_ashford', seed: 11, daynight: 'day', money: 1200,
    date: '04 MAY · 06:10', location: { x: 238, y: 168, label: 'Ashford Valley' },
    brief: ['Ashford Valley, first light. An insurgent cell has taken the only bridge over the river and the oil rig beyond it.', 'You have a Builder and two Ranger squads. Nothing else is coming until the bridge is ours.', 'Raise a Barracks, train Rangers, clear the bridge, take the rig, then burn the cell out of its camp.'],
    unlock: { units: ['squad', 'builder'], buildings: ['barracks'], upgrades: [], powers: [] },
    others: [{ name: 'Insurgent Cell', faction: 'militia', sub: 'insurgents' }],
    goals: () => [
      { id: 'barracks', tier: P, text: 'Build a Barracks', ...built('barracks'), hint: 'Click your Builder, press 5 and place the Barracks near your HQ.' },
      { id: 'rangers', tier: P, text: 'Field 6 Ranger squads', ...infantry(6), after: 0, hint: 'Select the Barracks and press 1 to train Rangers.' },
      { id: 'picket', tier: P, text: 'Clear the insurgent picket on the bridge', ...destroy('picket'), after: 1, at: [174, 146], hint: 'Select your squads, press A and click past the bridge to attack-move.' },
      { id: 'rig', tier: P, text: 'Capture the oil rig on the far bank', ...capture(204, 92), after: 2, at: [204, 92], hint: 'Right-click the rig with your squads and stand on it.' },
      { id: 'camp', tier: P, text: 'Destroy the insurgent camp headquarters', ...hqDown(), after: 3, at: [240, 144] },
      { id: 'farm', tier: S, text: 'Search the abandoned farm in the north-west', ...reach(70, 50, 14), hidden: true, reveal: (r) => r.near(70, 50, 60) },
      { id: 'fast', tier: X, text: 'Win within 20:00', ...within(1200) },
    ],
    setup(r) {
      const f = r.foes[0];
      r.place('barracks', f, 222, 118);
      r.spawn('squad', f, 222, 150, 3); r.spawn('squad', f, 174, 144, 3, 'picket'); r.spawn('squad', f, 206, 98, 2);
    },
    tick(r) {
      const f = r.foes[0];
      r.once('cam1', r.st[0] === 'done', () => r.cam(160, 144, 'Scouts: insurgents are dug in at the bridge.'));
      r.once('reinf', r.st[2] === 'done', () => { r.w.orderMove(r.spawn('squad', r.me, 8, 140, 3), 120, 144); r.say('Reinforcements: three Ranger squads on the west road.'); });
      r.once('rally', r.st[3] === 'done', () => { r.wave(f, { squad: 4 }, [226, 150], [204, 92]); r.w.orderMove([...r.spawn('tank', r.me, 8, 150, 3), ...r.spawn('rpg', r.me, 8, 140, 2)], 140, 144); r.say('The cell is rallying! Armor is on the west road: three tanks and two Javelin teams to break the camp.'); });
      r.once('farm', r.st[5] === 'done', () => { r.p.money += 600; r.say('Dead drop found: +$600.'); });
      r.every('raid', 330, 170, 5, (k) => { r.wave(f, { squad: 2 + (k > 2 ? 1 : 0) }, [222, 150], hqOf(r, r.me)); r.say('Insurgent raiders are crossing the river!'); });
    },
  },
  {
    id: 'chn1', campaign: 'chn', name: 'Iron Gate', kind: 'Defense', faction: 'dominion', sub: 'horde', map: 'm_irongate', seed: 5, daynight: 'cycle', money: 1500,
    date: '19 MAY · 14:30', location: { x: 742, y: 140, label: 'Iron Gate Pass' },
    brief: ['Iron Gate Pass. Our engineers are evacuating the valley depot, and an American brigade is coming down from the north.', 'The pass is the only road. Fortify its mouth with bunkers before the first assault and hold for six minutes.', 'If the depot falls, the evacuation fails. Rocket infantry and bunkers are released to you.'],
    unlock: { units: ['rpg'], buildings: ['bunker', 'turret', 'rocketpit'], upgrades: ['hardened'], powers: ['frenzy'] },
    others: [{ name: 'US 2nd Brigade', faction: 'aegis', sub: 'armor' }],
    goals: () => [
      { id: 'bunkers', tier: P, text: 'Build 2 Fortified Bunkers in the pass', ...timed(240, built('bunker', 2)), at: [144, 168], hint: 'Select the Builder, press 0 and place bunkers across the pass. Garrison them with squads.' },
      { id: 'hold', tier: P, text: 'Hold until the evacuation is complete', ...survive(360), after: 0, at: [144, 178], hint: 'Hold the line. Battle Cry (frenzy) speeds up nearby infantry fire.' },
      { id: 'depot', tier: P, text: 'The valley depot must survive', ...protect('depot') },
      { id: 'ridgeGuns', tier: S, text: 'Silence the American guns on the western ridge', ...destroy('ridgeguns'), hidden: true, reveal: (r) => !!r.flags.guns, at: [64, 110] },
      { id: 'ridgeRig', tier: S, text: 'Capture the ridge-top oil rig', ...capture(64, 114), hidden: true, reveal: (r) => r.near(64, 114, 70) },
      { id: 'kills', tier: X, text: 'Destroy 40 enemy units', ...kills(40) },
    ],
    setup(r) {
      const f = r.foes[0], [ex, ez] = hqOf(r, f);
      base(r, ['barracks']); r.place('supplycenter', r.me, 144, 206, 'depot');
      army0(r, { rpg: 2 });
      [[-26, 18], [26, 18]].forEach(([dx, dz]) => r.place('turret', f, ex + dx, ez + dz)); r.spawn('tank', f, ex, ez + 26, 2);
    },
    tick(r) {
      const f = r.foes[0];
      r.every('wave', 70, 45, 9, (k) => {
        r.wave(f, { squad: 2 + (k >> 1), rpg: k >= 3 ? 1 + (k >> 2) : 0, tank: k >= 6 ? 1 + ((k - 6) >> 2) : 0, jeep: k % 3 === 2 ? 1 : 0 }, [130 + (k % 2) * 28, 64], [144, 220]);
        r.say(`Assault wave ${k + 1} is coming down the pass!`);
      });
      r.once('drop', r.w.time >= 170, () => { r.drop('squad', 3, 150, 226); r.say('Airdrop: three rifle squads behind the depot.'); });
      r.once('guns', r.w.time >= 210, () => { r.flags.guns = 1; r.spawn('howitzer', f, 60, 104, 2, 'ridgeguns'); r.spawn('squad', f, 70, 118, 2); r.cam(64, 110, 'Artillery on the western ridge! Find a way up and silence it.'); });
      r.once('last', r.visible(1) && r.w.time - r.s.rev[1] >= 300, () => r.say('One minute left. Hold!'));
    },
  },
  {
    id: 'mec1', campaign: 'mec', name: 'Sand Ghosts', kind: 'Stealth', faction: 'militia', sub: 'insurgents', map: 'm_viper', seed: 21, daynight: 'night', money: 0, base: false,
    date: '02 JUN · 01:40', location: { x: 556, y: 268, label: 'Viper Canyon' },
    brief: ['Viper Canyon, past midnight. The Chinese fuel depot at the eastern bend feeds their whole southern front.', 'No base, no reinforcements: a strike team of fighters, RPGs and two Sniper Cells.', 'Patrols walk the canyon floors and watch posts sweep their lights. Stay out of their sight; snipers can drop a patrol from beyond its view.', 'Destroy the depot, then get anyone you can back to the extraction point.'],
    unlock: { units: ['sniper'], buildings: [], upgrades: [], powers: [] },
    others: [{ name: 'PLA Canyon Garrison', faction: 'dominion', sub: 'shock' }],
    patrols: { pat1: [[110, 230], [150, 182], [206, 142], [150, 182]], pat2: [[214, 142], [252, 188], [284, 252], [252, 188]], pat3: [[150, 182], [120, 104], [150, 182]] },
    stealth: {
      watchers: ['pat1', 'pat2', 'pat3', 'powguard'], range: 34, cone: 110, towers: ['towers'], towerRange: 44,
      onAlarm(r) {
        const f = r.foes[0], c = center(r.live('team') as Unit[]);
        r.wave(f, { squad: 4 }, [236, 80], c); r.cam(...c, 'The garrison is roused. A reaction force is on its way!');
        for (const t of ['pat1', 'pat2', 'pat3']) r.w.orderMove(r.live(t) as Unit[], ...c, true);
      },
    },
    goals: () => [
      { id: 'junction', tier: P, text: 'Reach the canyon junction unseen', ...reach(150, 182, 16), at: [150, 182], hint: 'Move the team up the canyon. Watch the ALERT meter; snipers outrange the patrols.' },
      { id: 'depot', tier: P, text: 'Destroy the fuel depot', ...sabotage('fuel', 'team'), after: 0, at: [254, 206], hint: 'The depot sits at the eastern bend. Keep a team member beside a fuel tank for a few seconds to plant charges.' },
      { id: 'extract', tier: P, text: 'Get a survivor back to the extraction point', ...timed(240, reach(44, 276, 22, 'team')), after: 1, at: [44, 276] },
      { id: 'scouts', tier: S, text: 'Free the captured scouts', test: (r) => (!r.live('powguard').length && r.near(66, 56, 12) ? 'done' : undefined), hidden: true, reveal: (r) => r.near(66, 56, 60) },
      ...heroGoal('militia'),
      { id: 'ghost', tier: X, text: 'Never raise the alarm', ...noAlarm() },
    ],
    setup(r) {
      const f = r.foes[0];
      r.tag('team', r.units());
      r.tag('team', [...r.spawn('sniper', r.me, 64, 262, 2), ...r.spawn('rpg', r.me, 70, 270, 2)]);
      giveHero(r, 58, 268, ['hero', 'team']);
      for (const [x, z] of [[252, 200], [262, 214]]) r.place('warehouse', f, x, z, 'fuel');
      r.place('radar', f, 198, 186, 'towers'); r.place('radar', f, 160, 130, 'towers'); r.place('bunker', f, 236, 96);
      r.spawn('squad', f, 110, 230, 2, 'pat1'); r.spawn('squad', f, 214, 142, 2, 'pat2'); r.spawn('jeep', f, 218, 146, 1, 'pat2'); r.spawn('squad', f, 150, 182, 2, 'pat3');
      r.spawn('squad', f, 74, 64, 2, 'powguard'); r.spawn('squad', f, 248, 196, 2);
    },
    tick(r) {
      r.charges('fuel', 'team');
      r.once('scouts', r.st[3] === 'done', () => { r.spawn('squad', r.me, 66, 56, 3, 'team'); r.say('The scouts are free and join the team.'); });
      r.once('boom', r.st[1] === 'done', () => { r.cam(254, 206, 'The depot is burning! Get out before the garrison closes the canyon.'); r.wave(r.foes[0], { squad: 4, tank: 1 }, [236, 80], [150, 182]); });
    },
    lose: (r) => (r.total('team') && !r.live('team').length ? 'The strike team was lost.' : undefined),
  },
  {
    id: 'usa2', campaign: 'usa', name: 'Iron Rain', kind: 'Armored assault', faction: 'aegis', sub: 'strike', map: 'm_hollow', seed: 8, daynight: 'day', money: 2500,
    date: '21 JUN · 09:00', location: { x: 312, y: 232, label: 'Hollow Plateau' },
    brief: ['The Hollow Plateau. Chinese artillery parks on the table-land shell every road for twenty kilometres.', 'Supply Centers, Armor Depots and tanks are released to you. Build an economy, then an armoured fist.', 'Silence the guns before the twelve-minute window closes, take the plateau rigs, then hit their command post.'],
    unlock: { units: ['tank', 'jeep', 'truck', 'medic'], buildings: ['supplycenter', 'factory', 'radar'], upgrades: ['supplylines', 'plating', 'triage'], powers: ['repair'] },
    others: [{ name: 'PLA Artillery Group', faction: 'dominion', sub: 'rocket', ai: 'easy', money: 600, income: 0.8, wake: 420 }],
    goals: () => [
      { id: 'economy', tier: P, text: 'Build a Supply Center and an Armor Depot', ...builtAll(['supplycenter', 'factory']), hint: 'Supply Center (8) first; its truck hauls money. Then the Armor Depot (6).' },
      { id: 'tanks', tier: P, text: 'Field 4 Main Battle Tanks', ...army(4, ['tank']), after: 0, hint: 'Select the Armor Depot and press 2.' },
      { id: 'guns', tier: P, text: 'Destroy the three artillery parks on the plateau', ...timed(720, destroy('guns')), after: 1, at: [168, 148], hint: 'Ramps lead up from the south-west and north-east.' },
      { id: 'rigs', tier: P, text: 'Secure the plateau rigs: west, then north', ...inOrder([[128, 150], [176, 104]]), after: 2, at: [128, 150] },
      { id: 'cmdPost', tier: P, text: 'Destroy the Chinese command post', ...hqDown(), after: 3, at: [272, 48] },
      { id: 'pilot', tier: S, text: 'Rescue the downed pilot and bring her home', ...timed(180, escort('pilot', 48, 272, 26)), hidden: true, reveal: (r) => !!r.flags.pilot },
      ...upgrade('plating'),
      { id: 'fast', tier: X, text: 'Finish within 25:00', ...within(1500) },
    ],
    setup(r) {
      const f = r.foes[0];
      base(r, ['barracks']); army0(r, { squad: 1, rpg: 2, tank: 1 });
      for (const [x, z] of [[168, 150], [194, 128], [146, 174]]) r.place('emplacement', f, x, z, 'guns');
      r.place('bunker', f, 176, 170); r.spawn('squad', f, 170, 160, 4); r.spawn('tank', f, 190, 146, 1);
    },
    tick(r) {
      const f = r.foes[0];
      r.once('pilot', r.w.time >= 360, () => { r.flags.pilot = 1; for (const u of r.spawn('squad', r.me, 226, 214, 1, 'pilot')) u.inv = true; r.cam(226, 214, 'Mayday! Halo is down east of the plateau. Bring her home.'); });
      r.once('pilotWave', r.flags.pilot === 1 && r.units().some((u) => !r.s.tags.pilot?.includes(u.id) && Math.hypot(u.x - 226, u.z - 214) < 40), () => { for (const u of r.live('pilot') as Unit[]) u.inv = false; r.wave(f, { squad: 3 }, [262, 150], [226, 214]); r.say('Enemy squads are closing on the pilot!'); });
      r.every('heli', 540, 240, 3, (k) => { r.wave(f, { heli: 1 + (k >> 1) }, hqOf(r, f), hqOf(r, r.me)); r.say('Radar: enemy gunships inbound.'); });
      r.once('titan', r.st[2] === 'done', () => { const k = heroOf(r.p.faction); if (k) r.w.orderMove(r.spawn(k, r.me, 12, 272, 1, 'hero'), 110, 210); });
      r.once('wakeup', r.live('guns').length < 3, () => { r.wake(f); r.say('The Chinese commander knows we are coming.'); });
      r.once('alarm', r.visible(4) && r.near(272, 48, 80), () => { r.wave(f, { tank: 2, squad: 3 }, [250, 70], [230, 90]); r.say('Base alarm at the command post! Their guard is turning out.'); });
    },
  },
  {
    id: 'chn2', campaign: 'chn', name: "Dragon's Reach", kind: 'Escort · infiltration', faction: 'dominion', sub: 'rocket', map: 'm_isles', seed: 14, daynight: 'cycle', money: 3500,
    date: '08 JUL · 17:20', location: { x: 808, y: 236, label: 'Lotus Isles' },
    brief: ['The Lotus Isles. Americans have fortified the island in the lake and its two causeways.', 'Escort our survey team to the southern shore rig and hold it. Then a commando team goes in to blind the island radar.', 'Artillery, anti-air guns and the research bureau are released to you. Expect the Americans to blow a causeway.'],
    unlock: { units: ['howitzer', 'aa'], buildings: ['techlab', 'flak', 'emplacement'], upgrades: [], powers: ['barrage'] },
    others: [{ name: 'US Island Command', faction: 'aegis', sub: 'air', ai: 'medium', money: 1500, income: 0.9, wake: 240 }],
    patrols: { isl: [[244, 60], [264, 96], [236, 126], [206, 82]], cw: [[120, 92], [176, 92]] },
    stealth: {
      watchers: ['isl', 'cw'], range: 30, cone: 100, towers: ['radar'], towerRange: 46, active: (r) => !!r.flags.cmdo && r.st[2] === 'active',
      onAlarm(r) { r.wave(r.foes[0], { tank: 1, squad: 2 }, [230, 92], center(r.live('cmdo') as Unit[])); r.say('Commandos compromised! The island garrison is moving.'); },
    },
    goals: () => [
      { id: 'escort', tier: P, text: 'Escort the survey team to the southern shore rig', ...escort('vip', 228, 236), at: [228, 236], hint: 'The survey team (Builder) waits by your HQ. Keep it alive.' },
      { id: 'holdRig', tier: P, text: 'Hold the shore rig for 90 seconds', ...hold(228, 236, 90), after: 0, at: [228, 236] },
      { id: 'radar', tier: P, text: 'Commandos: destroy the island radar', ...sabotage('radar', 'cmdo'), after: 1, at: [250, 66], hint: 'The commandos landed north-west. Cross the west causeway unseen and stand by the radar to plant charges.' },
      { id: 'islandHq', tier: P, text: 'Destroy the island headquarters', ...hqDown(), after: 2, at: [228, 92] },
      { id: 'artillery', tier: S, text: 'Build a Heavy Artillery Park', ...built('emplacement') },
      ...heroGoal('dominion'),
      { id: 'kills', tier: X, text: 'Destroy 40 enemy units', ...kills(40) },
    ],
    setup(r) {
      const f = r.foes[0];
      base(r, ['barracks', 'supplycenter', 'factory']); army0(r, { squad: 2, rpg: 2, tank: 2 });
      r.spawn('builder', r.me, ...towardCenter(r, 18, 0, 0), 1, 'vip');
      r.place('radar', f, 252, 64, 'radar'); r.place('turret', f, 230, 150); r.place('turret', f, 214, 150);
      r.spawn('squad', f, 244, 60, 3, 'isl'); r.spawn('squad', f, 120, 92, 2, 'cw');
      giveHero(r, 60, 250);
    },
    tick(r) {
      const f = r.foes[0];
      r.charges('radar', 'cmdo');
      if (!r.visible(2)) r.every('ctr', 200, 110, 6, (k) => { r.wave(f, { tank: 1 + (k >> 1), squad: 3 }, [228, 140], [228, 236]); r.say('American counter-attack over the southern causeway!'); });
      r.once('cmdo', r.visible(2), () => {
        r.flags.cmdo = 1; if (!r.camp.flags.includes('causewaySaved')) r.blow(228, 186, 9);
        r.tag('cmdo', [...r.drop('sniper', 3, 56, 44), ...r.drop('rpg', 2, 64, 50)]);
        r.cam(228, 186, r.camp.flags.includes('causewaySaved') ? 'The causeway charges were wet. Commandos are down north-west of the lake.' : 'The Americans blew the southern causeway! Commandos are down north-west of the lake.');
      });
    },
  },
  {
    id: 'mec2', campaign: 'mec', name: 'Black Market', kind: 'Conquest', faction: 'militia', sub: 'smugglers', map: 'm_quarter', seed: 9, daynight: 'cycle', money: 4000,
    date: '30 JUL · 12:00', location: { x: 612, y: 212, label: 'The Old Quarter' },
    brief: ['The Old Quarter. Every smuggling route in the region runs through the walled district and its power plant.', 'A Chinese commander fights beside us for a share of the profits. The Americans and the loyalist army hold the east.', 'Open a Black Market to fund the war, take the district gate by gate, hold the plant, then break both enemy bases.'],
    unlock: { units: ['apc'], buildings: ['tunnel', 'market'], upgrades: ['trade', 'fiveyear', 'smuggler'], powers: [] },
    others: [{ name: "Voss's Brigade (rogue)", faction: 'aegis', sub: 'armor', ai: 'medium', money: 2500, wake: 120 }, { name: 'Red Lotus (ally)', faction: 'dominion', sub: 'horde', ai: 'medium', team: 0, money: 2000, income: 0.7, wake: 200 }, { name: 'Loyalist Army', faction: 'dominion', sub: 'shock', ai: 'medium', money: 2500, wake: 120 }],
    goals: () => [
      { id: 'market', tier: P, text: 'Open a Black Market', ...built('market'), hint: 'Markets need a Supply Center. They pay out every second.' },
      { id: 'district', tier: P, text: 'Seize the district: west rig, plant, east rig', ...inOrder([[122, 160], [160, 160], [198, 160]]), after: 0, at: [122, 160], hint: 'Enter through the west gate. Garrison the corner towers.' },
      { id: 'plant', tier: P, text: 'Hold the power plant for 2:00', ...hold(160, 160, 120), after: 1, at: [160, 160] },
      { id: 'hqs', tier: P, text: 'Destroy both enemy headquarters', ...hqDown(), after: 2, at: [276, 44] },
      { id: 'tunnel', tier: S, text: 'Dig a Tunnel Network (N)', ...built('tunnel') },
      ...upgrade('smuggler'), ...heroGoal('militia'),
      { id: 'ally', tier: X, text: 'Keep your ally in the fight', ...allyStands() },
    ],
    setup(r) {
      base(r, ['barracks', 'supplycenter', 'rocketpit', 'rocketpit']); army0(r, { squad: 2, rpg: 2, jeep: 2 }); r.spawn('builder', r.me, ...towardCenter(r, 16, 0, 1));
      giveHero(r, 70, 64);
      for (let o = -48; o <= 48; o += 10) if (Math.abs(o) > 14) for (const [x, z] of [[160 + o, 108], [160 + o, 212], [108, 160 + o], [212, 160 + o]]) r.place('warehouse', -1, x, z, undefined, true);
      for (const [x, z] of [[112, 112], [208, 112], [112, 208], [208, 208]]) r.place('tower', -1, x, z, undefined, true);
      for (const pid of r.foes) { const [x, z] = hqOf(r, pid), d = getFaction(r.w.players[pid].faction).defense; for (const [dx, dz] of [[-30, 10], [-14, 28], [-34, 32]]) r.place(d, pid, x + Math.abs(dx) * Math.sign(160 - x), z + dz * Math.sign(160 - z)); }
    },
    tick(r) {
      const [us, , loy] = r.foes.length === 2 ? [r.foes[0], 0, r.foes[1]] : [r.foes[0], 0, r.foes[0]];
      if (r.visible(2) && r.st[2] === 'active') r.every('qw', r.s.rev[2] + 15, 45, 3, () => { r.wave(us, { tank: 2, squad: 3 }, [240, 70], [160, 160]); r.wave(loy, { tank: 1, rpg: 3 }, [240, 250], [160, 160]); r.cam(160, 160, 'Both enemy armies are converging on the plant!'); });
      for (const pid of r.foes) r.once(`alarm${pid}`, r.near(...hqOf(r, pid), 80), () => { r.wave(pid, { squad: 3, rpg: 2 }, hqOf(r, pid), hqOf(r, pid)); r.say('Base alarm! Their garrison is turning out.'); });
      r.once('jeeps', r.w.time >= 300, () => { r.w.orderMove(r.spawn('jeep', r.me, 6, 40, 3), 60, 60); r.say('Smuggled in: three Technicals on the north road.'); });
    },
  },
];
// The braided campaign: hand-built missions first, design-stage ones compiled from story.ts, in date order.
export const MISSIONS: MissionDef[] = ORDER.flatMap((id) => BUILT.find((m) => m.id === id) ?? designDefs().find((m) => m.id === id) ?? []);
