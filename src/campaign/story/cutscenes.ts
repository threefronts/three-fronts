import type { Ease, MissionId, Trigger } from './ids';

export type MapFraction = { fx: number; fz: number };
export type Where = string | MapFraction;
export interface Shot {
  at: Where; dur: number; ease: Ease;
  zoom: number; zoomTo?: number;   
  yaw: number; yawTo?: number;     
  pitch?: number;                  
  pan?: Where;                     
  caption?: string;                
  lines?: string[];                
  ending?: boolean;                
  shake?: number;                  
}
export interface Cutscene {
  id: string; mission: MissionId; kind: 'intro' | 'beat' | 'outro-win' | 'outro-lose';
  trigger: Trigger;
  letterbox: boolean; letterboxFade: number; 
  fadeFromBlack?: number; fadeToBlack?: number;
  skippable: true;      
  pauseSim: boolean;    
  shots: Shot[];
}
const cs = (mission: MissionId, kind: Cutscene['kind'], name: string, trigger: Trigger, shots: Shot[], o: Partial<Cutscene> = {}): Cutscene =>
  ({ id: `cs.${mission}.${name}`, mission, kind, trigger, letterbox: true, letterboxFade: kind === 'beat' ? 0.4 : 0.8, skippable: true, pauseSim: kind !== 'beat', shots, ...o });

