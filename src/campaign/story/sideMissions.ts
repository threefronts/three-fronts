import type { Difficulty } from '../../sim/config';
import type { Features, PlaySpec } from '../features';
import type { FactionId, MissionId, SideId } from './ids';
import type { At, BuildingSpec, Effects, ForceSpec, ObjectiveSpec, Pt } from './specs';
import type { UnitKind } from '../../sim/config';

export interface SideMission {
  id: SideId; name: string; kind: string;
  after: MissionId | MissionId[]; next: MissionId; 
  faction: FactionId | 'pick'; sub: string; map: string; seed: number; daynight: 'day' | 'night' | 'cycle'; money: number; base: false;
  bounds: [number, number, number, number];   
  start: ForceSpec[]; hero?: boolean;          
  enemy: { faction: FactionId; sub: string; ai?: Difficulty; units: ForceSpec[]; buildings: BuildingSpec[]; patrols?: Record<string, Pt[]>; waves?: { at: number; units: { kind: UnitKind; n: number }[]; from: Pt; to: At }[]; orders?: { at: number; tag: string; to: At }[] };
  stealth?: { watchers: string[]; range: number; cone: number; towers?: string[]; towerRange?: number };
  objectives: ObjectiveSpec[];
  features?: Pick<Features, 'support' | 'mutate'>; grow?: PlaySpec['grow']; 
  brief: string[];
  onSuccess: Effects; onFail: Effects; onSkip: Effects;
  consequence: { success?: string; fail?: string; skip?: string }; 
}