export const CUTSCENES: Record<MissionId, Cutscene[]> = {
  usa1: [
    cs('usa1', 'intro', 'intro', 'intro', [
      { at: { fx: 0.5, fz: 0.5 }, zoom: 190, zoomTo: 160, yaw: 20, yawTo: 40, pitch: 52, dur: 6, ease: 'inOut', caption: 'Ashford Valley — 06:10', lines: ['vo.usa1.001'] },
      { at: 'bridge', pan: 'picket', zoom: 60, yaw: 70, dur: 4.5, ease: 'inOut', lines: ['vo.usa1.004'] },
      { at: 'rig', zoom: 70, zoomTo: 55, yaw: 110, yawTo: 130, dur: 4, ease: 'out', caption: 'Oil rig · insurgent held' },
      { at: 'hq', zoom: 55, zoomTo: 70, yaw: 45, dur: 6, ease: 'out', caption: 'Forward HQ · 1st Rangers', lines: ['vo.usa1.002', 'vo.usa1.003'] },
    ], { fadeFromBlack: 1.5 }),
    cs('usa1', 'beat', 'crate', 'objective:rig:done', [{ at: 'rig', zoom: 32, yaw: 200, yawTo: 230, pitch: 30, dur: 5, ease: 'inOut', lines: ['vo.usa1.009', 'vo.usa1.010'] }]),
    cs('usa1', 'beat', 'rally', 'event:rally', [{ at: 'westRoad', pan: 'bridge', zoom: 60, yaw: 45, dur: 4, ease: 'inOut', lines: ['vo.usa1.011'] }]),
    cs('usa1', 'outro-win', 'win', 'win', [
      { at: 'camp', zoom: 60, yaw: 45, yawTo: 100, dur: 5, ease: 'inOut', lines: ['vo.usa1.018'] },
      { at: 'rig', zoom: 28, zoomTo: 22, yaw: 210, pitch: 30, dur: 6, ease: 'out', caption: 'Ashford Valley — secured', lines: ['vo.usa1.019'] },
    ], { fadeToBlack: 1.5 }),
    cs('usa1', 'outro-lose', 'lose', 'lose', [{ at: 'hq', zoom: 90, zoomTo: 120, yaw: 45, dur: 6, ease: 'in', lines: ['vo.usa1.020'] }], { fadeToBlack: 2 }),
  ],
  chn1: [
    cs('chn1', 'intro', 'intro', 'intro', [
      { at: 'passNorth', pan: 'passMouth', zoom: 120, yaw: 0, pitch: 45, dur: 6, ease: 'inOut', caption: 'Iron Gate Pass — 14:30', lines: ['vo.chn1.001'] },
      { at: 'depot', zoom: 45, yaw: 160, yawTo: 190, dur: 5, ease: 'inOut', caption: 'Valley depot · evacuation in progress', lines: ['vo.chn1.002', 'vo.chn1.003'] },
      { at: 'enemyHq', zoom: 70, yaw: 0, dur: 4.5, ease: 'out', caption: 'US 2nd Brigade', lines: ['vo.chn1.004'] },
      { at: 'passMouth', zoom: 60, zoomTo: 70, yaw: 45, dur: 4, ease: 'out', lines: ['vo.chn1.005'] },
    ], { fadeFromBlack: 1.5 }),
    cs('chn1', 'beat', 'guns', 'event:guns', [{ at: 'ridge', zoom: 50, yaw: 300, yawTo: 320, dur: 4, ease: 'inOut', shake: 0.6, lines: ['vo.chn1.010'] }]),
    cs('chn1', 'beat', 'drop', 'event:drop', [{ at: 'drop', zoom: 45, yaw: 45, dur: 3, ease: 'out', lines: ['vo.chn1.009'] }]),
    cs('chn1', 'outro-win', 'win', 'win', [
      { at: 'depot', pan: 'hq', zoom: 50, yaw: 180, dur: 5, ease: 'inOut', caption: 'Iron Gate Pass — 14:42', lines: ['vo.chn1.020', 'vo.chn1.021'] },
      { at: 'passMouth', zoom: 80, zoomTo: 110, yaw: 0, dur: 6, ease: 'in', lines: ['vo.chn1.022'] },
    ], { fadeToBlack: 1.5 }),
    cs('chn1', 'outro-lose', 'lose', 'lose', [{ at: 'depot', zoom: 50, zoomTo: 90, yaw: 180, dur: 6, ease: 'in', shake: 0.4, lines: ['vo.chn1.023'] }], { fadeToBlack: 2 }),
  ],
  mec1: [
    cs('mec1', 'intro', 'intro', 'intro', [
      { at: { fx: 0.5, fz: 0.5 }, zoom: 200, yaw: 225, yawTo: 245, pitch: 60, dur: 6, ease: 'inOut', caption: 'Viper Canyon — 01:40', lines: ['vo.mec1.001'] },
      { at: 'depot', zoom: 50, zoomTo: 40, yaw: 200, dur: 5, ease: 'inOut', caption: 'PLA fuel depot', lines: ['vo.mec1.002', 'vo.mec1.003'] },
      { at: 'towerA', pan: 'junction', zoom: 55, yaw: 250, dur: 5, ease: 'inOut', lines: ['vo.mec1.004'] },
      { at: 'start', zoom: 40, zoomTo: 70, yaw: 45, dur: 4, ease: 'out', caption: 'Strike team · Sand Ghosts' },
    ], { fadeFromBlack: 2 }),
    cs('mec1', 'beat', 'alarm', 'event:alarm', [{ at: 'bunker', zoom: 60, yaw: 45, dur: 2.5, ease: 'out', lines: ['vo.mec1.011'] }]),
    cs('mec1', 'beat', 'boom', 'event:boom', [{ at: 'depot', zoom: 45, zoomTo: 65, yaw: 210, yawTo: 240, dur: 4, ease: 'out', shake: 1, lines: ['vo.mec1.013', 'vo.mec1.014'] }]),
    cs('mec1', 'outro-win', 'win', 'win', [
      { at: 'extraction', zoom: 40, yaw: 45, yawTo: 70, dur: 5, ease: 'inOut', lines: ['vo.mec1.019', 'vo.mec1.020'] },
      { at: 'depot', zoom: 90, zoomTo: 120, yaw: 225, dur: 6, ease: 'in', caption: 'Viper Canyon — 02:31', lines: ['vo.mec1.021', 'vo.mec1.022'] },
    ], { fadeToBlack: 2 }),
    cs('mec1', 'outro-lose', 'lose', 'lose', [{ at: 'junction', zoom: 70, zoomTo: 110, yaw: 225, dur: 6, ease: 'in', lines: ['vo.mec1.023'] }], { fadeToBlack: 2 }),
  ],
  usa2: [
    cs('usa2', 'intro', 'intro', 'intro', [
      { at: 'plateau', zoom: 200, zoomTo: 170, yaw: 45, yawTo: 65, pitch: 50, dur: 6, ease: 'inOut', caption: 'Hollow Plateau — 09:00', lines: ['vo.usa2.001'] },
      { at: 'gunA', pan: 'gunB', zoom: 45, yaw: 200, dur: 5, ease: 'inOut', shake: 0.3, caption: 'PLA artillery parks', lines: ['vo.usa2.002', 'vo.usa2.003'] },
      { at: 'rampSW', zoom: 60, yaw: 20, dur: 4, ease: 'inOut', caption: 'South-west ramp' },
      { at: 'hq', zoom: 60, zoomTo: 70, yaw: 45, dur: 4, ease: 'out', lines: ['vo.usa2.004'] },
    ], { fadeFromBlack: 1.5 }),
    cs('usa2', 'beat', 'pilot', 'event:pilot', [{ at: 'pilot', zoom: 40, yaw: 120, yawTo: 150, dur: 4, ease: 'out', shake: 0.5, lines: ['vo.usa2.012'] }]),
    cs('usa2', 'beat', 'titan', 'event:titan', [{ at: 'westRoad', zoom: 30, zoomTo: 45, yaw: 60, pitch: 25, dur: 4, ease: 'out', shake: 0.3, lines: ['vo.usa2.018'] }]),
    cs('usa2', 'outro-win', 'win', 'win', [
      { at: 'cmdPost', zoom: 45, yaw: 0, yawTo: 40, dur: 6, ease: 'inOut', lines: ['vo.usa2.021'] },
      { at: 'plateau', zoom: 140, zoomTo: 180, yaw: 45, dur: 6, ease: 'in', caption: 'Hollow Plateau — secured', lines: ['vo.usa2.022'] },
    ], { fadeToBlack: 1.5 }),
    cs('usa2', 'outro-lose', 'lose', 'lose', [{ at: 'gunA', zoom: 60, zoomTo: 100, yaw: 200, dur: 6, ease: 'in', shake: 0.5, lines: ['vo.usa2.023'] }], { fadeToBlack: 2 }),
  ],
  chn2: [
    cs('chn2', 'intro', 'intro', 'intro', [
      { at: 'island', zoom: 180, zoomTo: 150, yaw: 200, yawTo: 230, pitch: 48, dur: 6, ease: 'inOut', caption: 'Lotus Isles — 17:20', lines: ['vo.chn2.001'] },
      { at: 'westCauseway', pan: 'southCauseway', zoom: 80, yaw: 250, dur: 5, ease: 'inOut', lines: ['vo.chn2.002'] },
      { at: 'radar', zoom: 40, yaw: 210, yawTo: 240, dur: 4, ease: 'inOut', caption: 'Island radar' },
      { at: 'hq', zoom: 35, zoomTo: 50, yaw: 45, pitch: 28, dur: 4, ease: 'out', lines: ['vo.chn2.003'] },
      { at: 'shoreRig', pan: 'hq', zoom: 70, yaw: 45, dur: 5, ease: 'out', lines: ['vo.chn2.004', 'vo.chn2.005'] },
    ], { fadeFromBlack: 1.5 }),
    cs('chn2', 'beat', 'causeway', 'event:cmdo', [
      { at: 'southCauseway', zoom: 45, yaw: 270, dur: 3.5, ease: 'out', shake: 1, lines: ['vo.chn2.010', 'vo.chn2.011', 'vo.chn2.012'] },
      { at: 'cmdoDrop', zoom: 40, yaw: 45, dur: 3, ease: 'out' },
    ]),
    cs('chn2', 'outro-win', 'win', 'win', [
      { at: 'island', zoom: 40, yaw: 200, yawTo: 260, dur: 6, ease: 'inOut', lines: ['vo.chn2.020', 'vo.chn2.021'] },
      { at: 'island', zoom: 120, zoomTo: 170, yaw: 260, dur: 7, ease: 'in', caption: 'Lotus Isles — 18:05', lines: ['vo.chn2.022', 'vo.chn2.023'] },
    ], { fadeToBlack: 2 }),
    cs('chn2', 'outro-lose', 'lose', 'lose', [{ at: 'shoreRig', zoom: 60, zoomTo: 110, yaw: 45, dur: 6, ease: 'in', lines: ['vo.chn2.024'] }], { fadeToBlack: 2 }),
  ],
  mec2: [
    cs('mec2', 'intro', 'intro', 'intro', [
      { at: 'plant', zoom: 200, zoomTo: 150, yaw: 45, yawTo: 80, pitch: 55, dur: 6, ease: 'inOut', caption: 'The Old Quarter — 12:00', lines: ['vo.mec2.001'] },
      { at: 'plant', zoom: 35, yaw: 120, yawTo: 150, pitch: 30, dur: 5, ease: 'inOut', caption: 'Power plant · auction vault', lines: ['vo.mec2.002'] },
      { at: 'allyHq', zoom: 55, yaw: 45, dur: 5, ease: 'inOut', caption: 'Red Lotus (ally)', lines: ['vo.mec2.003', 'vo.mec2.004'] },
      { at: 'usHq', pan: 'loyalHq', zoom: 90, yaw: 225, dur: 5, ease: 'inOut', lines: ['vo.mec2.005', 'vo.mec2.006'] },
      { at: 'hq', zoom: 55, zoomTo: 70, yaw: 45, dur: 3.5, ease: 'out' },
    ], { fadeFromBlack: 1.5 }),
    cs('mec2', 'beat', 'converge', 'event:qw', [{ at: 'plant', zoom: 110, yaw: 45, yawTo: 60, dur: 4, ease: 'out', lines: ['vo.mec2.013'] }]),
    cs('mec2', 'beat', 'jeeps', 'event:jeeps', [{ at: 'northRoad', zoom: 40, yaw: 300, dur: 3, ease: 'out', lines: ['vo.mec2.016'] }]),
    cs('mec2', 'outro-win', 'win', 'win', [
      { at: 'plant', zoom: 30, yaw: 120, yawTo: 170, pitch: 28, dur: 7, ease: 'inOut', lines: ['vo.mec2.022', 'vo.mec2.023'] },
      { at: 'plant', zoom: 60, zoomTo: 140, yaw: 170, pitch: 50, dur: 7, ease: 'in', caption: 'The Old Quarter — 30 JUL · 16:40', lines: ['vo.mec2.024'] },
    ], { fadeToBlack: 2 }),
    cs('mec2', 'outro-lose', 'lose', 'lose', [{ at: 'plant', zoom: 60, zoomTo: 130, yaw: 45, dur: 7, ease: 'in', lines: ['vo.mec2.025'] }], { fadeToBlack: 2 }),
  ],
  chn3: [
    cs('chn3', 'intro', 'intro', 'intro', [
      { at: { fx: 0.5, fz: 0.6 }, zoom: 220, yaw: 30, yawTo: 50, pitch: 55, dur: 6, ease: 'inOut', caption: 'Kharsa Flats — 06 AUG · 18:10', lines: ['vo.chn3.001'] },
      { at: 'start', zoom: 40, yaw: 80, yawTo: 100, dur: 5, ease: 'inOut', caption: 'Major Su\'s convoy', lines: ['vo.chn3.002', 'vo.chn3.003'] },
      { at: 'gate', zoom: 70, yaw: 200, dur: 4, ease: 'inOut', caption: 'Highland gate · rendezvous' },
      { at: 'start', zoom: 55, zoomTo: 70, yaw: 45, dur: 4, ease: 'out', lines: ['vo.chn3.004'] },
    ], { fadeFromBlack: 1.5 }),
    cs('chn3', 'beat', 'betrayal', 'event:betrayal', [
      { at: 'gate', zoom: 45, yaw: 200, yawTo: 230, pitch: 30, dur: 6, ease: 'inOut', lines: ['vo.chn3.009', 'vo.chn3.010'] },
      { at: 'gate', zoom: 25, yaw: 230, pitch: 25, dur: 4, ease: 'out', lines: ['vo.chn3.011'] },
    ], { pauseSim: true }),
    cs('chn3', 'outro-win', 'win', 'win', [{ at: 'northRoad', zoom: 60, zoomTo: 120, yaw: 0, dur: 7, ease: 'in', caption: 'Kharsa Flats — 22:45', lines: ['vo.chn3.014'] }], { fadeToBlack: 2 }),
    cs('chn3', 'outro-lose', 'lose', 'lose', [{ at: 'serai', zoom: 70, zoomTo: 120, yaw: 45, dur: 6, ease: 'in', lines: ['vo.chn3.015'] }], { fadeToBlack: 2 }),
  ],
  usa3: [
    cs('usa3', 'intro', 'intro', 'intro', [
      { at: 'runway', zoom: 160, yaw: 45, yawTo: 70, pitch: 48, dur: 6, ease: 'inOut', caption: 'Port Merrow Airfield — 14 AUG · 11:00', lines: ['vo.usa3.001', 'vo.usa3.002'] },
      { at: 'hq', zoom: 30, yaw: 60, pitch: 25, dur: 4, ease: 'out', caption: 'Titan Prototype · "Anvil"', lines: ['vo.usa3.003'] },
      { at: 'tower', zoom: 45, yaw: 220, dur: 5, ease: 'inOut', caption: 'Rogue 2nd Brigade', lines: ['vo.usa3.004', 'vo.usa3.005'] },
      { at: 'hq', zoom: 60, zoomTo: 70, yaw: 45, dur: 3, ease: 'out' },
    ], { fadeFromBlack: 1.5 }),
    cs('usa3', 'beat', 'takeoff', 'event:takeoff', [{ at: 'runway', pan: { fx: 1, fz: 0.1 }, zoom: 60, yaw: 90, dur: 5, ease: 'inOut', lines: ['vo.usa3.009', 'vo.usa3.010'] }]),
    cs('usa3', 'outro-win', 'win', 'win', [{ at: 'tower', zoom: 50, zoomTo: 90, yaw: 220, yawTo: 260, dur: 7, ease: 'inOut', lines: ['vo.usa3.014', 'vo.usa3.015'] }], { fadeToBlack: 1.5 }),
    cs('usa3', 'outro-lose', 'lose', 'lose', [{ at: 'hq', zoom: 80, zoomTo: 120, yaw: 45, dur: 6, ease: 'in', lines: ['vo.usa3.016'] }], { fadeToBlack: 2 }),
  ],
  mec3: [
    cs('mec3', 'intro', 'intro', 'intro', [
      { at: 'saltLake', zoom: 230, yaw: 45, yawTo: 70, pitch: 60, dur: 6, ease: 'inOut', caption: 'The Salt Road — 22 AUG · 10:30', lines: ['vo.mec3.001', 'vo.mec3.002'] },
      { at: 'tollFort', zoom: 50, yaw: 180, dur: 5, ease: 'inOut', caption: 'Lantern toll fort', lines: ['vo.mec3.003', 'vo.mec3.004'] },
      { at: 'oasisN', pan: 'oasisE', zoom: 80, yaw: 120, dur: 5, ease: 'inOut', lines: ['vo.mec3.005'] },
      { at: 'hq', zoom: 60, zoomTo: 70, yaw: 45, dur: 3, ease: 'out' },
    ], { fadeFromBlack: 1.5 }),
    cs('mec3', 'beat', 'storm', 'event:storm', [{ at: 'saltLake', zoom: 140, yaw: 45, dur: 3, ease: 'out', lines: ['vo.mec3.008'] }]),
    cs('mec3', 'outro-win', 'win', 'win', [{ at: 'hq', zoom: 40, yaw: 45, yawTo: 100, dur: 8, ease: 'inOut', lines: ['vo.mec3.012', 'vo.mec3.013'] }], { fadeToBlack: 1.5 }),
    cs('mec3', 'outro-lose', 'lose', 'lose', [{ at: 'saltLake', zoom: 120, zoomTo: 200, yaw: 45, dur: 6, ease: 'in', lines: ['vo.mec3.014'] }], { fadeToBlack: 2 }),
  ],
  usa4: [
    cs('usa4', 'intro', 'intro', 'intro', [
      { at: 'reservoir', pan: 'control', zoom: 200, zoomTo: 150, yaw: 270, pitch: 45, dur: 7, ease: 'inOut', caption: 'Wending Dam — 03 SEP · 05:00', lines: ['vo.usa4.001'] },
      { at: 'aa1', pan: 'aa3', zoom: 60, yaw: 300, dur: 5, ease: 'inOut', caption: 'West-bank AA nests', lines: ['vo.usa4.002', 'vo.usa4.003'] },
      { at: 'eastHq', zoom: 80, yaw: 90, dur: 4, ease: 'inOut', caption: 'East bank · PLA (Gen. Lan)', lines: ['vo.usa4.004'] },
      { at: 'westHq', zoom: 60, zoomTo: 70, yaw: 45, dur: 3, ease: 'out' },
    ], { fadeFromBlack: 1.5 }),
    cs('usa4', 'beat', 'flood', 'event:flood', [{ at: 'riverbed', pan: 'control', zoom: 90, yaw: 0, dur: 3.5, ease: 'out', shake: 0.6, lines: ['vo.usa4.008'] }]),
    cs('usa4', 'beat', 'titan', 'objective:1:done', [{ at: 'lz', zoom: 28, zoomTo: 45, yaw: 60, pitch: 25, dur: 4, ease: 'out', shake: 0.5, lines: ['vo.usa4.007'] }]),
    cs('usa4', 'outro-win', 'win', 'win', [
      { at: 'control', zoom: 26, yaw: 270, yawTo: 300, pitch: 25, dur: 6, ease: 'inOut', caption: 'Wending Dam — control house', lines: ['vo.usa4.014'] },
      { at: 'control', zoom: 26, yaw: 90, yawTo: 120, pitch: 25, dur: 6, ease: 'inOut', lines: ['vo.usa4.015'] },
    ], { fadeToBlack: 1.5 }),
    cs('usa4', 'outro-lose', 'lose', 'lose', [{ at: 'control', zoom: 80, zoomTo: 140, yaw: 270, dur: 6, ease: 'in', lines: ['vo.usa4.016'] }], { fadeToBlack: 2 }),
  ],
  chn4: [
    cs('chn4', 'intro', 'intro', 'intro', [
      { at: 'reservoir', pan: 'control', zoom: 200, zoomTo: 150, yaw: 90, pitch: 45, dur: 7, ease: 'inOut', caption: 'Wending Dam — 03 SEP · 05:00', lines: ['vo.chn4.001'] },
      { at: 'riverbed', zoom: 70, yaw: 0, dur: 5, ease: 'inOut', caption: 'Spillway riverbed · flood zone', lines: ['vo.chn4.002'] },
      { at: 't1', pan: 't3', zoom: 70, yaw: 100, dur: 5, ease: 'inOut', caption: 'East-bank gun towers', lines: ['vo.chn4.003'] },
      { at: 'eastHq', zoom: 60, zoomTo: 70, yaw: 45, dur: 4, ease: 'out', lines: ['vo.chn4.004'] },
    ], { fadeFromBlack: 1.5 }),
    cs('chn4', 'beat', 'flood', 'event:flood', [{ at: 'riverbed', pan: 'control', zoom: 90, yaw: 180, dur: 3.5, ease: 'out', shake: 0.6, lines: ['vo.chn4.007'] }]),
    cs('chn4', 'beat', 'bao', 'event:baoTaken', [{ at: 'eastHq', zoom: 35, yaw: 120, dur: 3, ease: 'out', lines: ['vo.chn4.012'] }]),
    cs('chn4', 'outro-win', 'win', 'win', [
      { at: 'control', zoom: 26, yaw: 90, yawTo: 120, pitch: 25, dur: 6, ease: 'inOut', caption: 'Wending Dam — control house', lines: ['vo.chn4.014'] },
      { at: 'control', zoom: 26, yaw: 270, yawTo: 300, pitch: 25, dur: 6, ease: 'inOut', lines: ['vo.chn4.015'] },
    ], { fadeToBlack: 1.5 }),
    cs('chn4', 'outro-lose', 'lose', 'lose', [{ at: 'control', zoom: 80, zoomTo: 140, yaw: 90, dur: 6, ease: 'in', lines: ['vo.chn4.016'] }], { fadeToBlack: 2 }),
  ],
  mec4: [
    cs('mec4', 'intro', 'intro', 'intro', [
      { at: 'trainEnter', pan: 'junction', zoom: 180, yaw: 60, pitch: 50, dur: 7, ease: 'inOut', caption: 'The Iron Line — 12 SEP · 00:20', lines: ['vo.mec4.001', 'vo.mec4.002'] },
      { at: 'bridgeW', zoom: 50, yaw: 20, dur: 4, ease: 'inOut', caption: 'West gorge bridge', lines: ['vo.mec4.003'] },
      { at: 'junction', zoom: 45, yaw: 110, dur: 4, ease: 'inOut', caption: 'Junction switch house' },
      { at: 'hq', zoom: 60, zoomTo: 70, yaw: 45, dur: 3, ease: 'out', lines: ['vo.mec4.004'] },
    ], { fadeFromBlack: 2 }),
    cs('mec4', 'beat', 'train', 'event:train', [{ at: 'trainEnter', pan: 'bridgeW', zoom: 60, yaw: 80, dur: 5, ease: 'linear', shake: 0.3, lines: ['vo.mec4.006'] }]),
    cs('mec4', 'beat', 'lifter', 'event:lifter', [{ at: 'train', zoom: 50, zoomTo: 90, yaw: 45, pitch: 30, dur: 4, ease: 'out', lines: ['vo.mec4.010'] }]),
    cs('mec4', 'outro-win', 'win', 'win', [{ at: 'train', zoom: 35, yaw: 45, yawTo: 110, dur: 8, ease: 'inOut', caption: 'The Iron Line — 01:55', lines: ['vo.mec4.015', 'vo.mec4.016'] }], { fadeToBlack: 2 }),
    cs('mec4', 'outro-lose', 'lose', 'lose', [{ at: 'trainExit', zoom: 80, zoomTo: 130, yaw: 90, dur: 6, ease: 'in', lines: ['vo.mec4.017'] }], { fadeToBlack: 2 }),
  ],
  chn5: [
    cs('chn5', 'intro', 'intro', 'intro', [
      { at: 'gaoHq', pan: 'lab', zoom: 170, yaw: 200, yawTo: 220, pitch: 50, dur: 7, ease: 'inOut', caption: 'The Red Arsenal — 20 SEP · 01:00', lines: ['vo.chn5.001', 'vo.chn5.002'] },
      { at: 'hq', zoom: 30, yaw: 20, pitch: 25, dur: 4, ease: 'out', caption: 'Red Dragon · Capt. Zhao Ren', lines: ['vo.chn5.003'] },
      { at: 'gaoHq', zoom: 45, yaw: 220, dur: 5, ease: 'inOut', caption: 'Col. Gao Ming', lines: ['vo.chn5.004'] },
      { at: 'cmdoStart', pan: 'prison', zoom: 60, yaw: 300, dur: 4, ease: 'out', caption: 'Commandos · west cliffs' },
    ], { fadeFromBlack: 2 }),
    cs('chn5', 'beat', 'lab', 'objective:1:reveal', [{ at: 'lab', zoom: 40, yaw: 45, yawTo: 70, dur: 4, ease: 'out', lines: ['vo.chn5.008'] }]),
    cs('chn5', 'outro-win', 'win', 'win', [
      { at: 'gaoHq', zoom: 40, yaw: 200, yawTo: 240, dur: 6, ease: 'inOut', caption: 'The Red Arsenal — dawn', lines: ['vo.chn5.015', 'vo.chn5.016'] },
      { at: 'lab', zoom: 100, zoomTo: 180, yaw: 240, pitch: 55, dur: 10, ease: 'in', caption: 'Epilogue', lines: ['vo.end.004', 'vo.end.005', 'vo.end.006'] },
    ], { fadeToBlack: 3 }),
    cs('chn5', 'outro-lose', 'lose', 'lose', [{ at: 'lab', zoom: 70, zoomTo: 120, yaw: 45, dur: 6, ease: 'in', lines: ['vo.chn5.017'] }], { fadeToBlack: 2 }),
  ],
  usa5: [
    cs('usa5', 'intro', 'intro', 'intro', [
      { at: 'bridge', zoom: 140, yaw: 45, yawTo: 25, pitch: 45, dur: 6, ease: 'inOut', caption: 'Ashford Heights — 24 SEP · 20:00', lines: ['vo.usa5.001'] },
      { at: 'hq', zoom: 40, yaw: 80, dur: 5, ease: 'inOut', caption: 'Titan depot', lines: ['vo.usa5.002'] },
      { at: 'vossCamp', zoom: 60, yaw: 250, dur: 5, ease: 'inOut', caption: 'Brig. Gen. Voss · rogue brigade', lines: ['vo.usa5.003', 'vo.usa5.004'] },
      { at: 'hq', zoom: 50, zoomTo: 70, yaw: 45, dur: 3, ease: 'out', lines: ['vo.usa5.005'] },
    ], { fadeFromBlack: 2 }),
    cs('usa5', 'beat', 'dawn', 'objective:0:done', [{ at: 'bridge', pan: 'vossCamp', zoom: 120, yaw: 90, pitch: 30, dur: 5, ease: 'inOut', caption: 'Ashford — 06:10', lines: ['vo.usa5.010', 'vo.usa5.011'] }]),
    cs('usa5', 'outro-win', 'win', 'win', [
      { at: 'vossCamp', zoom: 30, yaw: 250, yawTo: 290, pitch: 25, dur: 6, ease: 'inOut', lines: ['vo.usa5.015', 'vo.usa5.016'] },
      { at: 'bridge', zoom: 100, zoomTo: 180, yaw: 45, pitch: 55, dur: 10, ease: 'in', caption: 'Epilogue', lines: ['vo.end.001', 'vo.end.002', 'vo.end.003'] },
    ], { fadeToBlack: 3 }),
    cs('usa5', 'outro-lose', 'lose', 'lose', [{ at: 'hq', zoom: 70, zoomTo: 130, yaw: 45, dur: 6, ease: 'in', lines: ['vo.usa5.017'] }], { fadeToBlack: 2 }),
  ],
  mec5: [
    cs('mec5', 'intro', 'intro', 'intro', [
      { at: 'lighthouse', zoom: 160, yaw: 270, yawTo: 250, pitch: 45, dur: 6, ease: 'inOut', caption: 'Corvo Point — 02 OCT · 03:00', lines: ['vo.mec5.001'] },
      { at: 'cliffPath', pan: 'seaGate', zoom: 50, yaw: 200, dur: 6, ease: 'inOut', lines: ['vo.mec5.002', 'vo.mec5.003'] },
      { at: 'boats', zoom: 60, zoomTo: 70, yaw: 45, dur: 3, ease: 'out', caption: 'Coalition boats · waiting' },
    ], { fadeFromBlack: 2 }),
    cs('mec5', 'beat', 'beacon', 'objective:2:done', [{ at: 'lighthouse', pan: 'boats', zoom: 90, yaw: 270, dur: 5, ease: 'inOut', lines: ['vo.mec5.008', 'vo.mec5.009'] }]),
    cs('mec5', 'beat', 'yacht', 'event:yacht', [{ at: 'pier', pan: { fx: 1, fz: 0.8 }, zoom: 60, yaw: 300, dur: 5, ease: 'linear', lines: ['vo.mec5.012'] }]),
    cs('mec5', 'outro-win', 'win', 'win', [
      { at: 'lighthouse', zoom: 40, yaw: 270, yawTo: 330, dur: 7, ease: 'inOut', lines: ['vo.mec5.015', 'vo.mec5.016'] },
      { at: 'village', zoom: 100, zoomTo: 180, yaw: 45, pitch: 55, dur: 10, ease: 'in', caption: 'Epilogue', lines: ['vo.end.007', 'vo.end.008', 'vo.end.009'] },
    ], { fadeToBlack: 3 }),
    cs('mec5', 'outro-lose', 'lose', 'lose', [{ at: 'boats', zoom: 80, zoomTo: 140, yaw: 45, dur: 6, ease: 'in', lines: ['vo.mec5.017'] }], { fadeToBlack: 2 }),
  ],
  red1: [
    cs('red1', 'intro', 'intro', 'intro', [
      { at: 'keep', zoom: 260, zoomTo: 200, yaw: 0, yawTo: 60, pitch: 55, dur: 8, ease: 'inOut', caption: 'Marrow Rock, Grey Sea — 18 OCT · 17:30', lines: ['vo.red1.001'] },
      { at: 'beachW', zoom: 60, yaw: 270, dur: 4, ease: 'inOut', caption: 'West beach · US' },
      { at: 'beachS', zoom: 60, yaw: 180, dur: 4, ease: 'inOut', caption: 'South beach · PLA', lines: ['vo.red1.002'] },
      { at: 'beachNE', zoom: 60, yaw: 45, dur: 4, ease: 'inOut', caption: 'North-east beach · Coalition', lines: ['vo.red1.003'] },
      { at: 'keep', zoom: 40, yaw: 90, pitch: 25, dur: 5, ease: 'out', caption: 'The Lantern', lines: ['vo.red1.004'] },
    ], { fadeFromBlack: 2 }),
    cs('red1', 'beat', 'vault', 'objective:2:done', [{ at: 'vault', zoom: 22, yaw: 180, yawTo: 220, pitch: 20, dur: 6, ease: 'inOut', lines: ['vo.red1.013', 'vo.red1.014'] }], { pauseSim: true }),
    cs('red1', 'outro-win', 'win', 'win', [
      { at: 'keep', zoom: 35, yaw: 90, yawTo: 150, pitch: 28, dur: 7, ease: 'inOut', lines: ['vo.red1.017', 'vo.red1.019'] },
      { at: 'keep', zoom: 120, zoomTo: 260, yaw: 150, yawTo: 200, pitch: 60, dur: 14, ease: 'in', caption: 'Epilogue', ending: true },
    ], { fadeToBlack: 3 }),
    cs('red1', 'outro-lose', 'lose', 'lose', [{ at: 'keep', zoom: 80, zoomTo: 160, yaw: 90, dur: 6, ease: 'in', lines: ['vo.red1.020'] }], { fadeToBlack: 2 }),
  ],
};