export const SIDE_MISSIONS: SideMission[] = [
  { id: 'sm_wire', name: 'Cut the Wire', kind: 'Sabotage', after: 'usa1', next: 'chn1', faction: 'dominion', sub: 'horde', map: 'm_irongate', seed: 31, daynight: 'night', money: 0, base: false,
    bounds: [60, 20, 230, 170],
    start: [{ kind: 'squad', n: 3, at: [144, 160], tag: 'team' }, { kind: 'rpg', n: 2, at: [150, 162], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'armor', units: [{ kind: 'squad', n: 2, at: [120, 84] }, { kind: 'squad', n: 2, at: [170, 78] }, { kind: 'jeep', n: 1, at: [144, 100], tag: 'pat' }],
      buildings: [{ type: 'radar', at: [120, 80], tag: 'relay' }, { type: 'radar', at: [170, 74], tag: 'relay' }, { type: 'turret', at: [144, 60] }], patrols: { pat: [[110, 110], [180, 110]] } },
    objectives: [
      { tier: 'primary', text: 'Destroy both American relay stations', pred: 'destroy', args: ['relay'], limit: 360, at: [144, 78] },
      { tier: 'bonus', text: 'Lose no more than 2 units', pred: 'losses', args: [2] },
    ],
    brief: ['An American signal relay north of the pass times their assaults to the second.', 'Take a raiding party up the road at night and bring both masts down within six minutes.'],
    onSuccess: { flags: ['relayCut'], wavesDelayedBy: 40 }, onFail: { flags: ['relayIntact'], wavesDelayedBy: -15 }, onSkip: {},
    consequence: { success: 'vo.sm_wire.101', fail: 'vo.sm_wire.102' } },

  { id: 'sm_goatpath', name: 'The Goat Path', kind: 'Recon · capture', after: 'usa1', next: 'chn1', faction: 'dominion', sub: 'horde', map: 'm_irongate', seed: 32, daynight: 'day', money: 0, base: false,
    bounds: [10, 60, 150, 260],
    start: [{ kind: 'jeep', n: 2, at: [120, 240], tag: 'team' }, { kind: 'squad', n: 2, at: [110, 236], tag: 'team' }, { kind: 'rpg', n: 2, at: [114, 244], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'armor', units: [{ kind: 'squad', n: 3, at: [64, 118] }, { kind: 'rpg', n: 1, at: [70, 110] }], buildings: [] },
    objectives: [
      { tier: 'primary', text: 'Find the path up the western ridge', pred: 'reach', args: [40, 160, 14], at: [40, 160] },
      { tier: 'primary', text: 'Capture the ridge-top oil rig', pred: 'capture', args: [64, 114], after: 0, at: [64, 114] },
    ],
    brief: ['A shepherd says goats climb the western ridge above Iron Gate. Captain Zhao wants to see that path.', 'Find it, take the ridge rig, and leave a rocket team up there.'],
    onSuccess: { flags: ['ridgeScouted'], revealArea: ['ridge'], bonusUnits: [{ kind: 'rpg', n: 2, at: 'ridge', tag: 'ridgeTeam' }], pointOwned: [[64, 114]] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.sm_goatpath.101' } },

  { id: 'sm_longwalk', name: 'The Long Walk', kind: 'Escort refugees', after: 'chn1', next: 'mec1', faction: 'militia', sub: 'insurgents', map: 'm_viper', seed: 41, daynight: 'night', money: 0, base: false,
    bounds: [20, 120, 200, 300],
    start: [{ kind: 'truck', n: 3, at: [150, 182], tag: 'civ' }, { kind: 'squad', n: 2, at: [144, 190], tag: 'team' }, { kind: 'rpg', n: 1, at: [156, 190], tag: 'team' }],
    enemy: { faction: 'dominion', sub: 'shock', units: [{ kind: 'squad', n: 2, at: [110, 230], tag: 'pat1' }, { kind: 'jeep', n: 1, at: [130, 210], tag: 'pat2' }], buildings: [],
      patrols: { pat1: [[110, 230], [150, 182]], pat2: [[130, 210], [80, 250]] }, waves: [{ at: 180, units: [{ kind: 'squad', n: 3 }], from: [196, 140], to: [110, 230] }] },
    objectives: [
      { tier: 'primary', text: 'Get at least 2 refugee trucks to the canyon mouth', pred: 'escortN', args: ['civ', 44, 276, 22, 2], limit: 300, at: [44, 276] },
      { tier: 'bonus', text: 'All three trucks survive', pred: 'protect', args: ['civ'] },
    ],
    brief: ['Herder families still live in Viper Canyon. Auntie will not light a fire with them inside.', 'Walk their trucks out before dawn. The patrols will not ask who they are.'],
    onSuccess: { flags: ['civiliansOut'], alertTolerance: 1.25, revealArea: ['junction', { at: [110, 230], r: 30 }] }, onFail: { flags: ['civiliansLost'] }, onSkip: {},
    consequence: { success: 'vo.sm_longwalk.101', fail: 'vo.mec1.008' } },

  { id: 'sm_littlehawk', name: 'Little Hawk', kind: 'Rescue · stealth', after: 'chn1', next: 'mec1', faction: 'militia', sub: 'insurgents', map: 'm_viper', seed: 42, daynight: 'night', money: 0, base: false,
    bounds: [20, 20, 180, 200], hero: true,
    start: [{ kind: 'phantom', n: 1, at: [150, 182], tag: 'team' }, { kind: 'sniper', n: 1, at: [146, 186], tag: 'team' }],
    enemy: { faction: 'dominion', sub: 'shock', units: [{ kind: 'squad', n: 2, at: [74, 64], tag: 'guard' }, { kind: 'squad', n: 2, at: [118, 100], tag: 'pat3' }], buildings: [{ type: 'radar', at: [96, 76], tag: 'towers' }],
      patrols: { pat3: [[150, 182], [118, 100]] } },
    stealth: { watchers: ['guard', 'pat3'], range: 32, cone: 110, towers: ['towers'], towerRange: 40 },
    objectives: [
      { tier: 'primary', text: 'Eliminate the camp guards', pred: 'destroy', args: ['guard'], at: [74, 64] },
      { tier: 'primary', text: 'Lead the scouts to the rig hollow', pred: 'reach', args: [118, 100, 16, 'scouts'], after: 0, at: [118, 100] },
      { tier: 'bonus', text: 'Never raise the alarm', pred: 'noAlarm', args: [] },
    ],
    brief: ['Rafi\'s scout team was taken to a camp in the north-west of Viper Canyon.', 'Phantom goes in with one Sniper Cell. Quietly.'],
    onSuccess: { flags: ['scoutsFreed'], objectiveSkipped: ['scouts'], bonusUnits: [{ kind: 'squad', n: 3, at: 'start', tag: 'team' }], heroStartRank: 1 },
    onFail: { flags: ['scoutsMoved'], enemyExtra: [{ kind: 'squad', n: 2, at: 'scouts', tag: 'powguard' }] }, onSkip: {},
    consequence: { success: 'vo.sm_littlehawk.101', fail: 'vo.sm_littlehawk.102' } },

  { id: 'sm_spotters', name: 'Eyes on the Table', kind: 'Recon', after: 'mec1', next: 'usa2', faction: 'aegis', sub: 'strike', map: 'm_hollow', seed: 51, daynight: 'day', money: 0, base: false,
    bounds: [30, 60, 290, 300],
    start: [{ kind: 'jeep', n: 2, at: [60, 260], tag: 'team' }, { kind: 'sniper', n: 2, at: [64, 266], tag: 'team' }],
    enemy: { faction: 'dominion', sub: 'rocket', units: [{ kind: 'squad', n: 2, at: [120, 220], tag: 'pat' }, { kind: 'jeep', n: 1, at: [230, 190], tag: 'pat2' }, { kind: 'squad', n: 3, at: [168, 150] }], buildings: [{ type: 'emplacement', at: [168, 150] }],
      patrols: { pat: [[120, 220], [90, 180]], pat2: [[230, 190], [250, 130]] } },
    objectives: [
      { tier: 'primary', text: 'Plant spotter beacons below the plateau cliffs', pred: 'reachAll', args: [[[110, 196], [214, 196], [238, 120]]], at: [110, 196] },
      { tier: 'bonus', text: 'Lose no more than 1 unit', pred: 'losses', args: [1] },
    ],
    brief: ['Three gun parks on the Hollow Plateau. Our gunners can\'t hit what they can\'t see.', 'Get a recon team under the cliffs and plant laser beacons. Don\'t start a war doing it.'],
    onSuccess: { flags: ['gunsSpotted'], revealArea: ['plateau'], enemyStartPenalty: [{ tag: 'guns', hp: 0.6 }] }, onFail: { timerSlack: -60 }, onSkip: {},
    consequence: { success: 'vo.sm_spotters.101' } },

  { id: 'sm_halo', name: 'Halo\'s Wing', kind: 'Escort convoy', after: 'mec1', next: 'usa2', faction: 'aegis', sub: 'armor', map: 'm_ashford', seed: 52, daynight: 'day', money: 0, base: false,
    bounds: [0, 60, 288, 230],
    start: [{ kind: 'truck', n: 3, at: [20, 144], tag: 'fuel' }, { kind: 'tank', n: 2, at: [30, 150], tag: 'team' }, { kind: 'squad', n: 3, at: [30, 136], tag: 'team' }],
    enemy: { faction: 'militia', sub: 'insurgents', units: [{ kind: 'squad', n: 3, at: [174, 150] }, { kind: 'rpg', n: 2, at: [190, 120] }], buildings: [{ type: 'rocketpit', at: [196, 130] }],
      waves: [{ at: 90, units: [{ kind: 'squad', n: 3 }, { kind: 'rpg', n: 1 }], from: [150, 220], to: 'bridge' }, { at: 200, units: [{ kind: 'jeep', n: 2 }], from: [240, 150], to: 'rig' }] },
    objectives: [
      { tier: 'primary', text: 'Get at least 2 fuel trucks to Halo\'s pad at the rig', pred: 'escortN', args: ['fuel', 204, 92, 16, 2], at: [204, 92] },
      { tier: 'bonus', text: 'Deliver within 6:00', pred: 'within', args: [360] },
    ],
    brief: ['Halo flight is grounded at the Ashford rig with dry tanks.', 'Run three fuel trucks across the bridge. Insurgent leftovers still haunt the far bank.'],
    onSuccess: { flags: ['haloFueled'], startMoney: 500, allyHelp: [{ kind: 'heli', n: 2, at: 300, from: 'westRoad', to: 'plateau' }] },
    onFail: { enemyExtra: [{ kind: 'heli', n: 1, at: 'cmdPost' }] }, onSkip: {},
    consequence: { success: 'vo.sm_halo.101' } },

  { id: 'sm_ferryman', name: 'The Ferryman', kind: 'Capture · hold', after: 'usa2', next: 'chn2', faction: 'dominion', sub: 'rocket', map: 'm_isles', seed: 61, daynight: 'cycle', money: 400, base: false,
    bounds: [20, 100, 200, 300],
    start: [{ kind: 'squad', n: 4, at: [56, 220], tag: 'team' }, { kind: 'rpg', n: 2, at: [62, 226], tag: 'team' }, { kind: 'howitzer', n: 1, at: [50, 232], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'air', units: [{ kind: 'squad', n: 3, at: [96, 150] }, { kind: 'aa', n: 1, at: [104, 140] }], buildings: [{ type: 'turret', at: [108, 156] }],
      waves: [{ at: 120, units: [{ kind: 'heli', n: 2 }], from: [228, 92], to: [96, 150] }, { at: 200, units: [{ kind: 'squad', n: 3 }, { kind: 'tank', n: 1 }], from: [176, 92], to: [96, 150] }] },
    objectives: [
      { tier: 'primary', text: 'Capture the western shore rig', pred: 'capture', args: [96, 150], at: [96, 150] },
      { tier: 'primary', text: 'Hold the rig for 1:30', pred: 'hold', args: [96, 150, 90], after: 0, at: [96, 150] },
    ],
    brief: ['The western shore rig looks straight at the island.', 'Take it and hold it while the Research Bureau builds a spotting post. Expect helicopters.'],
    onSuccess: { flags: ['westShore'], pointOwned: [[96, 150]], bonusUnits: [{ kind: 'howitzer', n: 1, at: 'westRig' }], supplyDrop: { at: 120, money: 800, where: 'hq' } },
    onFail: { enemyExtra: [{ kind: 'heli', n: 1, at: 'island' }] }, onSkip: {},
    consequence: { success: 'vo.sm_ferryman.101' } },

  { id: 'sm_wetpowder', name: 'Wet Powder', kind: 'Stealth · sabotage', after: 'usa2', next: 'chn2', faction: 'dominion', sub: 'rocket', map: 'm_isles', seed: 62, daynight: 'night', money: 0, base: false,
    bounds: [150, 150, 300, 300],
    start: [{ kind: 'sniper', n: 2, at: [270, 280], tag: 'team' }, { kind: 'rpg', n: 1, at: [276, 284], tag: 'team' }, { kind: 'squad', n: 1, at: [264, 284], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'air', units: [{ kind: 'squad', n: 2, at: [228, 200], tag: 'cw' }, { kind: 'squad', n: 2, at: [210, 236], tag: 'shore' }], buildings: [{ type: 'turret', at: [214, 160] }, { type: 'radar', at: [244, 170], tag: 'towers' }],
      patrols: { cw: [[228, 176], [228, 214]], shore: [[200, 236], [260, 240]] } },
    stealth: { watchers: ['cw', 'shore'], range: 30, cone: 100, towers: ['towers'], towerRange: 40 },
    objectives: [
      { tier: 'primary', text: 'Soak the three demolition charges on the southern causeway', pred: 'defuse', args: ['charges', 'team'], at: [228, 186] },
      { tier: 'primary', text: 'Do not raise the alarm', pred: 'noAlarm', args: [] },
    ],
    brief: ['The Americans have wired the southern causeway to blow the moment we commit.', 'Su Lian\'s sappers swim in at night and make sure the button does nothing.'],
    onSuccess: { flags: ['causewaySaved'] }, onFail: { flags: ['saboteursCaught'], enemyAlertStart: true, enemyWakeDelay: [{ side: 0, secs: -240 }] }, onSkip: {},
    consequence: { success: 'vo.sm_wetpowder.101', fail: 'vo.sm_wetpowder.102' } },

  { id: 'sm_magpie', name: 'Catch the Magpie', kind: 'Escort informant', after: 'chn2', next: 'mec2', faction: 'militia', sub: 'smugglers', map: 'm_viper', seed: 71, daynight: 'night', money: 0, base: false,
    bounds: [20, 120, 260, 300], hero: true,
    start: [{ kind: 'phantom', n: 1, at: [60, 266], tag: 'team' }, { kind: 'squad', n: 3, at: [66, 270], tag: 'team' }, { kind: 'jeep', n: 2, at: [54, 276], tag: 'team' }, { kind: 'builder', n: 1, at: [198, 186], tag: 'vip' }],
    enemy: { faction: 'aegis', sub: 'strike', units: [{ kind: 'squad', n: 2, at: [210, 150] }], buildings: [],
      waves: [{ at: 120, units: [{ kind: 'jeep', n: 2 }, { kind: 'squad', n: 4 }], from: [276, 44], to: 'towerA' }, { at: 240, units: [{ kind: 'squad', n: 3 }, { kind: 'sniper', n: 1 }], from: [290, 270], to: [150, 182] }] },
    objectives: [
      { tier: 'primary', text: 'Reach Magpie at the old radar mast', pred: 'reach', args: [198, 186, 14], at: [198, 186] },
      { tier: 'primary', text: 'Bring Magpie to the canyon mouth', pred: 'escort', args: ['vip', 44, 276, 22], after: 0, at: [44, 276] },
    ],
    brief: ['Magpie is hiding at the old radar mast and the Lantern\'s contractors are on the way.', 'They sold us a fire. They also know where the auction is.'],
    onSuccess: { flags: ['magpieSaved'], extraUnlock: { powers: ['reveal'] }, revealArea: ['usHq', 'loyalHq'] }, onFail: { flags: ['magpieDead'] }, onSkip: {},
    consequence: { success: 'vo.sm_magpie.101', fail: 'vo.mec2.008' } },

  { id: 'sm_paymaster', name: 'The Paymaster', kind: 'Ambush · assassination', after: 'chn2', next: 'mec2', faction: 'militia', sub: 'smugglers', map: 'm_quarter', seed: 72, daynight: 'cycle', money: 300, base: false,
    bounds: [180, 20, 310, 300],
    start: [{ kind: 'rpg', n: 3, at: [214, 210], tag: 'team' }, { kind: 'squad', n: 2, at: [220, 216], tag: 'team' }, { kind: 'sniper', n: 1, at: [208, 204], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'armor', units: [{ kind: 'jeep', n: 1, at: [276, 290], tag: 'paymaster' }, { kind: 'truck', n: 2, at: [270, 296], tag: 'payroll' }, { kind: 'tank', n: 1, at: [282, 296] }, { kind: 'squad', n: 2, at: [276, 120] }],
      buildings: [], orders: [{ at: 20, tag: 'paymaster', to: [276, 60] }, { at: 20, tag: 'payroll', to: [276, 60] }] },
    objectives: [
      { tier: 'primary', text: 'Kill the paymaster before the convoy reaches the US garrison', pred: 'intercept', args: ['paymaster', 276, 60, 18], at: [276, 160] },
      { tier: 'bonus', text: 'Destroy both payroll trucks', pred: 'destroy', args: ['payroll'] },
    ],
    brief: ['Voss pays his men in cash, by convoy, up the east road of the Old Quarter.', 'Ambush it. Kill the paymaster. Whatever falls off the trucks is ours.'],
    onSuccess: { flags: ['paymasterDown'], startMoney: 600, enemyMoney: [{ side: 0, delta: -1500 }], enemyWakeDelay: [{ side: 0, secs: 90 }] },
    onFail: { enemyMoney: [{ side: 0, delta: 500 }] }, onSkip: {},
    consequence: { success: 'vo.sm_paymaster.101' } },
  { id: 'sm_dryfeet', name: 'Dry Feet', kind: 'Recon', after: 'chn3', next: 'chn4', faction: 'dominion', sub: 'rocket', map: 'm_wending', seed: 81, daynight: 'night', money: 0, base: false,
    bounds: [170, 150, 384, 384],
    start: [{ kind: 'jeep', n: 2, at: [340, 300], tag: 'team' }, { kind: 'squad', n: 3, at: [346, 306], tag: 'team' }],
    enemy: { faction: 'dominion', sub: 'shock', units: [{ kind: 'squad', n: 2, at: [192, 220], tag: 'pat' }, { kind: 'squad', n: 2, at: [250, 310] }], buildings: [{ type: 'bunker', at: [250, 310] }], patrols: { pat: [[192, 220], [192, 340]] } },
    objectives: [
      { tier: 'primary', text: 'Mark the three fords and their high rocks', pred: 'reachAll', args: [[[200, 220], [188, 290], [196, 350]]], at: [200, 220] },
      { tier: 'bonus', text: 'Lose no units', pred: 'losses', args: [0] },
    ],
    brief: ['Gao will flood the Wending riverbed the moment we cross it.', 'Zhao\'s scouts go in tonight to mark every ford and every rock that stays dry.'],
    onSuccess: { flags: ['fordsMarked'], revealArea: ['riverbed'] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.chn4.005' } },

  { id: 'sm_letters', name: 'Letters Home', kind: 'Intercept courier', after: 'chn4', next: 'chn5', faction: 'dominion', sub: 'horde', map: 'm_irongate', seed: 82, daynight: 'night', money: 0, base: false,
    bounds: [0, 20, 230, 270],
    start: [{ kind: 'jeep', n: 2, at: [144, 200], tag: 'team' }, { kind: 'squad', n: 2, at: [150, 206], tag: 'team' }, { kind: 'rpg', n: 2, at: [138, 206], tag: 'team' }],
    enemy: { faction: 'dominion', sub: 'shock', units: [{ kind: 'jeep', n: 1, at: [144, 60], tag: 'courier' }, { kind: 'squad', n: 2, at: [150, 64] }, { kind: 'tank', n: 1, at: [138, 64] }], buildings: [], orders: [{ at: 15, tag: 'courier', to: [10, 64] }] },
    objectives: [
      { tier: 'primary', text: 'Stop the loyalist courier before he leaves the pass', pred: 'intercept', args: ['courier', 10, 64, 14], at: [80, 70] },
      { tier: 'bonus', text: 'Within 4:00', pred: 'within', args: [240] },
    ],
    brief: ['A loyalist courier rides the Iron Gate road tonight.', 'Dr. Bao has slipped a coded letter into his bag. Stop the courier and the letter is ours.'],
    onSuccess: { flags: ['arsenalMapped'], revealArea: [{ at: [80, 120], r: 40 }] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.chn5.006' } },

  { id: 'sm_flightline', name: 'Flightline', kind: 'Stealth sabotage', after: 'usa3', next: 'usa4', faction: 'aegis', sub: 'armor', map: 'm_wending', seed: 83, daynight: 'night', money: 0, base: false,
    bounds: [0, 40, 200, 340],
    start: [{ kind: 'squad', n: 3, at: [30, 200], tag: 'team' }, { kind: 'sniper', n: 2, at: [36, 206], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'strike', units: [{ kind: 'squad', n: 2, at: [74, 66], tag: 'g1' }, { kind: 'squad', n: 2, at: [64, 256], tag: 'g2' }, { kind: 'squad', n: 2, at: [126, 316], tag: 'g3' }], buildings: [{ type: 'radar', at: [70, 60], tag: 'masts' }, { type: 'radar', at: [60, 260], tag: 'masts' }, { type: 'radar', at: [130, 320], tag: 'masts' }] },
    stealth: { watchers: ['g1', 'g2', 'g3'], range: 30, cone: 100, towers: ['masts'], towerRange: 36 },
    objectives: [
      { tier: 'primary', text: 'Destroy the three radar masts feeding the AA nests', pred: 'destroy', args: ['masts'], at: [60, 260] },
      { tier: 'bonus', text: 'Never raise the alarm', pred: 'noAlarm', args: [] },
    ],
    brief: ['The AA nests on the dam\'s west cliffs aim with three radar masts.', 'A Ranger team climbs up tonight. No masts, no aim.'],
    onSuccess: { flags: ['aaBlind'], enemyStartPenalty: [{ tag: 'aa', hp: 0.5 }] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.usa4.005' } },

  { id: 'sm_witness', name: 'The Witness', kind: 'Extraction', after: 'usa4', next: 'usa5', faction: 'aegis', sub: 'armor', map: 'm_merrow', seed: 84, daynight: 'day', money: 0, base: false,
    bounds: [20, 130, 270, 330],
    start: [{ kind: 'jeep', n: 2, at: [60, 300], tag: 'team' }, { kind: 'squad', n: 3, at: [66, 306], tag: 'team' }, { kind: 'squad', n: 1, at: [190, 190], tag: 'vip' }],
    enemy: { faction: 'aegis', sub: 'armor', units: [{ kind: 'squad', n: 2, at: [170, 200], tag: 'sweep1' }, { kind: 'squad', n: 2, at: [210, 230], tag: 'sweep2' }], buildings: [],
      patrols: { sweep1: [[150, 170], [210, 170]], sweep2: [[210, 230], [150, 240]] }, waves: [{ at: 90, units: [{ kind: 'jeep', n: 2 }, { kind: 'squad', n: 3 }], from: [300, 60], to: [190, 190] }] },
    objectives: [
      { tier: 'primary', text: 'Reach the defector in the harbour town', pred: 'reach', args: [190, 190, 12, 'team'], at: [190, 190] },
      { tier: 'primary', text: 'Bring him back to the southern hills', pred: 'escort', args: ['vip', 60, 300, 22], after: 0, at: [60, 300] },
    ],
    brief: ['A Brigade sergeant is hiding in Port Merrow. He knows how Voss plans his next attack.', 'Voss\'s people are sweeping the town. Get to him first.'],
    onSuccess: { flags: ['defectorSafe'], wavesDelayedBy: 30, bonusUnits: [{ kind: 'squad', n: 4, at: 'hq', tag: 'volunteers' }] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.usa5.006' } },

  { id: 'sm_tunnels', name: 'Grandfather\'s Tunnels', kind: 'Capture · hold', after: 'mec3', next: 'mec4', faction: 'militia', sub: 'insurgents', map: 'm_ironline', seed: 85, daynight: 'night', money: 0, base: false,
    bounds: [100, 150, 320, 360],
    start: [{ kind: 'builder', n: 2, at: [140, 330], tag: 'team' }, { kind: 'squad', n: 4, at: [146, 330], tag: 'team' }, { kind: 'rpg', n: 2, at: [134, 330], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'strike', units: [{ kind: 'squad', n: 3, at: [200, 300] }], buildings: [],
      waves: [{ at: 60, units: [{ kind: 'squad', n: 3 }, { kind: 'jeep', n: 1 }], from: [340, 340], to: [200, 300] }, { at: 150, units: [{ kind: 'squad', n: 4 }, { kind: 'tank', n: 1 }], from: [340, 340], to: [200, 300] }] },
    objectives: [
      { tier: 'primary', text: 'Take the old tunnel junction', pred: 'capture', args: [200, 300], at: [200, 300] },
      { tier: 'primary', text: 'Hold it for 3:00 while the builders shore up the tunnels', pred: 'hold', args: [200, 300, 180], after: 0, at: [200, 300] },
    ],
    brief: ['Rafi\'s grandfather dug smuggling tunnels under the Iron Line. Lantern rail guards sit on the entrance.', 'Take it and hold it. Two tunnel mouths by the line could win us the train.'],
    onSuccess: { flags: ['tunnelsReady'], bonusBuildings: [{ type: 'tunnel', at: [110, 280] }, { type: 'tunnel', at: [260, 190] }] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.mec4.005' } },

  { id: 'sm_lamplighter', name: 'Lamplighter', kind: 'Steal intel · stealth', after: 'mec4', next: 'mec5', faction: 'militia', sub: 'smugglers', map: 'm_corvo', seed: 86, daynight: 'night', money: 0, base: false,
    bounds: [10, 200, 200, 352], hero: true,
    start: [{ kind: 'phantom', n: 1, at: [30, 320], tag: 'team' }, { kind: 'sniper', n: 1, at: [34, 326], tag: 'team' }],
    enemy: { faction: 'aegis', sub: 'strike', units: [{ kind: 'squad', n: 2, at: [60, 280], tag: 'pat' }, { kind: 'squad', n: 2, at: [110, 250], tag: 'crew' }], buildings: [{ type: 'warehouse', at: [110, 250], tag: 'boathouse' }], patrols: { pat: [[60, 280], [140, 240]] } },
    stealth: { watchers: ['pat', 'crew'], range: 30, cone: 100 },
    objectives: [
      { tier: 'primary', text: 'Steal the sea-gate codebook from the boathouse', pred: 'custom', args: ['stealCodes', 'boathouse', 6], at: [110, 250] },
      { tier: 'primary', text: 'Slip back to the boats', pred: 'reach', args: [20, 330, 16, 'team'], after: 0, at: [20, 330] },
      { tier: 'bonus', text: 'Never raise the alarm', pred: 'noAlarm', args: [] },
    ],
    brief: ['The Lantern\'s boat crews carry the Corvo sea-gate codes in a boathouse in the village.', 'Phantom and Su go in and come out again before anyone wakes.'],
    onSuccess: { flags: ['codesStolen'], revealArea: ['seaGate'] }, onFail: { alertTolerance: 0.8 }, onSkip: {},
    consequence: { success: 'vo.mec5.004' } },

  { id: 'sm_threeflags', name: 'Three Flags', kind: 'Hold relay (any faction)', after: ['usa5', 'chn5', 'mec5'], next: 'red1', faction: 'pick', sub: '', map: 'm_isles', seed: 87, daynight: 'cycle', money: 500, base: false,
    bounds: [100, 20, 320, 200],
    start: [{ kind: 'squad', n: 4, at: [130, 92], tag: 'team' }, { kind: 'rpg', n: 2, at: [136, 98], tag: 'team' }, { kind: 'tank', n: 2, at: [124, 98], tag: 'team' }],
    enemy: { faction: 'militia', sub: 'smugglers', units: [{ kind: 'squad', n: 4, at: [228, 92] }, { kind: 'aa', n: 1, at: [236, 100] }], buildings: [{ type: 'rocketpit', at: [244, 80] }],
      waves: [{ at: 60, units: [{ kind: 'heli', n: 2 }], from: [300, 30], to: [228, 92] }, { at: 150, units: [{ kind: 'squad', n: 4 }, { kind: 'tank', n: 1 }], from: [300, 160], to: [228, 92] }] },
    objectives: [
      { tier: 'primary', text: 'Take the relay islet', pred: 'reach', args: [228, 92, 16], at: [228, 92] },
      { tier: 'primary', text: 'Hold the relay for 2:00', pred: 'custom', args: ['holdArea', 228, 92, 16, 120], after: 0, at: [228, 92] },
    ],
    brief: ['Three armies, three radio nets, no common language.', 'A Lantern relay on a Grey Sea islet can bridge them. Take it and keep it on air.'],
    onSuccess: { flags: ['jointNet'] }, onFail: {}, onSkip: {},
    consequence: { success: 'vo.sm_threeflags.101' } },
  { id: 'sm_cutline', name: 'Cut the Ashford Line', kind: 'Demolition · air support', after: 'mec1', next: 'usa2', faction: 'aegis', sub: 'strike', map: 'm_ashford', seed: 41, daynight: 'day', money: 0, base: false,
    bounds: [40, 110, 170, 180], grow: { on: 'objective:0:done', rect: [0, 0, 288, 288], text: 'The bridge is down. Scouts can see the whole valley now.' },
    start: [{ kind: 'squad', n: 5, at: [62, 150], tag: 'team' }, { kind: 'rpg', n: 2, at: [66, 156], tag: 'team' }],
    enemy: { faction: 'dominion', sub: 'horde', units: [{ kind: 'squad', n: 3, at: [206, 118], tag: 'guard' }], buildings: [{ type: 'bunker', at: [206, 118] }],
      waves: [{ at: 150, units: [{ kind: 'squad', n: 2 }], from: [244, 150], to: [152, 144] }] },
    features: {
      mutate: [{ on: 'objective:0:done', blow: [152, 144, 8], text: 'Engineers blew the bridge. The armour column is stuck on the far bank.' }],
      support: [{ kind: 'drop', every: 100, first: 60, at: [60, 140], n: 2, text: 'Ranger reinforcements are dropping on the near bank.' }, { kind: 'strike', every: 60, first: 40, at: [206, 118], max: 4, text: 'Air strike on the far-bank garrison!' }],
    },
    objectives: [
      { tier: 'primary', text: 'Clear the garrison on the far bank', pred: 'destroy', args: ['guard'], limit: 420, at: [206, 118] },
      { tier: 'primary', text: 'Capture the west rig (air support on call)', pred: 'capture', args: [96, 214], after: 0, at: [96, 214] },
      { tier: 'bonus', text: 'Lose no more than 4 units', pred: 'losses', args: [4] },
    ],
    brief: ['Dominion armour is massing on the far bank of the Ashford river.', 'Clear the bridge garrison, then cut the bridge behind you. Air strikes and drops are on a timer while you work.', 'Once the bridge is down, the valley opens up. Take the west rig before the column breaks through.'],
    onSuccess: { flags: ['bridgeCut'] }, onFail: {}, onSkip: {},
    consequence: {} },
];
