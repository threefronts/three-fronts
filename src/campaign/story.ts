// Red Cell campaign narrative data: speakers, story arc, cutscenes, dialog, game voice, difficulty, side missions.
// Pure serialisable data; consumers own playback. Shapes are documented in docs/campaign-story.md.
import type { BuildingType, Difficulty, UnitKind } from '../sim/config';
import type { Features, PlaySpec } from './features';

// ---------- ids ----------
// One braided campaign in date order (ORDER), three faction threads of five missions each, then the joint finale red1.
export type MissionId = 'usa1' | 'chn1' | 'mec1' | 'usa2' | 'chn2' | 'mec2' | 'chn3' | 'usa3' | 'mec3' | 'usa4' | 'chn4' | 'mec4' | 'chn5' | 'usa5' | 'mec5' | 'red1';
export type CampaignId = 'usa' | 'chn' | 'mec' | 'joint';
export type SideId =
  | 'sm_wire' | 'sm_goatpath' | 'sm_longwalk' | 'sm_littlehawk' | 'sm_spotters' | 'sm_halo' | 'sm_cutline' | 'sm_ferryman' | 'sm_wetpowder' | 'sm_magpie' | 'sm_paymaster'
  | 'sm_dryfeet' | 'sm_letters' | 'sm_flightline' | 'sm_witness' | 'sm_tunnels' | 'sm_lamplighter' | 'sm_threeflags';
export type FactionId = 'aegis' | 'dominion' | 'militia';
export type EndingId = 'sunrise' | 'three_keys' | 'ashes' | 'epi_usa' | 'epi_chn' | 'epi_mec';
export const ORDER: MissionId[] = ['usa1', 'chn1', 'mec1', 'usa2', 'chn2', 'mec2', 'chn3', 'usa3', 'mec3', 'usa4', 'chn4', 'mec4', 'chn5', 'usa5', 'mec5', 'red1'];
export type Mood = 'calm' | 'urgent' | 'grim' | 'triumphant';
export type Ease = 'linear' | 'in' | 'out' | 'inOut';

// Carry-over flags: set by side missions and main-mission objectives, read by later mission scripts and line conditions.
export type Flag =
  | 'magpieContact' | 'ridgeSilenced' | 'ghosts' | 'ledger' | 'haloRescued' | 'dragonLived' | 'allyStood'
  | 'relayCut' | 'relayIntact' | 'ridgeScouted' | 'civiliansOut' | 'civiliansLost' | 'scoutsFreed' | 'scoutsMoved'
  | 'gunsSpotted' | 'haloFueled' | 'westShore' | 'causewaySaved' | 'saboteursCaught' | 'magpieSaved' | 'magpieDead' | 'paymasterDown'
  | 'brigadeSpared' | 'guestList' | 'damWest' | 'damEast' | 'suFreed' | 'cellTracked' | 'baoSafe' | 'gaoDefeated' | 'vossCaptured' | 'lanternRouted'
  | 'fordsMarked' | 'arsenalMapped' | 'aaBlind' | 'defectorSafe' | 'tunnelsReady' | 'codesStolen' | 'jointNet' | 'bridgeCut';
// Line/ending condition: a carry-over Flag or a run flag (r.flags key such as 'alarm'), '!' prefix negates.
export type Cond = string;

// 'objective:<goal id|index>:<reveal|done|failed>' (Goal.id in missions.ts, index for design-stage missions), 'event:<r.once key>' fired when that once() runs,
// 'timer:<s>' at mission time s, 'game:<GameEventKey>' for regular game voice, 'ending:<EndingId>' for the epilogue.
export type Trigger =
  | 'intro' | 'start' | 'win' | 'lose' | 'idle-hint'
  | `objective:${string}:${'reveal' | 'done' | 'failed'}` | `event:${string}` | `timer:${number}` | `game:${GameEventKey}` | `ending:${EndingId}`;

// ---------- speakers ----------
export interface Speaker {
  name: string; faction: FactionId | 'neutral'; role: string;
  pitch: number; rate: number; // SpeechSynthesisUtterance values (pitch 0–2, rate ~0.8–1.3)
  accent: string; ttsPrompt: string;
}

export const SPEAKERS = {
  callaway: { name: 'Col. Ruth Callaway', faction: 'aegis', role: 'US theatre commander, "Overwatch"', pitch: 0.9, rate: 1.0, accent: 'neutral American', ttsPrompt: 'A composed American woman in her fifties, low warm alto, dry wit, speaking like a field-radio veteran who has seen it all.' },
  moreno: { name: 'Lt. Dex Moreno', faction: 'aegis', role: 'Ranger platoon leader', pitch: 1.05, rate: 1.12, accent: 'neutral American, fast', ttsPrompt: 'A young American man, quick and wry, slightly breathless, cracking jokes under pressure.' },
  okafor: { name: 'Capt. Imani "Halo" Okafor', faction: 'aegis', role: 'Attack-helicopter flight lead', pitch: 1.1, rate: 1.08, accent: 'neutral American', ttsPrompt: 'A confident American woman pilot in her thirties, crisp and cool under fire, with a smile in her voice.' },
  anvil: { name: 'Sgt. Wes "Anvil" Brandt', faction: 'aegis', role: 'Titan Prototype pilot (hero)', pitch: 0.7, rate: 0.88, accent: 'rural American drawl', ttsPrompt: 'A big gravel-voiced American man, slow and laconic, every word landing like a dropped wrench.' },
  voss: { name: 'Brig. Gen. Harlan Voss', faction: 'aegis', role: '2nd Brigade commander, rival', pitch: 0.8, rate: 0.95, accent: 'polished American', ttsPrompt: 'A polished American general, smooth baritone, reasonable-sounding and quietly arrogant.' },
  lan: { name: 'Gen. Lan Qiuyue', faction: 'dominion', role: 'Iron Highlands front commander', pitch: 0.95, rate: 0.95, accent: 'light Mandarin-accented English', ttsPrompt: 'A Chinese woman general in her sixties, measured and formal, steel beneath courtesy, light Mandarin accent.' },
  bao: { name: 'Dr. Bao Tingjun', faction: 'dominion', role: 'Chief engineer, Red Cell project', pitch: 1.15, rate: 1.15, accent: 'light Mandarin-accented English', ttsPrompt: 'A brilliant, fussy Chinese engineer in his forties, quick nervous delivery with self-deprecating humour, light Mandarin accent.' },
  zhao: { name: 'Capt. Zhao Ren', faction: 'dominion', role: 'Red Dragon heavy-tank commander (hero)', pitch: 0.85, rate: 1.05, accent: 'light Mandarin-accented English', ttsPrompt: 'A booming, theatrical Chinese tank commander, proud and larger than life, light Mandarin accent.' },
  su: { name: 'Maj. Su Lian ("Red Lotus")', faction: 'dominion', role: 'Signals officer, later rogue ally', pitch: 1.0, rate: 1.0, accent: 'light Mandarin-accented English', ttsPrompt: 'A precise Chinese woman officer in her thirties, quiet, clipped and sardonic, light Mandarin accent.' },
  gao: { name: 'Col. Gao Ming', faction: 'dominion', role: 'Loyalist Army commander', pitch: 0.8, rate: 0.92, accent: 'light Mandarin-accented English', ttsPrompt: 'A stern Chinese colonel, cold and rule-bound, flat unhurried delivery.' },
  nadira: { name: 'Cmdr. Nadira Qassem ("Auntie")', faction: 'militia', role: 'Coalition field commander', pitch: 0.92, rate: 1.0, accent: 'light Levantine-accented English', ttsPrompt: 'A warm, raspy Middle Eastern woman in her fifties, motherly and sarcastic, light Levantine accent.' },
  phantom: { name: 'Kamran "Phantom" Vell', faction: 'militia', role: 'Phantom Commander (hero)', pitch: 0.85, rate: 0.85, accent: 'soft Middle Eastern accent', ttsPrompt: 'A soft-spoken Middle Eastern man, near-whisper, calm and poetic, never in a hurry.' },
  rafi: { name: 'Rafi "Little Hawk" Qassem', faction: 'militia', role: 'Scout, Nadira\'s nephew', pitch: 1.2, rate: 1.2, accent: 'light Middle Eastern accent', ttsPrompt: 'An eager nineteen-year-old Middle Eastern man, excitable, voice cracking, light accent.' },
  magpie: { name: 'Magpie', faction: 'neutral', role: 'Freelance fixer / informant', pitch: 1.05, rate: 1.15, accent: 'unplaceable, smooth', ttsPrompt: 'A fast-talking, amused fixer of indeterminate age and accent, gender-neutral, smooth as a salesman.' },
  lantern: { name: 'Silas Marrow, "the Auctioneer"', faction: 'neutral', role: 'Lantern Syndicate broker, antagonist', pitch: 0.9, rate: 0.9, accent: 'faint mid-Atlantic', ttsPrompt: 'A velvet-voiced, cultured older man, faint mid-Atlantic accent, amused and unhurried like an auction-house host.' },
  jackal: { name: '"Jackal"', faction: 'militia', role: 'Hired insurgent cell leader (usa1 enemy)', pitch: 1.0, rate: 1.15, accent: 'rough, regional', ttsPrompt: 'A rough, cocky man on a crackling radio, sneering at first, then panicking.' },
  usradio: { name: 'US radio (intercept)', faction: 'aegis', role: 'Enemy radio chatter', pitch: 0.95, rate: 1.1, accent: 'neutral American', ttsPrompt: 'A clipped American radio operator, procedural monotone, heavy radio squelch.' },
  plaradio: { name: 'PLA radio (intercept)', faction: 'dominion', role: 'Enemy radio chatter', pitch: 0.95, rate: 1.1, accent: 'light Mandarin-accented English', ttsPrompt: 'A clipped Chinese radio operator, procedural and tense, light Mandarin accent, heavy radio squelch.' },
  lanradio: { name: 'Lantern contractor (intercept)', faction: 'neutral', role: 'Syndicate mercenary chatter', pitch: 0.9, rate: 1.05, accent: 'flat, unplaceable', ttsPrompt: 'A bored professional mercenary on an encrypted radio, flat and corporate, faint digital distortion.' },

  'aegis.announcer': { name: 'US announcer', faction: 'aegis', role: 'Command-net announcer', pitch: 1.05, rate: 1.0, accent: 'neutral American', ttsPrompt: 'A calm, clean American female command-computer voice, neutral and precise.' },
  'aegis.infantry': { name: 'Ranger', faction: 'aegis', role: 'Infantry voice', pitch: 1.0, rate: 1.1, accent: 'neutral American', ttsPrompt: 'A young American infantry soldier, clipped and professional, a little adrenaline.' },
  'aegis.vehicle': { name: 'Tank commander', faction: 'aegis', role: 'Vehicle voice', pitch: 0.85, rate: 1.0, accent: 'neutral American', ttsPrompt: 'An American tank commander over an intercom, steady baritone, engine rumble behind.' },
  'aegis.air': { name: 'Gunship pilot', faction: 'aegis', role: 'Air voice', pitch: 1.05, rate: 1.1, accent: 'neutral American', ttsPrompt: 'An American helicopter pilot over a helmet mic, cool and fast, rotor noise behind.' },
  'aegis.builder': { name: 'Engineer', faction: 'aegis', role: 'Builder voice', pitch: 1.0, rate: 1.05, accent: 'neutral American', ttsPrompt: 'A cheerful American combat engineer, practical and slightly sarcastic.' },
  'aegis.truck': { name: 'Supply driver', faction: 'aegis', role: 'Truck voice', pitch: 0.95, rate: 1.05, accent: 'Southern American', ttsPrompt: 'A laid-back Southern American truck driver, easygoing drawl.' },

  'dominion.announcer': { name: 'PLA announcer', faction: 'dominion', role: 'Command-net announcer', pitch: 0.85, rate: 0.95, accent: 'light Mandarin-accented English', ttsPrompt: 'A formal male Chinese command announcer, resonant and measured, light Mandarin accent.' },
  'dominion.infantry': { name: 'Rifleman', faction: 'dominion', role: 'Infantry voice', pitch: 1.0, rate: 1.05, accent: 'light Mandarin-accented English', ttsPrompt: 'A disciplined young Chinese soldier, firm and collective-minded, light Mandarin accent.' },
  'dominion.vehicle': { name: 'Tank driver', faction: 'dominion', role: 'Vehicle voice', pitch: 0.8, rate: 0.95, accent: 'light Mandarin-accented English', ttsPrompt: 'A stolid Chinese heavy-tank driver, deep and patient, light Mandarin accent, engine rumble behind.' },
  'dominion.air': { name: 'Gunship pilot', faction: 'dominion', role: 'Air voice', pitch: 1.05, rate: 1.1, accent: 'light Mandarin-accented English', ttsPrompt: 'A sharp Chinese gunship pilot, quick and precise, light Mandarin accent, rotor noise behind.' },
  'dominion.builder': { name: 'Engineer Corps', faction: 'dominion', role: 'Builder voice', pitch: 1.1, rate: 1.15, accent: 'light Mandarin-accented English', ttsPrompt: 'A brisk, proud Chinese construction engineer, efficient with dry humour, light Mandarin accent.' },
  'dominion.truck': { name: 'Supply driver', faction: 'dominion', role: 'Truck voice', pitch: 0.95, rate: 1.0, accent: 'light Mandarin-accented English', ttsPrompt: 'A tired but dutiful Chinese supply-truck driver, plain and matter-of-fact, light Mandarin accent.' },

  'militia.announcer': { name: 'Coalition announcer', faction: 'militia', role: 'Command-net announcer', pitch: 0.9, rate: 1.05, accent: 'light Middle Eastern accent', ttsPrompt: 'A gritty male Middle Eastern radio announcer, quick and street-smart, light accent.' },
  'militia.infantry': { name: 'Fighter', faction: 'militia', role: 'Infantry voice', pitch: 1.05, rate: 1.15, accent: 'light Middle Eastern accent', ttsPrompt: 'A wiry Middle Eastern militia fighter, energetic and irreverent, light accent.' },
  'militia.vehicle': { name: 'Technical driver', faction: 'militia', role: 'Vehicle voice', pitch: 0.95, rate: 1.15, accent: 'light Middle Eastern accent', ttsPrompt: 'A reckless, cheerful Middle Eastern pickup-truck gunner, loud over a rattling engine, light accent.' },
  'militia.air': { name: 'Raider pilot', faction: 'militia', role: 'Air voice', pitch: 1.0, rate: 1.1, accent: 'light Middle Eastern accent', ttsPrompt: 'A daring Middle Eastern smuggler-pilot, amused and nervy, light accent, rotor noise behind.' },
  'militia.builder': { name: 'Builder', faction: 'militia', role: 'Builder voice', pitch: 1.0, rate: 1.05, accent: 'light Middle Eastern accent', ttsPrompt: 'A resourceful Middle Eastern builder, warm and improvising, light accent.' },
  'militia.truck': { name: 'Smuggler driver', faction: 'militia', role: 'Truck voice', pitch: 0.95, rate: 1.1, accent: 'light Middle Eastern accent', ttsPrompt: 'A sly Middle Eastern smuggler-driver, conspiratorial and pleased with himself, light accent.' },
} as const satisfies Record<string, Speaker>;
export type SpeakerId = keyof typeof SPEAKERS;

// ---------- lines ----------
export interface Line {
  id: string;              // 'vo.<mission|side|game|end>.<nnn>'; audio at public/voice/<id>.mp3
  mission: MissionId | SideId | 'game' | 'end';
  speaker: SpeakerId; text: string; trigger: Trigger;
  priority: 1 | 2 | 3;     // 3 = must play (queue jumps), 1 = chatter (drop if busy)
  interrupt: boolean;      // cut whatever is playing
  mood: Mood; subtitle: true;
  when?: Cond[];           // all must hold
  delay?: number;          // seconds after trigger
  repeat?: boolean;        // replay on every trigger (default: once per mission)
}
type Opt = Partial<Pick<Line, 'priority' | 'interrupt' | 'when' | 'delay' | 'repeat'>>;
const line = (mission: Line['mission'], n: number, speaker: SpeakerId, trigger: Trigger, mood: Mood, text: string, o: Opt = {}): Line =>
  ({ id: `vo.${mission}.${String(n).padStart(3, '0')}`, mission, speaker, text, trigger, priority: o.priority ?? 2, interrupt: o.interrupt ?? false, mood, subtitle: true, ...o });
const lines = (m: Line['mission'], rows: [SpeakerId, Trigger, Mood, string, Opt?][]) => rows.map(([s, t, mo, tx, o], i) => line(m, i + 1, s, t, mo, tx, o));

const P3: Opt = { priority: 3 }, INT: Opt = { priority: 3, interrupt: true };

export const LINES: Line[] = [
  // usa1 First Light — goals: 0 barracks, 1 six squads, 2 picket, 3 rig, 4 camp HQ, 5 farm (hidden), 6 bonus 20:00
  ...lines('usa1', [
    ['callaway', 'intro', 'calm', 'Ashford Valley, oh-six-ten. One bridge, one rig, and somebody else\'s flag on both.'],
    ['moreno', 'intro', 'calm', 'A Builder, two squads and me. Colonel, is this the whole invasion?'],
    ['callaway', 'intro', 'calm', 'It\'s the opening argument, Lieutenant. Make it persuasive.'],
    ['jackal', 'intro', 'grim', 'Americans in the valley. Hold the bridge. We get paid until the pickup.'],
    ['callaway', 'objective:barracks:done', 'calm', 'Barracks is up. Fill it with Rangers.'],
    ['moreno', 'event:cam1', 'urgent', 'Eyes on the bridge. They\'re dug in like ticks.'],
    ['moreno', 'objective:picket:done', 'triumphant', 'Bridge is clear! Somebody tell the river we said thanks.'],
    ['callaway', 'event:reinf', 'calm', 'Three more squads on the west road. Don\'t waste them.'],
    ['moreno', 'objective:rig:done', 'urgent', 'Rig\'s ours. Colonel, there\'s a crate here. Sealed, military, not ours.', P3],
    ['callaway', 'objective:rig:done', 'calm', 'Leave it. Burn the camp first, questions after.', { delay: 4 }],
    ['callaway', 'event:rally', 'urgent', 'They\'re rallying. Armor on the west road. Hit the camp with everything.', P3],
    ['jackal', 'event:rally', 'grim', 'Where is the pickup? Nobody said tanks! Nobody said tanks!', { delay: 5 }],
    ['moreno', 'event:raid', 'urgent', 'Raiders fording the river! Watch the south bank.'],
    ['magpie', 'objective:farm:done', 'calm', 'You found my little drop. Six hundred for your trouble. Ask who paid the bridge toll.', P3],
    ['callaway', 'objective:farm:done', 'calm', 'Who was that on our net? Log it. Keep the money.', { delay: 6 }],
    ['moreno', 'objective:camp:reveal', 'calm', 'Camp\'s east of the rig. Let\'s go knock.'],
    ['callaway', 'idle-hint', 'calm', 'Rangers win fights, Commander. Barracks win wars. Keep training.', { priority: 1 }],
    ['callaway', 'win', 'triumphant', 'Camp\'s down. Ashford is ours. Now, Lieutenant: that crate.'],
    ['moreno', 'win', 'grim', 'Empty, Colonel. Shipping papers for "Iron Gate"... and a little paper lantern.'],
    ['callaway', 'lose', 'grim', 'We lost the valley. Pull back across the river and regroup.'],
  ]),
  // chn1 Iron Gate — goals: 0 bunkers (timed), 1 hold 6:00, 2 depot, 3 ridge guns (hidden), 4 ridge rig (hidden), 5 kills 40
  ...lines('chn1', [
    ['lan', 'intro', 'grim', 'Iron Gate Pass. The only road out of the valley, and the Americans want it.'],
    ['bao', 'intro', 'urgent', 'General, the depot needs six minutes. Six! I cannot pack science any faster.'],
    ['lan', 'intro', 'calm', 'Then you shall have six minutes, Doctor. Commander, bunkers at the mouth of the pass.'],
    ['usradio', 'intro', 'calm', 'Second Brigade, advance. The package is in the valley depot. Voss out.'],
    ['su', 'intro', 'calm', 'That was General Voss. He knows about the package. He should not.'],
    ['lan', 'objective:bunkers:done', 'calm', 'The bunkers stand. Garrison them. Riflemen fight better behind concrete.'],
    ['lan', 'objective:bunkers:failed', 'grim', 'The bunkers were not raised in time. Hold with what you have.'],
    ['su', 'event:wave', 'urgent', 'Movement in the pass. First assault wave.', P3],
    ['bao', 'event:drop', 'calm', 'Airdrop behind the depot! Please do not let them step on my crates.'],
    ['su', 'event:guns', 'urgent', 'Artillery on the western ridge, shelling the road. Find a way up.', P3],
    ['zhao', 'event:guns', 'calm', 'Captain Zhao here. Give me a goat path and I will give you silence.', { delay: 5, when: ['!ridgeScouted'] }],
    ['zhao', 'event:guns', 'triumphant', 'My rocket team is already on that ridge. Watch.', { delay: 5, when: ['ridgeScouted'] }],
    ['lan', 'objective:ridgeGuns:done', 'triumphant', 'The ridge guns are silent. Well done.'],
    ['bao', 'objective:ridgeRig:done', 'calm', 'The ridge rig is ours? Excellent. Free fuel is my favourite fuel.'],
    ['voss', 'timer:200', 'calm', 'Iron Gate garrison, this is General Voss. Hand over the package and walk home.'],
    ['lan', 'timer:206', 'grim', 'We have heard that offer before, General. Commander, answer him with rockets.'],
    ['lan', 'event:last', 'urgent', 'One minute. The last trucks are rolling. Hold!', P3],
    ['lan', 'objective:depot:failed', 'grim', 'The depot is burning. The evacuation has failed.', INT],
    ['lan', 'idle-hint', 'calm', 'Rocket Infantry against tanks, Riflemen in bunkers. Battle Cry when the line bends.', { priority: 1 }],
    ['lan', 'win', 'triumphant', 'The convoy is through. The pass held. The People will remember this.'],
    ['bao', 'win', 'calm', 'They knew our schedule to the minute, General. Somebody sold it.'],
    ['su', 'win', 'grim', 'Their signals used a commercial cipher. A lantern mark. Not American. Not ours.'],
    ['lan', 'lose', 'grim', 'The pass is lost, and the package with it. Fall back.'],
  ]),
  // mec1 Sand Ghosts — goals: 0 junction, 1 depot, 2 extraction, 3 scouts (hidden), 4 hero alive, 5 bonus no alarm
  ...lines('mec1', [
    ['nadira', 'intro', 'calm', 'Viper Canyon, past midnight. The Chinese fuel depot sits at the eastern bend.'],
    ['magpie', 'intro', 'calm', 'A neutral client pays very well to see it burn. No questions, Auntie.'],
    ['nadira', 'intro', 'grim', 'I always have questions, Magpie. I just ask them after I\'m paid.'],
    ['phantom', 'intro', 'calm', 'Patrols on the floor, lights on the towers. We walk where the moon doesn\'t.'],
    ['rafi', 'start', 'urgent', 'Auntie, my scouts were taken in the north-west! I heard them on the radio!', { when: ['!scoutsFreed'] }],
    ['rafi', 'start', 'triumphant', 'Little Hawk and the scouts, reporting! Thanks for the rescue, Phantom.', { when: ['scoutsFreed'] }],
    ['magpie', 'start', 'calm', 'The herders got out. They told me which patrol drinks on duty. Marked on your map.', { when: ['civiliansOut'] }],
    ['nadira', 'start', 'grim', 'Families are still in that canyon. Mind your fire, all of you.', { when: ['civiliansLost'] }],
    ['phantom', 'objective:junction:done', 'calm', 'Junction reached. Nobody saw us. Keep it that way.'],
    ['nadira', 'event:alert50', 'urgent', 'Something heard you. Freeze, or move very, very quietly.', P3],
    ['nadira', 'event:alarm', 'urgent', 'They saw you! Reaction force coming. Run or fight, but choose now!', INT],
    ['phantom', 'event:charges', 'calm', 'Planting charges. Six seconds. Breathe slow.'],
    ['nadira', 'event:boom', 'triumphant', 'The depot is burning! Beautiful. Now get out before the canyon closes.', P3],
    ['plaradio', 'event:boom', 'urgent', 'Depot burning! The convoy cannot refuel! Divert to the plateau!', { delay: 4 }],
    ['rafi', 'event:scouts', 'triumphant', 'Auntie! The scouts are free! My mother will stop shouting!'],
    ['nadira', 'objective:extract:reveal', 'urgent', 'Extraction south-west. Four minutes. Don\'t stop to admire the fire.'],
    ['nadira', 'event:heroLost', 'grim', 'The Phantom is down! Bring the rest home. Now!', INT],
    ['nadira', 'idle-hint', 'calm', 'Snipers outrange patrols. Drop the watchers before you walk past them.', { priority: 1 }],
    ['nadira', 'win', 'triumphant', 'Not one alarm. Ghosts in the sand. I am almost proud.', { when: ['!alarm'] }],
    ['nadira', 'win', 'calm', 'Everyone out who could get out. Good work.', { when: ['alarm'] }],
    ['phantom', 'win', 'grim', 'I took the depot ledger. Auntie, the fire was paid for three times. Same lantern.'],
    ['nadira', 'win', 'grim', 'So we were the match. Someone else owns the fire.'],
    ['nadira', 'lose', 'grim', 'The team is gone. I will tell their mothers myself.'],
  ]),
  // usa2 Iron Rain — goals: 0 supply+factory, 1 four tanks, 2 artillery parks (timed), 3 rigs, 4 command post, 5 pilot (hidden), 6 plating, 7 bonus 25:00
  ...lines('usa2', [
    ['callaway', 'intro', 'grim', 'The Hollow Plateau. Chinese artillery has every road for twenty klicks zeroed.'],
    ['moreno', 'intro', 'calm', 'Word is they\'re guarding a stranded convoy up there. Somebody torched their fuel.'],
    ['callaway', 'intro', 'calm', 'Somebody did us a favour. I hate favours I didn\'t ask for.'],
    ['okafor', 'intro', 'calm', 'Halo flight on station. I\'ll keep their gunships honest.'],
    ['okafor', 'start', 'triumphant', 'Thanks to that fuel run, my wing has full tanks. We\'ll cover you at five minutes.', { when: ['haloFueled'] }],
    ['moreno', 'start', 'calm', 'Spotter beacons are live. Every gun park on the table is painted.', { when: ['gunsSpotted'] }],
    ['magpie', 'start', 'calm', 'Colonel, still logging me? Free tip: ask who signed for the plateau convoy.', { when: ['magpieContact'], delay: 20 }],
    ['callaway', 'objective:economy:reveal', 'calm', 'Supply Centers and Armor Depots are yours. Build an economy, then a fist.'],
    ['callaway', 'objective:tanks:done', 'calm', 'Four tanks. Now we\'re talking. Ramps are south-west and north-east.'],
    ['moreno', 'objective:guns:reveal', 'urgent', 'Twelve minutes before they re-register on our roads. Clock\'s running.'],
    ['plaradio', 'event:wakeup', 'urgent', 'Gun park hit! All batteries, all crews, defend the plateau!'],
    ['okafor', 'event:pilot', 'urgent', 'Mayday, mayday! Halo is down east of the plateau! Send a ride!', INT],
    ['moreno', 'objective:pilot:done', 'triumphant', 'Got her! Captain, your taxi has had worse passengers.'],
    ['okafor', 'objective:pilot:done', 'calm', 'My taxi smells like diesel and regret, Lieutenant. Thank you.', { delay: 4 }],
    ['callaway', 'objective:pilot:failed', 'grim', 'We lost Halo\'s signal. Keep going. She\'d tell you to keep going.', P3],
    ['callaway', 'event:heli', 'urgent', 'Radar: enemy gunships inbound. Get some AA cover up.'],
    ['callaway', 'objective:guns:done', 'triumphant', 'Guns are silent. Every road in the valley just breathed out.'],
    ['anvil', 'event:titan', 'calm', 'Titan Prototype on the west road. Anvil reporting. Where\'s the trouble?'],
    ['callaway', 'event:alarm', 'urgent', 'Base alarm at their command post. Their guard is turning out.'],
    ['callaway', 'idle-hint', 'calm', 'Trucks are your blood. Protect them, and research Reactive Plating.', { priority: 1 }],
    ['moreno', 'objective:cmdPost:done', 'grim', 'Command post is down. Colonel, the convoy is gone. Brigade took it two days ago.', P3],
    ['callaway', 'win', 'grim', 'Voss moved it to the Lotus Isles without telling us. Brigade says a lot of things.'],
    ['callaway', 'lose', 'grim', 'The guns still own the roads. Pull back.'],
  ]),
  // chn2 Dragon's Reach — goals: 0 escort survey, 1 hold rig, 2 commandos radar, 3 island HQ, 4 artillery park, 5 hero alive, 6 kills 40
  ...lines('chn2', [
    ['lan', 'intro', 'grim', 'The Lotus Isles. The Americans carried our package into the island fortress.'],
    ['su', 'intro', 'calm', 'Two causeways. A radar that sees everything. And General Voss, again.'],
    ['zhao', 'intro', 'triumphant', 'Captain Zhao, in the Red Dragon! General, point me at something tall.'],
    ['bao', 'intro', 'calm', 'My survey team must reach the southern rig. Gently, please. We are fragile and expensive.'],
    ['lan', 'intro', 'calm', 'Escort the survey, hold the shore. Then the commandos blind the island.'],
    ['zhao', 'start', 'triumphant', 'Remember the ridge at Iron Gate? Same trick, only wetter.', { when: ['ridgeSilenced'], delay: 8 }],
    ['bao', 'objective:escort:done', 'calm', 'We have arrived! Nobody shot me! Setting up the rig.'],
    ['lan', 'objective:escort:failed', 'grim', 'The survey team is lost. The shore is lost with them.', INT],
    ['lan', 'objective:holdRig:done', 'calm', 'The shore holds. Commandos, prepare to move.'],
    ['usradio', 'event:cmdo', 'urgent', 'Charges on the south causeway. Blow it, blow it now!', { when: ['!causewaySaved'] }],
    ['su', 'event:cmdo', 'urgent', 'They blew the southern causeway! Commandos are down north-west of the lake.', { when: ['!causewaySaved'], delay: 3 }],
    ['su', 'event:cmdo', 'calm', 'Their charges are wet. The south causeway stands. Commandos landing north-west.', { when: ['causewaySaved'] }],
    ['su', 'event:alarm', 'urgent', 'Commandos compromised! The island garrison is moving!', INT],
    ['lan', 'event:ctr', 'urgent', 'American counter-attack over the southern causeway!'],
    ['su', 'objective:radar:done', 'triumphant', 'Radar is down. The island is blind. Strike now.'],
    ['zhao', 'objective:radar:done', 'triumphant', 'Blind and frightened! The Dragon is coming across the water!', { delay: 4 }],
    ['lan', 'event:heroLost', 'grim', 'The Red Dragon has fallen. Captain Zhao... finish what he started.', INT],
    ['bao', 'objective:artillery:done', 'calm', 'Heavy Artillery Park complete. Finally, a building that argues for me.'],
    ['lan', 'idle-hint', 'calm', 'Artillery needs eyes. Keep a spotter forward and the Research Bureau busy.', { priority: 1 }],
    ['su', 'objective:islandHq:done', 'grim', 'The vault is open. The package is crated. Shipping label: the Old Quarter.', P3],
    ['lan', 'win', 'grim', 'Voss is selling it. Then this is no longer a war between armies.'],
    ['lan', 'win', 'grim', 'Major Su, you will stand down. That is an order.'],
    ['su', 'win', 'grim', 'Understood, General. ...Major Su Lian is leaving the frequency.'],
    ['lan', 'lose', 'grim', 'The island holds. We have failed the Doctor\'s work.'],
  ]),
  // mec2 Black Market — goals: 0 market, 1 district, 2 hold plant, 3 both HQs, 4 tunnel, 5 smuggler routes, 6 hero alive, 7 bonus ally stands
  ...lines('mec2', [
    ['nadira', 'intro', 'calm', 'The Old Quarter. Every smuggling road in the region ends at its power plant.'],
    ['lantern', 'intro', 'calm', 'Lot one: a prototype power cell. Bidding opens at noon. Ladies, gentlemen, armies.'],
    ['su', 'intro', 'calm', 'Red Lotus, Auntie. I fight beside you for a share of the profits.'],
    ['nadira', 'intro', 'calm', 'Nobody fights for profit with eyes like yours, Major. But welcome.'],
    ['callaway', 'intro', 'grim', 'Off the record, Commander. We want Voss. You want the auctioneer. Same street.'],
    ['nadira', 'intro', 'grim', 'Then stay off my street, Colonel, and I\'ll leave you his boots.'],
    ['magpie', 'start', 'calm', 'You saved my feathers, Auntie. Every base, every gun. My informants are yours.', { when: ['magpieSaved'] }],
    ['nadira', 'start', 'grim', 'Magpie is dead. We go in half blind. The Lantern always cleans up.', { when: ['magpieDead'] }],
    ['rafi', 'start', 'triumphant', 'The paymaster never arrived! Their soldiers are counting coins they don\'t have!', { when: ['paymasterDown'] }],
    ['lantern', 'start', 'calm', 'The ghosts of Viper Canyon. I have heard so much. Do bid responsibly.', { when: ['ghosts'], delay: 15 }],
    ['nadira', 'objective:market:done', 'triumphant', 'Black Market open. Everyone in this city is now our customer.'],
    ['lantern', 'objective:district:done', 'calm', 'The Coalition has entered the auction. Unregistered bidders. How rude.'],
    ['nadira', 'event:qw', 'urgent', 'Both armies are converging on the plant! Hold it!', P3],
    ['voss', 'event:qw', 'grim', 'All units, retake the plant. The buyer doesn\'t care how many we lose.', { delay: 3 }],
    ['gao', 'event:qw', 'grim', 'Loyalist Army. State property will be recovered. Clear the plant.', { delay: 7 }],
    ['rafi', 'event:jeeps', 'triumphant', 'Auntie! Three Technicals smuggled in on the north road. Shiny ones!'],
    ['nadira', 'objective:plant:done', 'triumphant', 'The plant is ours. The vault is dark. Nobody bids without power.'],
    ['su', 'objective:ally:failed', 'grim', 'Red Lotus is broken. Auntie, finish it. For all of us.', INT],
    ['nadira', 'event:heroLost', 'grim', 'The Phantom is down! Get him out of there!', INT],
    ['nadira', 'idle-hint', 'calm', 'Markets pay every second. Two markets, then Smuggler Routes. Money wins sieges.', { priority: 1 }],
    ['lantern', 'objective:hqs:done', 'grim', 'Well. The lot is withdrawn. A pity. There will be other auctions.'],
    ['phantom', 'win', 'grim', 'The vault, Auntie. The cell is in my hands. It\'s warm, like something alive.'],
    ['su', 'win', 'grim', 'I\'m sorry, Kamran. I\'ll take that. For safekeeping.', { delay: 2 }],
    ['nadira', 'win', 'grim', 'Su! ...Let her go. Nobody shoots a guest in my market. Not today.'],
    ['nadira', 'lose', 'grim', 'The auction goes on without us. And the Lantern gets richer.'],
  ]),
  // ---- Act III+ (design-stage missions; goal indices refer to STORY.missions[].design.objectives) ----
  // chn3 Homecoming — 0 escort cell truck, 1 waystations, 2 break out, 3 hero, 4 bonus no truck lost
  ...lines('chn3', [
    ['lan', 'intro', 'grim', 'Major Su is coming home with the package. Half the Coalition is chasing her.'],
    ['su', 'intro', 'calm', 'General. I brought it back. I would like to keep my head, if possible.'],
    ['lan', 'intro', 'calm', 'Bring it to the highland gate, Major. Then we will discuss your head.'],
    ['zhao', 'intro', 'triumphant', 'The Red Dragon will be your umbrella, Major. A very loud umbrella.'],
    ['nadira', 'event:auntie', 'urgent', 'Su Lian! You took something from my vault. I would like it back.', P3],
    ['su', 'event:auntie', 'grim', 'I\'m sorry, Auntie. It is going where nobody can sell it.', { delay: 4 }],
    ['lan', 'event:raid', 'urgent', 'Coalition raiders in the wadi ahead. Keep the trucks moving.'],
    ['zhao', 'objective:1:done', 'triumphant', 'All waystations ours! The road is a Chinese road again.'],
    ['gao', 'event:betrayal', 'grim', 'Colonel Gao, Loyalist Army. Major Su is under arrest. The package belongs to the state.', INT],
    ['lan', 'event:betrayal', 'grim', 'Gao, these are my soldiers! Commander, get the Dragon out. Do not fire first.', { delay: 5, priority: 3 }],
    ['su', 'event:suTaken', 'grim', 'Go, Zhao. Tell the General I kept my word.'],
    ['zhao', 'objective:2:done', 'grim', 'We are out. The Major is not. I will remember this road.'],
    ['lan', 'idle-hint', 'calm', 'Waystations bring reinforcements. Take them before the raiders do.', { priority: 1 }],
    ['lan', 'win', 'grim', 'Gao has the package, and the Major. Someone in the capital is selling us.'],
    ['lan', 'lose', 'grim', 'The convoy is lost in the flats. Everything Su risked, wasted.'],
  ]),
  // usa3 Clean Hands — 0 officers, 1 control tower, 2 airfield HQ, 3 hero, 4 bonus restraint
  ...lines('usa3', [
    ['callaway', 'intro', 'grim', 'Port Merrow. Second Brigade has locked the gates. Our orders: arrest General Voss.'],
    ['moreno', 'intro', 'calm', 'Arrest a general. With tanks. I\'ll be honest, I\'ve always wanted to.'],
    ['anvil', 'intro', 'calm', 'Titan\'s fuelled. Those boys over there trained with me. Let\'s not make widows.'],
    ['voss', 'intro', 'calm', 'Ruth. You don\'t understand what this thing is worth. Walk away.'],
    ['callaway', 'intro', 'grim', 'I understand exactly, Harlan. That\'s the problem.'],
    ['callaway', 'objective:0:reveal', 'calm', 'Take out their officers. The rank and file will listen to reason.'],
    ['moreno', 'event:defect', 'triumphant', 'A whole company just switched sides! They say our coffee\'s better.'],
    ['usradio', 'event:defect', 'urgent', 'Command, we lost Alpha\'s officer. Men are laying down arms!', { delay: 3 }],
    ['voss', 'event:takeoff', 'grim', 'Wheels up. Ruth, there\'s still time to get rich. Think about it.', P3],
    ['callaway', 'event:takeoff', 'grim', 'Transport\'s airborne. Let him go. We\'ll find the nest.', { delay: 4 }],
    ['callaway', 'event:heroLost', 'grim', 'Anvil\'s down! Medevac that pilot, now!', INT],
    ['callaway', 'objective:4:done', 'triumphant', 'Most of the Brigade walks home tonight. That matters, Commander.'],
    ['callaway', 'idle-hint', 'calm', 'Officers ride in command jeeps. Hunt the jeeps, spare the troops.', { priority: 1 }],
    ['callaway', 'win', 'grim', 'Airfield\'s ours. Flight plan says Wending Dam. Somebody\'s having a meeting.'],
    ['moreno', 'win', 'calm', 'Half the Brigade just asked to join us. I told them to fill out forms.'],
    ['callaway', 'lose', 'grim', 'Brigade holds the field. Voss is laughing somewhere.'],
  ]),
  // mec3 Salt Road — 0 three markets, 1 earn 20000, 2 toll fort, 3 caravans, 4 bonus 25:00
  ...lines('mec3', [
    ['nadira', 'intro', 'grim', 'Su Lian took the cell from my own vault. I want it back, and an apology.'],
    ['nadira', 'intro', 'calm', 'But wars cost money, and we are poor. So: the Salt Road.'],
    ['magpie', 'intro', 'calm', 'The Lantern\'s guest list. Twenty thousand, Auntie. Friends and family rate.', { when: ['magpieSaved'] }],
    ['rafi', 'intro', 'calm', 'My cousin\'s cousin sells the Lantern\'s guest list. Twenty thousand. He says it\'s a bargain.', { when: ['!magpieSaved'] }],
    ['phantom', 'intro', 'calm', 'Markets in the oases, caravans between. The Lantern will come to collect tolls.'],
    ['nadira', 'objective:0:done', 'triumphant', 'Three markets. Money flows like water. Better than water.'],
    ['lanradio', 'event:raid', 'urgent', 'Toll collection team, move out. Caravan on the east road.'],
    ['nadira', 'event:storm', 'urgent', 'Sandstorm coming. Good time to move trucks. Bad time to get lost.'],
    ['nadira', 'objective:2:done', 'triumphant', 'The toll fort is rubble. The road is free, and so is the parking.'],
    ['rafi', 'objective:1:done', 'triumphant', 'Twenty thousand! Auntie, I have never seen so much money. Can I hold it?'],
    ['nadira', 'idle-hint', 'calm', 'Markets earn every second. Trucks earn more if nobody robs them.', { priority: 1 }],
    ['nadira', 'win', 'grim', 'The guest list: Voss, Gao, the Lantern. Wending Dam. And a night train east.'],
    ['phantom', 'win', 'calm', 'The armies will go to the dam. The cell will go on the train. We go to the train.'],
    ['nadira', 'lose', 'grim', 'We are broke and the Lantern is not. Bad business.'],
  ]),
  // usa4 High Water (Wending Dam, west bank) — 0 AA sites, 1 LZ, 2 control house race, 3 Halo flight, 4 hero, 5 bonus hold fire on Lan
  ...lines('usa4', [
    ['callaway', 'intro', 'grim', 'Wending Dam, oh-five-hundred. Voss and Gao are meeting the Lantern in the control house.'],
    ['okafor', 'intro', 'calm', 'Halo flight is your army this morning. Three AA nests on the west cliffs first.', { when: ['haloRescued'] }],
    ['moreno', 'intro', 'calm', 'No Halo this time. Air cav is flying, but they\'re nervous.', { when: ['!haloRescued'] }],
    ['callaway', 'intro', 'calm', 'And Commander: Chinese armour on the east bank. Lan wants the same box.'],
    ['moreno', 'start', 'calm', 'Their AA radar is blind thanks to last night. Nests are sitting ducks.', { when: ['aaBlind'] }],
    ['callaway', 'objective:0:done', 'triumphant', 'Sky\'s clear. Bringing in the heavy stuff.'],
    ['anvil', 'objective:1:done', 'calm', 'Titan on the ground. Somebody point me at a dam.'],
    ['callaway', 'event:flood', 'urgent', 'They\'re opening the floodgates! Get off the riverbed!', { priority: 3, repeat: true }],
    ['lan', 'event:rival', 'calm', 'Colonel Callaway. We are both very far from home. Stay on your bank.'],
    ['callaway', 'event:rival', 'calm', 'General Lan. Happy to, right after we both stop Gao.', { delay: 4 }],
    ['callaway', 'objective:2:failed', 'grim', 'Lan\'s people took the control house. Hold position. Do not engage.', P3],
    ['moreno', 'objective:2:done', 'triumphant', 'Control house is ours! ...Colonel, it\'s empty. Just a paper lantern.'],
    ['callaway', 'idle-hint', 'calm', 'Helicopters hate AA. Kill the nests with ground teams first, then fly.', { priority: 1 }],
    ['callaway', 'win', 'grim', 'Lan\'s standing in the doorway. Guns down, everyone. We need to talk.'],
    ['lan', 'win', 'calm', 'The Lantern played us both, Colonel. Perhaps we stop playing.'],
    ['callaway', 'lose', 'grim', 'We lost the west bank. Gao holds the dam.'],
  ]),
  // chn4 The Floodgates (Wending Dam, east bank) — 0 gun towers, 1 east abutment, 2 control house race, 3 artillery+flak, 4 hero, 5 bonus no flood losses
  ...lines('chn4', [
    ['lan', 'intro', 'grim', 'Wending Dam. Gao is inside with the package and the Lantern. Today he answers to me.'],
    ['bao', 'intro', 'urgent', 'General, if they open every floodgate, the riverbed becomes a river. Please remember that.'],
    ['zhao', 'intro', 'triumphant', 'The Dragon has waited for Gao since the salt flats. Let us go.'],
    ['lan', 'intro', 'calm', 'The Americans are on the west bank, also hunting Gao. Do not start a second war today.'],
    ['bao', 'start', 'calm', 'Your scouts marked every ford and every high rock. Dry feet for everyone.', { when: ['fordsMarked'] }],
    ['lan', 'objective:0:done', 'triumphant', 'The towers are down. Artillery forward.'],
    ['bao', 'event:flood', 'urgent', 'Floodgates! Everyone out of the riverbed! Water does not negotiate!', { priority: 3, repeat: true }],
    ['callaway', 'event:rival', 'calm', 'General Lan. Callaway, west bank. We\'re not here for you.'],
    ['lan', 'event:rival', 'calm', 'Nor we for you, Colonel. Shall we see who is faster?', { delay: 4 }],
    ['zhao', 'objective:2:done', 'triumphant', 'Control house taken! ...General. It is empty. A paper lantern.'],
    ['lan', 'objective:2:failed', 'grim', 'The Americans reached it first. Hold your fire. Let us see what they found.', P3],
    ['bao', 'event:baoTaken', 'urgent', 'General! Loyalists at the lab truck! They are taking me, they are—', INT],
    ['lan', 'idle-hint', 'calm', 'Watch the floodgate timer. Artillery wins this, not tanks in the riverbed.', { priority: 1 }],
    ['lan', 'win', 'grim', 'Gao fled with the Doctor. Colonel, it seems we have the same enemy.'],
    ['callaway', 'win', 'calm', 'Looks that way, General. Ceasefire on this dam, at least?'],
    ['lan', 'lose', 'grim', 'The east bank is lost. Gao laughs from his dam.'],
  ]),
  // mec4 Night Train — 0 stop train, 1 free Su, 2 tracker on vault car, 3 hero, 4 bonus escort cars
  ...lines('mec4', [
    ['nadira', 'intro', 'grim', 'The Iron Line, past midnight. The Lantern\'s train carries the cell east to the coast.'],
    ['phantom', 'intro', 'calm', 'And a prisoner. Major Su Lian. Gao sold her with the cargo.'],
    ['nadira', 'intro', 'grim', 'The woman who robbed my vault. We get her out anyway. Nobody gets sold.'],
    ['rafi', 'intro', 'urgent', 'Train in two minutes! Bridges, switch, tunnels, I have ideas! Many ideas!'],
    ['rafi', 'start', 'triumphant', 'The old tunnels are ours. Two entrances, right by the line!', { when: ['tunnelsReady'] }],
    ['lanradio', 'event:train', 'calm', 'Iron Line express, all cars green. Cargo secure. Prisoner secure.'],
    ['nadira', 'objective:0:done', 'triumphant', 'The train is stopped! Hit the cars before they wake up!'],
    ['su', 'objective:1:done', 'calm', 'Auntie. You came. I would not have, in your place.'],
    ['nadira', 'objective:1:done', 'grim', 'That is why I am in charge and you are in a cage. Out. Now.', { delay: 4 }],
    ['lanradio', 'event:lifter', 'urgent', 'Lifter inbound. Detach the vault car. Go, go!', P3],
    ['phantom', 'objective:2:done', 'calm', 'Tracker on the vault. Let it fly. It will lead us home.'],
    ['nadira', 'objective:2:failed', 'grim', 'The vault is gone into the sky. We are blind again.'],
    ['nadira', 'objective:0:failed', 'grim', 'The train is through. The cell, the Major, gone east.', INT],
    ['nadira', 'idle-hint', 'calm', 'You cannot outgun a train. Blow a bridge, or throw the junction switch.', { priority: 1 }],
    ['su', 'win', 'calm', 'The Lantern keeps his treasures at Corvo Point. The lighthouse. I can get us in.'],
    ['nadira', 'win', 'grim', 'Then you get us in. And after, you and I talk about my vault.'],
    ['nadira', 'lose', 'grim', 'The night belongs to the Lantern. For now.'],
  ]),
  // chn5 Dragon's Heart (China finale) — 0 free Bao, 1 defend lab 5:00, 2 Gao HQ, 3 hero, 4 armory, 5 bonus before dawn
  ...lines('chn5', [
    ['lan', 'intro', 'grim', 'The Red Arsenal. Gao holds Dr. Bao inside, building cradles for the Lantern\'s cell.'],
    ['lan', 'intro', 'calm', 'Tonight we do not fight foreigners. We fight our own. Do it cleanly.'],
    ['zhao', 'intro', 'triumphant', 'Colonel Gao! The Red Dragon is knocking. Shall I use the door, or the wall?'],
    ['gao', 'intro', 'grim', 'General Lan. You are a relic. The state needs money more than your honour.'],
    ['su', 'start', 'calm', 'General. Major Su, back on your frequency. Auntie sends regards. Mostly rude ones.', { when: ['suFreed'] }],
    ['lan', 'start', 'calm', 'The Doctor\'s letter marked every cell in that prison. Commandos, you know the way.', { when: ['arsenalMapped'] }],
    ['bao', 'objective:0:done', 'triumphant', 'Commandos! Beautiful, terrifying commandos! Get me to my lab, I have something to burn.'],
    ['bao', 'objective:1:reveal', 'urgent', 'Five minutes! Every copy, every disk, every napkin. Hold them off!'],
    ['gao', 'event:assault', 'grim', 'All units. Retake the lab. The Doctor is property of the state.'],
    ['bao', 'objective:1:done', 'triumphant', 'Done! Every schematic is ash. The Lantern buys nothing from this mountain.'],
    ['lan', 'event:heroLost', 'grim', 'Zhao! ...Finish it. For the Dragon.', INT],
    ['zhao', 'objective:2:done', 'triumphant', 'Gao\'s fortress falls! The Dragon roars over the mountain!'],
    ['gao', 'objective:2:done', 'grim', 'You think this is over, Lan? The Lantern has the cell. You have a mountain.', { delay: 4 }],
    ['lan', 'idle-hint', 'calm', 'Commandos move unseen at night. The guns wait until the Doctor is free.', { priority: 1 }],
    ['lan', 'win', 'calm', 'Colonel Gao is in chains. The Doctor is safe. The People will decide the rest.'],
    ['lan', 'win', 'grim', 'And the cell is still out there. Colonel Callaway, it seems, has news.'],
    ['lan', 'lose', 'grim', 'The arsenal stands. Gao will sell everything. Even us.'],
  ]),
  // usa5 Last Light (USA finale) — 0 hold until dawn, 1 a generator runs, 2 Voss's camp, 3 capture Voss, 4 Halo flight, 5 hero, 6 bonus no generator lost
  ...lines('usa5', [
    ['callaway', 'intro', 'grim', 'Ashford, again. Same valley, same bridge. This time we\'re the ones dug in.'],
    ['moreno', 'intro', 'calm', 'Voss wants the Titan prototypes in our depot. That\'s his ticket out.'],
    ['voss', 'intro', 'calm', 'Ruth, I need your Titans. Hand them over and nobody has to die in the dark.'],
    ['callaway', 'intro', 'grim', 'It\'s been dark for a while, Harlan. We\'ll see who\'s standing at sunrise.'],
    ['anvil', 'intro', 'calm', 'Long night. Good thing I brought coffee.'],
    ['moreno', 'start', 'calm', 'Our defector gave us his routes: north ford, bridge, south ridge. We\'re ready for him.', { when: ['defectorSafe'] }],
    ['callaway', 'event:gen', 'urgent', 'Generator down! That turret line is dark!', { priority: 3, repeat: true }],
    ['moreno', 'event:arty', 'urgent', 'Rocket artillery on the east bank! They\'re using Chinese guns!'],
    ['callaway', 'timer:300', 'calm', 'Halfway to dawn. Keep the lights on.'],
    ['okafor', 'event:dawn', 'triumphant', 'Halo flight, sunrise. Colonel, permission to ruin his morning?', { when: ['haloRescued'] }],
    ['callaway', 'objective:0:done', 'triumphant', 'Dawn. Every unit, across the river. End this.'],
    ['voss', 'objective:2:done', 'grim', 'All right, Ruth. All right. You always did read the room.'],
    ['moreno', 'objective:3:done', 'calm', 'General Voss, you have the right to remain quiet. Please use it.'],
    ['callaway', 'idle-hint', 'calm', 'Generators power the turrets. Repair them with builders between waves.', { priority: 1 }],
    ['callaway', 'win', 'calm', 'He\'ll talk. The Lantern\'s last stop is a rock in the Grey Sea.'],
    ['callaway', 'win', 'grim', 'First light, last light. Let\'s finish this, Commander.'],
    ['callaway', 'lose', 'grim', 'The hill is lost. Voss has his Titans.'],
  ]),
  // mec5 The Lighthouse (Coalition finale) — 0 reach sea gate, 1 open gate, 2 light beacon, 3 batteries, 4 fortress, 5 hero, 6 bonus no alarm before beacon
  ...lines('mec5', [
    ['nadira', 'intro', 'grim', 'Corvo Point. The Lantern\'s lighthouse. Our boats wait in the dark for one light.'],
    ['su', 'intro', 'calm', 'Cliff path to the sea gate. Two guards, one searchlight and a very bored dog.'],
    ['phantom', 'intro', 'calm', 'Then we walk softer than the dog hears.'],
    ['su', 'start', 'calm', 'The codes we stole open the outer door. No dog required.', { when: ['codesStolen'] }],
    ['phantom', 'event:tracker', 'calm', 'The tracker still sings. The vault car is in the keep. Exactly where Su said.', { when: ['cellTracked'] }],
    ['phantom', 'objective:0:done', 'calm', 'At the sea gate. Su, the controls.'],
    ['su', 'objective:1:done', 'triumphant', 'Gate open. The harbour is yours, Auntie.'],
    ['nadira', 'objective:2:done', 'triumphant', 'There\'s our light! All boats, go, go, go!', P3],
    ['lantern', 'objective:2:done', 'calm', 'The Coalition, arriving by sea. How theatrical. Do mind the guns.', { delay: 5 }],
    ['nadira', 'event:alarm', 'urgent', 'They saw you before the beacon! The boats can\'t land under those guns!', INT],
    ['rafi', 'objective:3:done', 'triumphant', 'Batteries silent! Even the seagulls are cheering!'],
    ['lantern', 'event:yacht', 'calm', 'Lot withdrawn, again. Auntie, you are bad for business. See you at the Rock.', P3],
    ['phantom', 'objective:4:done', 'grim', 'The fortress is ours. The yacht is a light on the water. He has the cell.'],
    ['nadira', 'idle-hint', 'calm', 'No shooting before the beacon. Phantom stays hidden while he is still.', { priority: 1 }],
    ['nadira', 'win', 'grim', 'A rock in the Grey Sea. I cannot take it alone.'],
    ['nadira', 'win', 'calm', 'Get me the Americans. And the General. Tell them Auntie is buying the coffee.'],
    ['nadira', 'lose', 'grim', 'The light went out. The boats turned back.'],
  ]),
  // red1 Red Cell (joint finale, player picks a faction) — 0 beachhead, 1 three batteries, 2 heroes to vault, 3 hold vault 2:00, 4 keep, 5 allies stand, 6 bonus 30:00
  ...lines('red1', [
    ['callaway', 'intro', 'calm', 'Marrow Rock. Three beaches, three armies, one auctioneer.'],
    ['lan', 'intro', 'calm', 'An American, a Coalition commander and an old Chinese general. The joke writes itself.'],
    ['nadira', 'intro', 'calm', 'Nobody laughs until we are on the beach. Then we laugh a lot.'],
    ['lantern', 'intro', 'calm', 'Final lot. Bidding opens at dusk. Ladies, gentlemen, armies. Together, for once.'],
    ['su', 'start', 'calm', 'Red Lotus on the south beach. I owe each of you something.', { when: ['suFreed'] }],
    ['okafor', 'start', 'triumphant', 'Halo flight overhead. All three armies, smile for the cameras.', { when: ['haloRescued'] }],
    ['moreno', 'start', 'calm', 'Second Brigade volunteers are with us, Colonel. Guess the coffee worked.', { when: ['brigadeSpared'] }],
    ['zhao', 'start', 'triumphant', 'The Red Dragon crossed a sea for this. Do not disappoint me, Rock!', { when: ['dragonLived'] }],
    ['callaway', 'objective:0:done', 'triumphant', 'Beachhead secure. Allies are ashore. Push for the batteries.'],
    ['lan', 'objective:1:done', 'triumphant', 'The headlands are silent. The Rock is naked.'],
    ['nadira', 'event:storm', 'urgent', 'Storm front! Vision\'s going! Stay close to your friends, whoever they are today.'],
    ['phantom', 'objective:2:reveal', 'calm', 'The vault is in the sea cave. Heroes only. Too narrow for armies.'],
    ['zhao', 'objective:2:done', 'triumphant', 'The Dragon, the Titan and the Phantom at one door! History will not believe it.'],
    ['anvil', 'objective:2:done', 'calm', 'Nice to meet you fellas. Let\'s open this thing.', { delay: 5 }],
    ['lantern', 'objective:3:reveal', 'grim', 'You know, I sold each of you the same rumour. You all paid in full.'],
    ['bao', 'objective:3:done', 'triumphant', 'The vault is open! The cell is intact! Please, nobody drop it.'],
    ['lantern', 'objective:4:done', 'grim', 'Well. No more auctions. I suppose I shall have to find an honest job.'],
    ['callaway', 'idle-hint', 'calm', 'Ping your allies. They read markers. One push, three beaches.', { priority: 1 }],
    ['nadira', 'win', 'calm', 'Three armies on one rock, and nobody shot each other. Write that down.'],
    ['lan', 'lose', 'grim', 'The Rock holds. The Lantern sells again tomorrow.'],
  ]),
  // Epilogues: faction finales (epi_*) after their win outro; red1 endings by first matching STORY.endings entry.
  ...lines('end', [
    ['callaway', 'ending:epi_usa', 'calm', 'Second Brigade\'s colours are back where they belong. Voss isn\'t.'],
    ['moreno', 'ending:epi_usa', 'calm', 'Colonel, can we take a day off before the next apocalypse?'],
    ['callaway', 'ending:epi_usa', 'calm', 'Half a day, Lieutenant. Don\'t get used to it.'],
    ['lan', 'ending:epi_chn', 'grim', 'The Iron Gate is quiet again. We buried our dead. We did not bury the lesson.'],
    ['bao', 'ending:epi_chn', 'calm', 'I will build another cell one day. A smaller one. With a lock.'],
    ['zhao', 'ending:epi_chn', 'triumphant', 'And I will guard it. Loudly.'],
    ['nadira', 'ending:epi_mec', 'grim', 'We came home with fewer than we left with. We always do.'],
    ['rafi', 'ending:epi_mec', 'calm', 'Auntie, the market made money while we were gone!'],
    ['nadira', 'ending:epi_mec', 'calm', 'Of course it did. Markets don\'t grieve.'],
    ['bao', 'ending:sunrise', 'triumphant', 'We plug it into the Old Quarter grid. Ten thousand homes, lights on all winter.'],
    ['nadira', 'ending:sunrise', 'calm', 'A weapon that cooks dinner. Now that is a lot worth bidding on.'],
    ['lantern', 'ending:sunrise', 'grim', '...I would have sold it for so much more.'],
    ['lan', 'ending:sunrise', 'calm', 'Then the Iron Gate can sleep. It has been awake for a long time.'],
    ['su', 'ending:three_keys', 'calm', 'Three keys. One for each of us. Let the generals argue in some other war.'],
    ['callaway', 'ending:three_keys', 'calm', 'Off the record, it was a pleasure. On the record, we never met.'],
    ['magpie', 'ending:three_keys', 'calm', 'For the record, I knew you would all get along. Invoice to follow.'],
    ['lan', 'ending:three_keys', 'calm', 'Three armies, three keys, and not one of us trusts the others. That is how it should be.'],
    ['nadira', 'ending:ashes', 'grim', 'Bury it under the Rock. Pour concrete. Nobody gets to own the sun.'],
    ['callaway', 'ending:ashes', 'grim', 'The Lantern is in custody. His buyers are not. Somebody always gets away.'],
    ['lan', 'ending:ashes', 'calm', 'Dr. Bao will build another one day. I hope he builds it slower.'],
    ['magpie', 'ending:ashes', 'grim', 'Somebody will buy the sunrise anyway. Remember that when you bid.'],
  ]),
];

// ---------- side-mission lines (brief/in-mission/outcome; 101+ = consequence played at next mission start) ----------
export const SIDE_LINES: Line[] = [
  ...lines('sm_wire', [
    ['su', 'intro', 'calm', 'An American relay sits north of the pass. Cut it and their waves lose their timing.'],
    ['su', 'objective:0:done', 'triumphant', 'Relay down. Let them coordinate by shouting.'],
    ['su', 'lose', 'grim', 'The relay stands. They will be early and they will be organized.'],
  ]),
  line('sm_wire', 101, 'su', 'start', 'calm', 'Because you cut their relay, the Americans are coordinating by runner. Their waves will be late.', { when: ['relayCut'] }),
  line('sm_wire', 102, 'su', 'start', 'grim', 'Their relay survived. Expect the first wave early.', { when: ['relayIntact'] }),
  ...lines('sm_goatpath', [
    ['zhao', 'intro', 'triumphant', 'A goat found a path up the western ridge. If a goat can climb it, so can Zhao Ren!'],
    ['zhao', 'objective:0:done', 'calm', 'The path is real. Narrow, steep, and smells of goat. Perfect.'],
    ['zhao', 'objective:1:done', 'triumphant', 'Ridge rig captured. Leave a rocket team; they will enjoy the view.'],
    ['lan', 'lose', 'grim', 'The ridge stays theirs, Captain. Come down before you are noticed.'],
  ]),
  line('sm_goatpath', 101, 'zhao', 'start', 'triumphant', 'Because you found the goat path, my rocket team is already waiting on the ridge.', { when: ['ridgeScouted'] }),
  ...lines('sm_longwalk', [
    ['nadira', 'intro', 'grim', 'Before anything burns in Viper Canyon, the herders walk out. Every family, every truck.'],
    ['rafi', 'timer:60', 'urgent', 'Patrol lights at the junction! The trucks have to go now!'],
    ['nadira', 'win', 'calm', 'Everyone is out. Now the canyon is just rock and soldiers.'],
    ['nadira', 'lose', 'grim', 'We lost trucks. We lost people. That is not a sentence I like saying.'],
  ]),
  line('sm_longwalk', 101, 'magpie', 'start', 'calm', 'The herders you saved left a gift: patrol routes. Your alert meter will thank you.', { when: ['civiliansOut'] }),
  ...lines('sm_littlehawk', [
    ['rafi', 'intro', 'urgent', 'Phantom, they have my scouts at the north-west camp. Please. My mother will kill me.'],
    ['phantom', 'intro', 'calm', 'Your mother taught me to shoot, Rafi. We go quietly.'],
    ['phantom', 'objective:0:done', 'calm', 'Guards are sleeping. The permanent kind.'],
    ['rafi', 'win', 'triumphant', 'Everyone is out! Phantom, you are the best, I will name a goat after you!'],
    ['nadira', 'lose', 'grim', 'They moved the scouts deeper into the canyon. More guards now.'],
  ]),
  line('sm_littlehawk', 101, 'phantom', 'start', 'calm', 'Rafi\'s scouts are with us. The north-west camp is empty tonight.', { when: ['scoutsFreed'] }),
  line('sm_littlehawk', 102, 'nadira', 'start', 'grim', 'The scouts were moved. Twice the guards at the north-west camp.', { when: ['scoutsMoved'] }),
  ...lines('sm_spotters', [
    ['moreno', 'intro', 'calm', 'Four beacons, three gun parks, one jeep with questionable brakes. Let\'s paint the table.'],
    ['moreno', 'objective:0:done', 'triumphant', 'Last beacon live. Every gun up there has a target on its back.'],
    ['callaway', 'lose', 'grim', 'Beacons are down. They\'ll be watching the cliffs now.'],
  ]),
  line('sm_spotters', 101, 'callaway', 'start', 'calm', 'Thanks to the beacons, their gun parks start damaged and visible. Hit them early.', { when: ['gunsSpotted'] }),
  ...lines('sm_halo', [
    ['okafor', 'intro', 'calm', 'My birds are dry. Three fuel trucks across Ashford bridge, and Halo flies again.'],
    ['moreno', 'timer:90', 'urgent', 'Leftover insurgents on the far bank. Guess they didn\'t get the memo.'],
    ['okafor', 'win', 'triumphant', 'Fuel\'s in. Halo wing owes you a ride, Commander.'],
    ['okafor', 'lose', 'grim', 'Not enough fuel. We fly what we can.'],
  ]),
  line('sm_halo', 101, 'okafor', 'start', 'calm', 'Because you fuelled my wing, two gunships join the fight at five minutes.', { when: ['haloFueled'] }),
  ...lines('sm_ferryman', [
    ['bao', 'intro', 'calm', 'The western shore rig would make a lovely artillery post. Please take it. Politely.'],
    ['lan', 'objective:1:reveal', 'calm', 'Rig taken. Now hold it while the Bureau sets up.'],
    ['bao', 'win', 'triumphant', 'Post established! I have named the howitzer. You may not know its name.'],
    ['lan', 'lose', 'grim', 'The western shore is theirs. Their helicopters will remember us.'],
  ]),
  line('sm_ferryman', 101, 'bao', 'start', 'calm', 'Our western shore post is ready: one howitzer, and a supply drop at two minutes.', { when: ['westShore'] }),
  ...lines('sm_wetpowder', [
    ['su', 'intro', 'calm', 'The Americans wired the southern causeway. My sappers will make their powder wet.'],
    ['su', 'event:alert50', 'urgent', 'A sentry is curious. Be less interesting.'],
    ['su', 'objective:0:done', 'triumphant', 'All charges soaked. When they press the button, nothing will happen.'],
    ['su', 'event:alarm', 'urgent', 'We are seen! Abort, abort!', INT],
  ]),
  line('sm_wetpowder', 101, 'su', 'start', 'calm', 'Because my sappers wet their charges, the southern causeway will not fall.', { when: ['causewaySaved'] }),
  line('sm_wetpowder', 102, 'su', 'start', 'grim', 'They caught my sappers. The island garrison is awake and waiting.', { when: ['saboteursCaught'] }),
  ...lines('sm_magpie', [
    ['magpie', 'intro', 'urgent', 'Auntie, darling, small problem. The Lantern wants me dead by sunrise. Discount for a rescue?'],
    ['nadira', 'intro', 'grim', 'You sold us a fire, Magpie. Give me one reason.'],
    ['magpie', 'intro', 'calm', 'I know where the auction is. And who is bidding. Two reasons.'],
    ['phantom', 'timer:120', 'urgent', 'Contractors on the canyon road. Professionals. Move the bird.'],
    ['magpie', 'win', 'triumphant', 'Alive! Wonderful! Nobody tell my other clients.'],
    ['nadira', 'lose', 'grim', 'Magpie is gone. Whatever they knew went with them.'],
  ]),
  line('sm_magpie', 101, 'magpie', 'start', 'calm', 'As promised: every enemy base marked, and Informants on call.', { when: ['magpieSaved'] }),
  ...lines('sm_paymaster', [
    ['nadira', 'intro', 'calm', 'Voss pays his men in cash, in a convoy, on the east road. Let\'s be the tax office.'],
    ['rafi', 'timer:45', 'urgent', 'Convoy spotted! One jeep, two trucks, one very grumpy tank!'],
    ['nadira', 'objective:0:done', 'triumphant', 'Paymaster down. Somewhere, a mercenary is reconsidering his career.'],
    ['nadira', 'lose', 'grim', 'The money got through. Voss\'s men will fight well-fed.'],
  ]),
  line('sm_paymaster', 101, 'rafi', 'start', 'triumphant', 'Without their payroll the US garrison starts poor and slow. And we kept the change!', { when: ['paymasterDown'] }),
  ...lines('sm_dryfeet', [
    ['zhao', 'intro', 'triumphant', 'Before we fight on Gao\'s dam, we learn his river. Scouts, mark every ford!'],
    ['bao', 'objective:0:done', 'calm', 'Fords marked, high rocks flagged. The river has no more secrets.'],
    ['lan', 'lose', 'grim', 'The scouts were driven off. We fight on wet ground.'],
  ]),
  ...lines('sm_letters', [
    ['lan', 'intro', 'calm', 'A loyalist courier rides the Iron Gate road tonight. In his bag, a letter from the Doctor.'],
    ['zhao', 'objective:0:done', 'triumphant', 'Courier stopped! The letter is in code... and in very bad handwriting.'],
    ['lan', 'win', 'calm', 'A map of the arsenal prison, drawn by a prisoner. Well done, Doctor.'],
    ['lan', 'lose', 'grim', 'The courier escaped. We go into the arsenal blind.'],
  ]),
  ...lines('sm_flightline', [
    ['moreno', 'intro', 'calm', 'Three radar masts feed the AA nests on the west cliffs. Night hike, anyone?'],
    ['moreno', 'objective:0:done', 'triumphant', 'Masts down. Their AA just went nearsighted.'],
    ['callaway', 'lose', 'grim', 'They spotted the team. Expect sharp AA in the morning.'],
  ]),
  ...lines('sm_witness', [
    ['callaway', 'intro', 'calm', 'A Brigade sergeant wants out, and he knows Voss\'s next move. Get him out of Port Merrow.'],
    ['moreno', 'timer:90', 'urgent', 'Voss\'s people are sweeping the town. Move the sergeant, now!'],
    ['moreno', 'win', 'triumphant', 'Sergeant\'s safe. Says Voss is going for Ashford. For the Titans.'],
    ['callaway', 'lose', 'grim', 'We lost the witness. We\'ll learn Voss\'s plan the hard way.'],
  ]),
  ...lines('sm_tunnels', [
    ['rafi', 'intro', 'calm', 'My grandfather\'s smuggling tunnels run under the Iron Line. Lantern guards are sitting on them.'],
    ['nadira', 'objective:1:reveal', 'calm', 'Tunnels are ours. Hold them while the builders shore them up.'],
    ['rafi', 'win', 'triumphant', 'Tunnels ready! Grandfather would cry. Or ask for a cut.'],
    ['nadira', 'lose', 'grim', 'The Lantern holds the tunnels. We hit the train the hard way.'],
  ]),
  ...lines('sm_lamplighter', [
    ['su', 'intro', 'calm', 'The Lantern\'s boat crews carry the sea-gate codes. The boathouse in Corvo village. Quietly.'],
    ['phantom', 'objective:0:done', 'calm', 'Codebook in hand. The boat crew is still asleep. Mostly.'],
    ['nadira', 'lose', 'grim', 'They know someone was in the boathouse. They will change the codes.'],
  ]),
  ...lines('sm_threeflags', [
    ['callaway', 'intro', 'calm', 'Three armies, three radio nets, zero common language. Hold the relay islet so we can talk.'],
    ['lan', 'objective:0:done', 'calm', 'The relay is ours. For the first time, we hear each other.'],
    ['nadira', 'win', 'triumphant', 'Joint net live. Please keep the swearing to your own language.'],
    ['nadira', 'lose', 'grim', 'The relay fell. We will coordinate by shouting. Very loudly.'],
  ]),
  line('sm_threeflags', 101, 'nadira', 'start', 'calm', 'Because we hold the joint net, our allies answer your pings at once.', { when: ['jointNet'] }),
];

// ---------- regular game voice ----------
export type VoiceClass = 'infantry' | 'vehicle' | 'air' | 'hero' | 'builder' | 'truck' | 'announcer';
// Unit events come from input acks (select/move/attack) and lastHit; for builder/truck 'attack' is the work order (build/repair/haul).
export type UnitEvent = 'select' | 'move' | 'attack' | 'underFire';
export type AnnouncerEvent =
  | 'unitReady' | 'constructionComplete' | 'upgradeComplete' | 'heroReady' | 'heroLost' | 'enemyHeroReady' | 'baseUnderAttack' | 'lowFunds'
  | 'powerReady' | 'powerIncoming' | 'marketBuilt' | 'newTech' | 'unitLost' | 'pointCaptured' | 'pointLost' | 'promoted';
export type GameEventKey = UnitEvent | AnnouncerEvent;

export const UNIT_CLASS: Record<UnitKind, VoiceClass> = {
  squad: 'infantry', rpg: 'infantry', sniper: 'infantry', tank: 'vehicle', jeep: 'vehicle', aa: 'vehicle', howitzer: 'vehicle', ironside: 'vehicle', hunter: 'vehicle', vbied: 'vehicle', convoy: 'vehicle',
  heli: 'air', builder: 'builder', truck: 'truck', titan: 'hero', dragon: 'hero', phantom: 'hero', apc: 'vehicle', medic: 'infantry',
};
export const HERO_SPEAKER: Record<FactionId, SpeakerId> = { aegis: 'anvil', dominion: 'zhao', militia: 'phantom' };

type Pool<E extends string> = Record<E, string[]>;
const GAME_POOLS: Record<FactionId, Record<Exclude<VoiceClass, 'announcer'>, Pool<UnitEvent>> & { announcer: Pool<AnnouncerEvent> }> = {
  aegis: {
    infantry: {
      select: ['Rangers, go.', 'Squad here.', 'Ready, sir.', 'What\'s the play?', 'Boots on, weapons hot.'],
      move: ['Moving.', 'Copy, on the way.', 'Oscar Mike.', 'Relocating.', 'Double time!'],
      attack: ['Engaging!', 'Weapons free!', 'Light \'em up!', 'Target acquired.', 'Suppressing fire!'],
      underFire: ['Taking fire!', 'Contact, contact!', 'We\'re pinned!', 'Need support here!'],
    },
    vehicle: {
      select: ['Armor standing by.', 'Crew ready.', 'Engines warm.', 'Driver here.'],
      move: ['Rolling out.', 'Moving to position.', 'Tracks turning.', 'On our way.'],
      attack: ['Firing!', 'Target, up!', 'Main gun, fire!', 'Sending it.'],
      underFire: ['We\'re hit!', 'Armor\'s taking hits!', 'Hull damage!', 'Hostiles on us!'],
    },
    air: {
      select: ['Rotors turning.', 'Gunship on station.', 'Eyes in the sky.', 'Air cav, go ahead.'],
      move: ['Vectoring.', 'Low and fast.', 'Copy, repositioning.', 'Wheels up.'],
      attack: ['Guns, guns, guns!', 'Rockets away!', 'Target painted, engaging.', 'Making my run.'],
      underFire: ['Taking ground fire!', 'Flak! Breaking off!', 'Warning lights everywhere!', 'Bird\'s hit!'],
    },
    hero: {
      select: ['Anvil.', 'Titan\'s up. Talk.', 'Reactor\'s purring.', 'Go ahead.'],
      move: ['Walking. Mind your toes.', 'Moving.', 'Coming through.', 'Heading there.'],
      attack: ['Anvil engaging.', 'Hammer down.', 'That one\'s mine.', 'Cannon hot.'],
      underFire: ['Scratching the paint.', 'That stung.', 'Armor holding. Barely.', 'Taking hits. Still walking.'],
    },
    builder: {
      select: ['Engineer here.', 'Got a hammer, need a job.', 'Builder ready.', 'What are we raising?'],
      move: ['Heading out.', 'Moving the toolbox.', 'On it.', 'Relocating.'],
      attack: ['Laying foundation.', 'Let\'s pour some concrete.', 'Construction underway.', 'Fixing it.'],
      underFire: ['Engineers under fire!', 'I\'m unarmed here!', 'Get me some cover!', 'Builder taking hits!'],
    },
    truck: {
      select: ['Supply truck.', 'Hauling and ready.', 'Logistics, go.', 'Truck\'s fuelled.'],
      move: ['Rolling.', 'Taking the long way.', 'Moving cargo.', 'On the road.'],
      attack: ['Loading up.', 'Cash run, copy.', 'Hauling to HQ.', 'Pick-up confirmed.'],
      underFire: ['Convoy under fire!', 'They\'re shooting the truck!', 'Cargo\'s in danger!', 'Need an escort!'],
    },
    announcer: {
      unitReady: ['Unit ready.', 'Unit deployed.', 'Reinforcements ready.', 'Training complete.'],
      constructionComplete: ['Construction complete.', 'Structure online.', 'Building ready.', 'Facility operational.'],
      upgradeComplete: ['Upgrade complete.', 'Research complete.', 'Upgrade online.', 'New capability installed.'],
      heroReady: ['Titan Prototype online.', 'Anvil is ready.', 'Titan deployed.', 'Prototype armor active.'],
      heroLost: ['Titan Prototype lost.', 'Anvil is down.', 'Titan destroyed.', 'We have lost the Titan.'],
      enemyHeroReady: ['Warning: enemy hero detected.', 'Hostile prototype on the field.', 'Enemy champion deployed.', 'Caution: enemy hero active.'],
      baseUnderAttack: ['Our base is under attack.', 'Base under fire.', 'Warning: hostiles in the base.', 'Structures taking damage.'],
      lowFunds: ['Insufficient funds.', 'Low funds.', 'Budget exhausted.', 'We need more money.'],
      powerReady: ['Support power ready.', 'Strike available.', 'Power charged.', 'General\'s power ready.'],
      powerIncoming: ['Warning: enemy strike incoming.', 'Incoming!', 'Enemy bombardment detected.', 'Take cover. Strike inbound.'],
      marketBuilt: ['Commerce Exchange open.', 'Trade online.', 'Exchange operational.', 'Markets open.'],
      newTech: ['New technology available.', 'New options unlocked.', 'Tech tree expanded.', 'Fresh hardware approved.'],
      unitLost: ['Unit lost.', 'Unit destroyed.', 'We have lost a unit.', 'Casualty reported.'],
      pointCaptured: ['Position secured.', 'Point captured.', 'Objective point is ours.', 'Site secured.'],
      pointLost: ['Position lost.', 'We have lost a point.', 'Site captured by the enemy.', 'Point overrun.'],
      promoted: ['Unit promoted.', 'Veterancy gained.', 'Unit ranked up.', 'Promotion earned.'],
    },
  },
  dominion: {
    infantry: {
      select: ['For the People.', 'Riflemen ready.', 'Awaiting orders.', 'Squad assembled.'],
      move: ['Advancing.', 'By your command.', 'We move together.', 'Forward.'],
      attack: ['Open fire!', 'Strike them down!', 'Together, fire!', 'Engaging the enemy!'],
      underFire: ['Under fire! Hold the line!', 'We are pressed!', 'Casualties! Close ranks!', 'Enemy fire, comrades!'],
    },
    vehicle: {
      select: ['Tank Works crew reporting.', 'Heavy armor ready.', 'Steel and patience.', 'The crew awaits.'],
      move: ['Tracks rolling.', 'Advancing heavily.', 'Proceeding.', 'Moving out, slow and certain.'],
      attack: ['Main gun firing!', 'Crush them!', 'Target in sight!', 'The gun speaks!'],
      underFire: ['Armor struck!', 'Hit, still rolling!', 'Hull breach!', 'Enemy guns on us!'],
    },
    air: {
      select: ['Gunship ready.', 'The sky is ours.', 'Rotor spun up.', 'Pilot reporting.'],
      move: ['Flying.', 'Changing heading.', 'Over the hills.', 'Course set.'],
      attack: ['Rockets released!', 'Strafing run!', 'Diving on target!', 'Firing from above!'],
      underFire: ['Anti-air fire!', 'Rotor damaged!', 'Hit, climbing!', 'Evading!'],
    },
    hero: {
      select: ['The Red Dragon roars!', 'Zhao Ren, at your service!', 'The Dragon is awake.', 'Speak, and I thunder.'],
      move: ['The Dragon walks!', 'Make way!', 'Rolling like a storm.', 'Onward!'],
      attack: ['Feel the Dragon\'s breath!', 'Burn them!', 'Into the fire!', 'No one stands before me!'],
      underFire: ['Ha! Is that all?', 'They tickle the Dragon!', 'Armor scorched, spirit unbroken!', 'They dare?'],
    },
    builder: {
      select: ['Engineer Corps.', 'Plans ready.', 'Five-year schedule, one-day delivery.', 'Builder present.'],
      move: ['Moving to site.', 'Relocating.', 'Quickly, quickly.', 'Proceeding.'],
      attack: ['Construction begins!', 'Raise it high!', 'Foundation laid.', 'Building for the People.'],
      underFire: ['Engineers attacked!', 'Construction under fire!', 'Protect the builders!', 'We need soldiers here!'],
    },
    truck: {
      select: ['Supply column.', 'Truck ready.', 'Cargo awaits.', 'Logistics Bureau.'],
      move: ['Driving.', 'On the supply road.', 'Moving goods.', 'Route confirmed.'],
      attack: ['Loading supplies.', 'Hauling to base.', 'Quota in progress.', 'Delivery underway.'],
      underFire: ['Supply truck attacked!', 'The cargo is threatened!', 'Escort needed!', 'Truck under fire!'],
    },
    announcer: {
      unitReady: ['Unit prepared.', 'The unit is ready.', 'Reinforcements assembled.', 'Training fulfilled.'],
      constructionComplete: ['Construction complete.', 'The structure stands.', 'Finished on schedule.', 'The structure serves.'],
      upgradeComplete: ['Research complete.', 'The Bureau delivers.', 'Upgrade achieved.', 'Advancement complete.'],
      heroReady: ['The Red Dragon is ready.', 'Red Dragon rolls out.', 'The Dragon awakens.', 'Heavy tank Red Dragon prepared.'],
      heroLost: ['The Red Dragon has fallen.', 'Red Dragon destroyed.', 'We have lost the Dragon.', 'The Dragon sleeps.'],
      enemyHeroReady: ['An enemy hero has appeared.', 'Warning: enemy champion.', 'A hostile hero walks the field.', 'Enemy elite unit detected.'],
      baseUnderAttack: ['Our base is attacked.', 'The base is under fire!', 'Enemy within our walls.', 'Defend the base!'],
      lowFunds: ['Funds insufficient.', 'The treasury is empty.', 'Resources depleted.', 'We require more funds.'],
      powerReady: ['Strike prepared.', 'Artillery awaits your order.', 'Support power ready.', 'The guns are ready.'],
      powerIncoming: ['Enemy bombardment incoming!', 'Take cover, strike inbound!', 'Warning: enemy strike!', 'Shells incoming!'],
      marketBuilt: ['People\'s Trade Hall open.', 'Trade Hall operating.', 'Commerce serves the People.', 'Trade has begun.'],
      newTech: ['New technology granted.', 'The Bureau releases new designs.', 'Arsenal expanded.', 'New equipment available.'],
      unitLost: ['Unit lost.', 'A unit has fallen.', 'Losses reported.', 'Unit destroyed.'],
      pointCaptured: ['Position taken.', 'The site is ours.', 'Point captured.', 'Territory secured.'],
      pointLost: ['Position lost.', 'The site has fallen.', 'Point taken by the enemy.', 'Territory lost.'],
      promoted: ['Unit honoured.', 'Promotion granted.', 'Veteran status achieved.', 'Merit recognized.'],
    },
  },
  militia: {
    infantry: {
      select: ['Yalla, what now?', 'Fighters here.', 'Ready, boss.', 'We\'re listening.'],
      move: ['Going.', 'Quick feet.', 'Through the alleys.', 'Moving, moving.'],
      attack: ['Hit them!', 'Now! Now!', 'Ambush!', 'From the shadows!'],
      underFire: ['They found us!', 'Heavy fire, boss!', 'Get down!', 'We\'re bleeding here!'],
    },
    vehicle: {
      select: ['Engine\'s running. Mostly.', 'Technical ready.', 'Wheels and guns.', 'Driver here, boss.'],
      move: ['Hold on to something.', 'Driving.', 'Shortcut!', 'Off-road, no problem.'],
      attack: ['Open up!', 'Fire everything!', 'Bring it down!', 'Give them the horn!'],
      underFire: ['Bodywork\'s gone!', 'We\'re hit!', 'Engine smoking!', 'Too hot, too hot!'],
    },
    air: {
      select: ['Raider up.', 'The rotors are borrowed, but they spin.', 'Chopper here.', 'Ready to fly.'],
      move: ['Flying low.', 'Over the dunes.', 'On my way.', 'Hugging the ground.'],
      attack: ['Rockets!', 'Diving in!', 'Surprise from above!', 'Strafing!'],
      underFire: ['Flak! Flak!', 'Hit, still flying!', 'Smoke in the cabin!', 'Pull up, pull up!'],
    },
    hero: {
      select: ['Phantom.', 'I\'m already here.', 'Speak softly.', 'Waiting.'],
      move: ['Like smoke.', 'Unseen.', 'Moving.', 'Through the dark.'],
      attack: ['Quietly.', 'One breath, one shot.', 'They won\'t hear it.', 'Goodnight.'],
      underFire: ['I\'ve been seen.', 'Close. Too close.', 'Fading back.', 'They have my scent.'],
    },
    builder: {
      select: ['Builder here.', 'Bricks and sweat.', 'What shall we raise?', 'Hands ready.'],
      move: ['On my way.', 'Carrying the shovel.', 'Moving.', 'Going there.'],
      attack: ['Building!', 'Cheap and strong.', 'Tape and concrete, best combination.', 'Digging in.'],
      underFire: ['They\'re shooting the builder!', 'I\'m not a soldier!', 'Cover me!', 'Builder under fire!'],
    },
    truck: {
      select: ['Truck here.', 'Cargo ready.', 'Delivery service.', 'Smuggler\'s wheels.'],
      move: ['Driving.', 'Back roads.', 'On the way.', 'Moving the goods.'],
      attack: ['Loading cash.', 'Money run!', 'Hauling it home.', 'Profit incoming.'],
      underFire: ['Truck hit!', 'They want our money!', 'Help the truck!', 'Taking fire on the road!'],
    },
    announcer: {
      unitReady: ['Fighters ready.', 'Unit ready, boss.', 'New blood arrived.', 'Ready to go.'],
      constructionComplete: ['Done building.', 'It\'s up!', 'Construction finished.', 'Structure ready.'],
      upgradeComplete: ['Upgrade done.', 'We improved it. Somehow.', 'New trick learned.', 'Upgrade ready.'],
      heroReady: ['The Phantom has arrived.', 'Phantom ready.', 'The ghost walks.', 'Phantom Commander on the field.'],
      heroLost: ['The Phantom has fallen.', 'We\'ve lost the Phantom.', 'Phantom down!', 'The ghost is gone.'],
      enemyHeroReady: ['Careful, enemy hero!', 'Big trouble on the field.', 'They\'ve sent a champion.', 'Enemy hero spotted.'],
      baseUnderAttack: ['They\'re hitting the base!', 'Base under attack!', 'Enemy at our door!', 'Defend home!'],
      lowFunds: ['We\'re broke.', 'No money, boss.', 'Pockets empty.', 'Need cash.'],
      powerReady: ['Ready to strike.', 'Power ready, boss.', 'Our surprise is ready.', 'Strike available.'],
      powerIncoming: ['Incoming! Get down!', 'Strike coming!', 'They\'re bombing us!', 'Take cover!'],
      marketBuilt: ['Black Market open for business.', 'The Market is open.', 'Money flows.', 'Business is good.'],
      newTech: ['New toys!', 'New tech available.', 'Fresh goods on the shelf.', 'We got something new.'],
      unitLost: ['We lost one.', 'Unit down.', 'Fighter fallen.', 'Loss reported.'],
      pointCaptured: ['It\'s ours now.', 'Point captured.', 'Taken!', 'We hold it.'],
      pointLost: ['We lost the point.', 'They took it.', 'Point gone.', 'Site lost.'],
      promoted: ['Veteran now.', 'Promoted!', 'Getting good.', 'Unit gained rank.'],
    },
  },
};

const GAME_MOOD: Partial<Record<GameEventKey, Mood>> = {
  underFire: 'urgent', baseUnderAttack: 'urgent', powerIncoming: 'urgent', lowFunds: 'calm', heroLost: 'grim', unitLost: 'grim', pointLost: 'grim',
  attack: 'urgent', enemyHeroReady: 'urgent', heroReady: 'triumphant', promoted: 'triumphant', pointCaptured: 'triumphant', marketBuilt: 'triumphant',
};
const GAME_PRIO: Partial<Record<GameEventKey, 1 | 2 | 3>> = { select: 1, move: 1, attack: 1, underFire: 2, baseUnderAttack: 3, heroLost: 3, powerIncoming: 3, enemyHeroReady: 3 };

// Ids: vo.game.<faction>.<class>.<event>.<n>; one random variant per trigger, engine throttles per class/event.
export const GAME_LINES: Line[] = (Object.entries(GAME_POOLS) as [FactionId, Record<VoiceClass, Record<string, string[]>>][]).flatMap(([f, classes]) =>
  (Object.entries(classes) as [VoiceClass, Record<string, string[]>][]).flatMap(([c, evs]) =>
    Object.entries(evs).flatMap(([e, texts]) => texts.map((text, i): Line => ({
      id: `vo.game.${f}.${c}.${e}.${i + 1}`, mission: 'game', speaker: c === 'hero' ? HERO_SPEAKER[f] : (`${f}.${c}` as SpeakerId), text,
      trigger: `game:${e as GameEventKey}`, priority: GAME_PRIO[e as GameEventKey] ?? 2, interrupt: false, mood: GAME_MOOD[e as GameEventKey] ?? 'calm', subtitle: true,
    })))));

// ---------- cutscenes ----------
// Where: a named place of the mission (STORY places, world units) or a map fraction {fx,fz} in 0..1.
export type Where = string | { fx: number; fz: number };
export interface Shot {
  at: Where; dur: number; ease: Ease;
  zoom: number; zoomTo?: number;   // stage.zoom (visible world height; gameplay default 70)
  yaw: number; yawTo?: number;     // degrees (gameplay default 45); yawTo orbits during the shot
  pitch?: number;                  // degrees (gameplay default 38)
  pan?: Where;                     // camera target glides from `at` to `pan`
  caption?: string;                // location/time stamp, typed in lower-left
  lines?: string[];                // LINES ids started at shot start, queued in order
  ending?: boolean;                // also queue the lines of the ending chosen by STORY.endings (red1 outro only)
  shake?: number;                  // stage.shake impulse at shot start
}
export interface Cutscene {
  id: string; mission: MissionId; kind: 'intro' | 'beat' | 'outro-win' | 'outro-lose';
  trigger: Trigger;
  letterbox: boolean; letterboxFade: number; // seconds for bars to slide in/out
  fadeFromBlack?: number; fadeToBlack?: number;
  skippable: true;      // Esc skips to the end state (camera restored, remaining lines dropped)
  pauseSim: boolean;    // intro/outro pause the sim; beats run live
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

// ---------- story ----------
export type Biome = 'temperate' | 'desert' | 'urban';
// Hand-built map brief for the engine dev: slots/points use world units; features are sculpt notes in plain words.
export interface MapBrief { id: string; name: string; size: number; biome: Biome; slots: Pt[]; points: ['rig' | 'supply' | 'plant', number, number][]; features: string[] }
// Like missions.ts Side; slot = map slot index, when = only present if the conditions hold ('pick:<faction>' = the faction the player picked).
export interface SideSpec { name: string; faction: FactionId; sub: string; ai?: Difficulty; team?: number; money?: number; income?: number; wake?: number; slot?: number; when?: Cond[] }
// A scripted beat: key becomes the r.once/r.every key, so 'event:<key>' lines and cutscenes attach to it.
export interface Beat { key: string; when: string; does: string }
export interface MissionDesign {
  name: string; kind: string; shape: string; faction: FactionId | 'pick'; sub: string; date: string;
  location: { x: number; y: number; label: string };   // world-map marker (1000×500 briefing SVG)
  map: MapBrief | string;                                // string = reuse an existing/earlier map id
  daynight: 'day' | 'night' | 'cycle'; seed: number; money: number; base: boolean; startSlot?: number | Record<FactionId, number>;
  start: { buildings: BuildingSpec[]; units: ForceSpec[]; hero: boolean };
  unlock: { units?: UnitKind[]; buildings?: BuildingType[]; upgrades?: string[]; powers?: string[] };
  others: SideSpec[]; objectives: ObjectiveSpec[]; beats: Beat[]; brief: string[];
  mirror?: MissionId;                                    // same battle seen from the other side
}
export interface StoryMission {
  id: MissionId; campaign: CampaignId; act: 1 | 2 | 3 | 4 | 5 | 6; title: string; pov: FactionId | 'pick'; date: string;
  synopsis: string; turn: string;                // what happens / what changes
  places: Record<string, Pt>;                    // world units on the mission map; cutscene `at` names resolve here ('beach' in red1 = the picked faction's beach, 'train' in mec4 = the train if alive)
  setsFlags: { flag: Flag; on: Trigger }[];       // carry-over flags earned during the mission
  sideOffers: SideId[];                          // side missions unlocked on the world map when this mission is won
  design?: MissionDesign;                        // design-stage missions (not yet in missions.ts)
}
export interface Ending { id: EndingId; title: string; when: Cond[]; text: string }
export interface Act { n: 1 | 2 | 3 | 4 | 5 | 6; title: string; missions: MissionId[]; summary: string }
export interface Campaign { id: CampaignId; name: string; faction: FactionId | 'pick'; missions: MissionId[]; epilogue?: EndingId; requires?: MissionId[]; tagline: string }

const HQ = (types: BuildingType[], at: At): BuildingSpec[] => types.map((type) => ({ type, at }));

export const STORY: { title: string; premise: string; campaigns: Campaign[]; acts: Act[]; missions: StoryMission[]; endings: Ending[] } = {
  title: 'Red Cell',
  premise: 'A prototype power cell that can run a heavy tank for a year is stolen in transit. A stateless broker, the Lantern Syndicate, sells the same rumour to all three armies, and each one bleeds for a box the others are told it holds.',
  campaigns: [
    { id: 'usa', name: 'Overwatch', faction: 'aegis', missions: ['usa1', 'usa2', 'usa3', 'usa4', 'usa5'], epilogue: 'epi_usa', tagline: 'A colonel discovers the enemy wears her own uniform.' },
    { id: 'chn', name: 'The Iron Gate', faction: 'dominion', missions: ['chn1', 'chn2', 'chn3', 'chn4', 'chn5'], epilogue: 'epi_chn', tagline: 'An old general keeps faith with her soldiers when her superiors do not.' },
    { id: 'mec', name: 'Sand Ghosts', faction: 'militia', missions: ['mec1', 'mec2', 'mec3', 'mec4', 'mec5'], epilogue: 'epi_mec', tagline: 'Hired to light the fire, a Coalition commander decides to put it out.' },
    { id: 'joint', name: 'Red Cell', faction: 'pick', missions: ['red1'], requires: ['usa5', 'chn5', 'mec5'], tagline: 'Three armies, one beach each, one auctioneer.' },
  ],
  acts: [
    { n: 1, title: 'Sparks', missions: ['usa1', 'chn1', 'mec1'], summary: 'Forged paperwork points the armies at each other. The first lantern mark appears.' },
    { n: 2, title: 'The Auction', missions: ['usa2', 'chn2', 'mec2'], summary: 'The convoy is chased across the map. Voss defects to the Lantern, and the Coalition breaks up the auction only to lose the cell to Su.' },
    { n: 3, title: 'Fault Lines', missions: ['chn3', 'usa3', 'mec3'], summary: 'Every faction turns on its own. Gao arrests Su, Callaway hunts Voss, and Auntie buys the Lantern\'s guest list.' },
    { n: 4, title: 'High Water', missions: ['usa4', 'chn4', 'mec4'], summary: 'Wending Dam is fought from both banks, and Lan and Callaway end it with a ceasefire. Meanwhile the Coalition stops the night train and frees Su.' },
    { n: 5, title: 'Last Lights', missions: ['chn5', 'usa5', 'mec5'], summary: 'Faction finales: Lan takes back Bao from Gao, Callaway captures Voss, and Auntie drives the Lantern off the mainland.' },
    { n: 6, title: 'Red Cell', missions: ['red1'], summary: 'The three commanders land together on Marrow Rock.' },
  ],
  missions: [
    { id: 'usa1', campaign: 'usa', act: 1, title: 'First Light', pov: 'aegis', date: '04 MAY',
      synopsis: 'Callaway\'s Rangers take Ashford bridge and rig from a hired insurgent cell guarding a sealed crate.',
      turn: 'The crate is a decoy holding papers for "Iron Gate" and a paper lantern. Magpie makes first contact through the farm dead drop.',
      places: { hq: [48, 144], bridge: [152, 144], picket: [174, 146], rig: [204, 92], camp: [240, 144], farm: [70, 50], westRoad: [8, 144] },
      setsFlags: [{ flag: 'magpieContact', on: 'objective:farm:done' }], sideOffers: ['sm_wire', 'sm_goatpath'] },
    { id: 'chn1', campaign: 'chn', act: 1, title: 'Iron Gate', pov: 'dominion', date: '19 MAY',
      synopsis: 'Gen. Lan holds the pass while Dr. Bao evacuates the second cell prototype. Voss\'s 2nd Brigade comes down knowing the exact schedule.',
      turn: 'Su Lian finds that Voss\'s orders were sent in a commercial lantern cipher. Someone is selling both sides.',
      places: { hq: [144, 250], depot: [144, 206], passMouth: [144, 168], passNorth: [144, 64], enemyHq: [144, 38], ridge: [64, 110], drop: [150, 226] },
      setsFlags: [{ flag: 'ridgeSilenced', on: 'objective:ridgeGuns:done' }], sideOffers: ['sm_longwalk', 'sm_littlehawk'] },
    { id: 'mec1', campaign: 'mec', act: 1, title: 'Sand Ghosts', pov: 'militia', date: '02 JUN',
      synopsis: 'Magpie pays Auntie Nadira to burn the PLA fuel depot in Viper Canyon. Phantom leads the strike team in.',
      turn: 'The depot ledger shows the fire was paid for three times by the same lantern. The stranded convoy diverts to the Hollow Plateau.',
      places: { start: [44, 276], junction: [150, 182], depot: [254, 206], towerA: [198, 186], towerB: [160, 130], bunker: [236, 96], scouts: [66, 56], extraction: [44, 276] },
      setsFlags: [{ flag: 'ghosts', on: 'objective:ghost:done' }, { flag: 'ledger', on: 'win' }], sideOffers: ['sm_spotters', 'sm_halo'] },
    { id: 'usa2', campaign: 'usa', act: 2, title: 'Iron Rain', pov: 'aegis', date: '21 JUN',
      synopsis: 'Callaway breaks the artillery group guarding the stranded convoy on the Hollow Plateau. Halo is shot down and has to be pulled out.',
      turn: 'The convoy is already gone: Voss took it two days earlier and hid it on the Lotus Isles. Callaway stops trusting Brigade.',
      places: { hq: [48, 272], plateau: [168, 148], gunA: [168, 150], gunB: [194, 128], gunC: [146, 174], rigW: [128, 150], rigN: [176, 104], cmdPost: [272, 48], pilot: [226, 214], rampSW: [110, 210], rampNE: [226, 86], westRoad: [8, 272] },
      setsFlags: [{ flag: 'haloRescued', on: 'objective:pilot:done' }], sideOffers: ['sm_ferryman', 'sm_wetpowder'] },
    { id: 'chn2', campaign: 'chn', act: 2, title: 'Dragon\'s Reach', pov: 'dominion', date: '08 JUL',
      synopsis: 'Lan storms the Lotus Isles to take the cell back. Zhao\'s Red Dragon leads, and commandos blind the island radar.',
      turn: 'The vault holds the cell crated for sale in the Old Quarter, which means Voss has defected to the Lantern. Lan orders Su to stand down, and Su goes rogue as Red Lotus.',
      places: { hq: [56, 264], shoreRig: [228, 236], southCauseway: [228, 186], westCauseway: [120, 92], island: [228, 92], radar: [252, 64], cmdoDrop: [56, 44], westRig: [96, 150] },
      setsFlags: [{ flag: 'dragonLived', on: 'objective:hero:done' }], sideOffers: ['sm_magpie', 'sm_paymaster'] },
    { id: 'mec2', campaign: 'mec', act: 2, title: 'Black Market', pov: 'militia', date: '30 JUL',
      synopsis: 'The Lantern auctions the cell at the Old Quarter power plant. Auntie, Red Lotus and an off-the-record Callaway go after Voss\'s mercenaries and Gao\'s loyalists.',
      turn: 'Phantom takes the cell from the dark vault, and Su takes it from Phantom. Auntie lets her walk. Seen from China, this betrayal plays out again in chn3.',
      places: { hq: [44, 44], usHq: [276, 44], allyHq: [44, 276], loyalHq: [276, 276], plant: [160, 160], rigW: [122, 160], rigE: [198, 160], westGate: [108, 160], northRoad: [6, 40] },
      setsFlags: [{ flag: 'allyStood', on: 'objective:ally:done' }], sideOffers: [] },

    { id: 'chn3', campaign: 'chn', act: 3, title: 'Homecoming', pov: 'dominion', date: '06 AUG',
      synopsis: 'Su brings the cell home across the Kharsa Flats, chased by Auntie\'s raiders. Zhao escorts her to Gao\'s highland gate.',
      turn: 'Gao arrests Su and seizes the cell for the state, then sells it to the Lantern. The mec2 betrayal turns out to have been loyalty: Su meant to hand the cell to Bao so he could destroy it.',
      places: { start: [32, 320], way1: [104, 292], wadiA: [140, 270], serai: [192, 224], wadiB: [250, 170], way3: [284, 150], gate: [350, 70], auntieCamp: [200, 352], northRoad: [300, 12] },
      setsFlags: [], sideOffers: ['sm_dryfeet'],
      design: {
        name: 'Homecoming', kind: 'Convoy escort · betrayal', shape: 'Mobile escort without a base that turns into a fighting retreat at the betrayal.',
        faction: 'dominion', sub: 'shock', date: '06 AUG · 18:10', location: { x: 660, y: 200, label: 'Kharsa Flats' }, daynight: 'cycle', seed: 33, money: 1500, base: false,
        map: { id: 'm_kharsa', name: 'Kharsa Flats', size: 384, biome: 'desert', slots: [[32, 320], [200, 352], [350, 70]], points: [['rig', 104, 292], ['rig', 192, 224], ['rig', 284, 150]],
          features: [
            'Long paved caravan road (32,320) → (104,292) → (192,224) → (284,150) → (350,70); the only fast route for trucks.',
            'Two dry wadis cross the road at (140,270) and (250,170): low ground under 6-high ridges, natural ambush points.',
            'Ruined caravanserai around the middle waystation (192,224) with garrisonable walls.',
            'Coalition raider camp in soft southern dunes (200,352); off-road sand should cost nav time.',
            'Highland gate (350,70): walled checkpoint on a rise; the escape road leaves north at (300,12).',
          ] },
        start: { buildings: [], hero: true, units: [{ kind: 'truck', n: 2, at: 'start', tag: 'convoy' }, { kind: 'truck', n: 1, at: 'start', tag: 'cell' }, { kind: 'tank', n: 2, at: 'start' }, { kind: 'squad', n: 4, at: 'start' }, { kind: 'rpg', n: 2, at: 'start' }] },
        unlock: { units: ['titan', 'dragon', 'phantom'], upgrades: ['nationalism'] },
        others: [{ name: 'Auntie\'s Raiders', faction: 'militia', sub: 'insurgents', ai: 'medium', money: 1500, slot: 1 }, { name: 'Loyalist Army (Col. Gao)', faction: 'dominion', sub: 'shock', team: 0, money: 3000, slot: 2 }],
        objectives: [
          { tier: 'primary', text: 'Bring the cell truck to the highland gate', pred: 'escort', args: ['cell', 350, 70, 20], at: [350, 70] },
          { tier: 'secondary', text: 'Secure the three waystations', pred: 'reachAll', args: [[[104, 292], [192, 224], [284, 150]]] },
          { tier: 'primary', text: 'Break out: get the Red Dragon to the north road', pred: 'reach', args: [300, 12, 18, 'hero'], after: 0, at: [300, 12] },
          { tier: 'secondary', text: 'Keep the Red Dragon alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'Lose no convoy truck', pred: 'protect', args: ['convoy'] },
        ],
        beats: [
          { key: 'auntie', when: 'convoy passes way1', does: 'Nadira/Su radio exchange; raider wave {jeep:2, squad:3} from auntieCamp to wadiA.' },
          { key: 'raid', when: 'every 90 s from 60 s, 5 times', does: 'raider wave {squad:2+k, rpg:1+k/2, jeep:k>1?1:0} from auntieCamp to the convoy centre. Raider pickets wait in both wadis and the serai from the start.' },
          { key: 'way', when: 'each waystation captured', does: 'r.drop squad 3 (+ tank 1 on the third) at the waystation; +$300.' },
          { key: 'betrayal', when: 'objective 0 done', does: 'cutscene; Gao side switches to team 1 and wakes as AI hard; cell truck is handed over (owner -> Gao); spawn loyalist ring {tank:3, squad:6} around the gate.' },
          { key: 'suTaken', when: '6 s after betrayal', does: 'Su line; objective 2 revealed.' },
        ],
        brief: ['Major Su Lian has come home across the Kharsa Flats with the stolen cell and half the Coalition on her tail.', 'Escort her convoy to the highland gate, where Colonel Gao\'s loyalists will take delivery.', 'Waystations along the road send reinforcements once they are ours.'],
      } },
    { id: 'usa3', campaign: 'usa', act: 3, title: 'Clean Hands', pov: 'aegis', date: '14 AUG',
      synopsis: 'Callaway is ordered to arrest Voss at Port Merrow airfield, where his rogue brigade has locked itself in. Anvil and the Titan lead.',
      turn: 'Most of the Brigade surrenders once its officers fall. Voss flies out to a meeting at Wending Dam.',
      places: { hq: [60, 300], town: [170, 200], runway: [280, 80], tower: [250, 120], hangars: [300, 140], officerA: [140, 150], officerB: [210, 230], officerC: [300, 200], enemyHq: [300, 60] },
      setsFlags: [{ flag: 'brigadeSpared', on: 'objective:4:done' }], sideOffers: ['sm_flightline'],
      design: {
        name: 'Clean Hands', kind: 'Assault · turncoats', shape: 'Base assault where killing officers converts enemy groups; a restraint bonus punishes brute force.',
        faction: 'aegis', sub: 'armor', date: '14 AUG · 11:00', location: { x: 152, y: 312, label: 'Port Merrow' }, daynight: 'day', seed: 34, money: 3000, base: true,
        map: { id: 'm_merrow', name: 'Port Merrow Airfield', size: 352, biome: 'temperate', slots: [[60, 300], [300, 60]], points: [['plant', 250, 120], ['rig', 120, 260], ['rig', 300, 250]],
          features: [
            'Callaway\'s camp on low southern hills (60,300).',
            'Harbour town in the middle (130–220 × 160–240): street grid of garrisonable blocks.',
            'Airfield in the north-east: two paved runways (220,80)–(340,80) and (240,40)–(340,120), hangars at (300,140), control tower (plant point) at (250,120).',
            'Sea along the east edge (x > 336) with a seawall; a beach road joins the town to the airfield.',
            'Three flagged officer compounds: A (140,150), B (210,230), C (300,200).',
          ] },
        start: { buildings: HQ(['barracks', 'supplycenter', 'factory', 'techlab'], 'hq'), hero: true, units: [{ kind: 'tank', n: 3, at: 'hq' }, { kind: 'squad', n: 4, at: 'hq' }, { kind: 'rpg', n: 2, at: 'hq' }] },
        unlock: { upgrades: ['composite'], powers: ['carpet'] },
        others: [{ name: 'Rogue 2nd Brigade', faction: 'aegis', sub: 'armor', ai: 'hard', money: 3000, wake: 180 }],
        objectives: [
          { tier: 'primary', text: 'Neutralize the three Brigade officers', pred: 'destroy', args: ['officers'], at: [210, 230] },
          { tier: 'primary', text: 'Take the control tower', pred: 'capture', args: [250, 120], after: 0, at: [250, 120] },
          { tier: 'primary', text: 'Seize the airfield headquarters', pred: 'hqDown', args: [], after: 1, at: [300, 60] },
          { tier: 'secondary', text: 'Keep Anvil alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'Kill no more than 30 Brigade soldiers', pred: 'restraint', args: [30, 0] },
        ],
        beats: [
          { key: 'defect', when: 'each officer jeep (tag officers) destroyed', does: 'its group (tag groupA/B/C: tank 2, squad 4) changes owner to the player; usradio line once.' },
          { key: 'takeoff', when: 'objective 1 revealed + 90 s, or tower captured', does: 'Voss\'s transport (heli tag transport, invulnerable) flies from the runway off the north-east edge.' },
          { key: 'wake', when: '180 s or first officer down', does: 'Brigade AI wakes.' },
        ],
        brief: ['Port Merrow Airfield. General Voss has locked his brigade inside and is waiting for a plane.', 'Hunt the three command jeeps. Without officers, his soldiers will come over to us.', 'Take the tower, then the field. Bring the Brigade home alive if you can.'],
      } },
    { id: 'mec3', campaign: 'mec', act: 3, title: 'Salt Road', pov: 'militia', date: '22 AUG',
      synopsis: 'Broke and betrayed, Auntie runs a trade war on the Salt Road to buy the Lantern\'s guest list.',
      turn: 'The list shows the armies are being lured to Wending Dam while the real cargo leaves on a night train. Only the Coalition knows this.',
      places: { hq: [40, 176], saltLake: [176, 176], oasisN: [176, 70], oasisE: [290, 176], oasisS: [176, 290], oasisW: [100, 120], tollFort: [176, 24], lanternHq: [310, 40] },
      setsFlags: [{ flag: 'guestList', on: 'win' }], sideOffers: ['sm_tunnels'],
      design: {
        name: 'Salt Road', kind: 'Economy · trade war', shape: 'Economy race: build a trade network and protect caravans. Money is the objective, not kills.',
        faction: 'militia', sub: 'engineers', date: '22 AUG · 10:30', location: { x: 585, y: 300, label: 'The Salt Road' }, daynight: 'day', seed: 35, money: 2000, base: true,
        map: { id: 'm_saltroad', name: 'The Salt Road', size: 352, biome: 'desert', slots: [[40, 176], [310, 40]], points: [['rig', 176, 176], ['supply', 110, 240], ['supply', 250, 280]],
          features: [
            'White salt lake in the middle (radius ~60 around 176,176): flat, fast, no cover; a rig on a salt island at the centre.',
            'Caravan ring road joining four oasis towns, N (176,70), E (290,176), S (176,290) and W (100,120), each with palms, a well and a flat market plot.',
            'Lantern toll fort on a rocky spur (176,24) above the north oasis; contractor base north-east (310,40).',
            'Sandstorm every ~240 s: vision ×0.4 for 30 s.',
          ] },
        start: { buildings: HQ(['barracks', 'supplycenter'], 'hq'), hero: true, units: [{ kind: 'builder', n: 2, at: 'hq' }, { kind: 'squad', n: 3, at: 'hq' }, { kind: 'jeep', n: 2, at: 'hq' }] },
        unlock: { upgrades: ['convoys'], powers: ['reveal'] },
        others: [{ name: 'Lantern Contractors', faction: 'aegis', sub: 'strike', ai: 'medium', money: 2500, wake: 240 }],
        objectives: [
          { tier: 'primary', text: 'Open Black Markets in three oasis towns', pred: 'custom', args: ['marketsAtOases', 3] },
          { tier: 'primary', text: 'Raise $20,000 for the guest list', pred: 'earn', args: [20000], after: 0 },
          { tier: 'secondary', text: 'Destroy the Lantern toll fort', pred: 'destroy', args: ['toll'], at: [176, 24] },
          { tier: 'secondary', text: 'Escort 5 caravans between oases', pred: 'custom', args: ['caravans', 5] },
          { tier: 'bonus', text: 'Finish within 25:00', pred: 'within', args: [1500] },
        ],
        beats: [
          { key: 'caravan', when: 'every 90 s', does: 'spawn a player truck (tag caravan) at a random owned oasis, heading to the next; +$250 on arrival.' },
          { key: 'raid', when: 'every 120 s from 180 s, 10 times', does: 'contractor raid {jeep:2+k/2, squad:2+k/2, rpg:k>2?2:0, tank:k>5?1:0} on a market or the caravans.' },
          { key: 'storm', when: 'every 240 s', does: 'sandstorm: vision ×0.4 for 30 s.' },
        ],
        brief: ['Su Lian walked out of our vault with the cell. To find it we need the Lantern\'s guest list, and that costs money we do not have.', 'Open markets in the oasis towns, run caravans along the Salt Road and raise twenty thousand.', 'The Lantern collects tolls here. Feel free to stop paying them.'],
      } },
    { id: 'usa4', campaign: 'usa', act: 4, title: 'High Water', pov: 'aegis', date: '03 SEP',
      synopsis: 'The handover at Wending Dam. Halo flight and the air cavalry clear the west cliffs, then the Titan drops in, racing Lan\'s army to the control house.',
      turn: 'The control house is empty except for a paper lantern. Callaway and Lan meet at gunpoint and agree a ceasefire. The same scene is played from the other side in chn4.',
      places: { westHq: [36, 200], eastHq: [348, 200], control: [192, 150], damW: [130, 150], damE: [254, 150], reservoir: [192, 80], riverbed: [192, 280], aa1: [100, 80], aa2: [110, 240], aa3: [150, 300], lz: [80, 140], t1: [290, 90], t2: [300, 250], t3: [250, 310], gaoFort: [192, 190] },
      setsFlags: [{ flag: 'damWest', on: 'objective:2:done' }], sideOffers: ['sm_witness'],
      design: {
        name: 'High Water', kind: 'Air assault · three-way race', shape: 'Airmobile raid without a base that becomes a three-way race; the same battle as chn4, seen from the west bank.', mirror: 'chn4',
        faction: 'aegis', sub: 'air', date: '03 SEP · 05:00', location: { x: 530, y: 128, label: 'Wending Dam (west bank)' }, daynight: 'cycle', seed: 36, money: 2500, base: false, startSlot: 0,
        map: { id: 'm_wending', name: 'Wending Dam', size: 384, biome: 'temperate', slots: [[36, 200], [348, 200], [192, 190], [192, 60]], points: [['plant', 192, 150], ['rig', 130, 150], ['rig', 254, 150], ['supply', 80, 140]],
          features: [
            'River runs north to south along x≈192. North: a reservoir lake (z < 130) spanning both banks, with a peninsula Lantern camp at (192,60).',
            'The dam: a 6-high concrete wall along z≈150 from x=130 to x=254, paved crest road, control house (plant point) in the middle, abutment rigs at both ends.',
            'South of the dam a deep dry spillway riverbed (x 170–214, z 160–384) with two fords. FLOOD event every 150 s: water covers the riverbed for 25 s (damage, impassable).',
            'West bank: cliffs with three AA nests (100,80), (110,240), (150,300) and a flat landing zone (80,140).',
            'East bank: rolling hills, three gun towers (290,90), (300,250), (250,310). Gao\'s fortress sits on a terrace at the dam toe (192,190), above flood level.',
          ] },
        start: { buildings: [], hero: false, units: [{ kind: 'heli', n: 4, at: 'westHq' }, { kind: 'jeep', n: 2, at: 'westHq' }, { kind: 'squad', n: 4, at: 'westHq' }] },
        unlock: { units: ['heli'], buildings: ['helipad'] },
        others: [
          { name: 'PLA East Bank (Gen. Lan)', faction: 'dominion', sub: 'rocket', ai: 'medium', team: 2, money: 3000, slot: 1 },
          { name: 'Gao\'s Loyalists', faction: 'dominion', sub: 'shock', ai: 'hard', money: 3000, slot: 2 },
          { name: 'Lantern Contractors', faction: 'aegis', sub: 'strike', ai: 'medium', money: 2000, slot: 3 },
        ],
        objectives: [
          { tier: 'primary', text: 'Knock out the three west-bank AA nests', pred: 'destroy', args: ['aa'], at: [110, 240] },
          { tier: 'primary', text: 'Secure the landing zone', pred: 'reach', args: [80, 140, 16], after: 0, at: [80, 140] },
          { tier: 'primary', text: 'Take the dam control house before the Chinese do', pred: 'race', args: [192, 150, 0], after: 1, at: [192, 150] },
          { tier: 'secondary', text: 'Halo flight survives', pred: 'protect', args: ['halo'], when: ['haloRescued'] },
          { tier: 'secondary', text: 'Keep Anvil alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'Hold fire on General Lan\'s army', pred: 'restraint', args: [0, 0] },
        ],
        beats: [
          { key: 'halo', when: 'start, if haloRescued', does: 'spawn heli 2 (tag halo) with Okafor as speaker.' },
          { key: 'lz', when: 'objective 1 done', does: 'drop the Titan (hero), tank 3 and builder 1; base building allowed from here (dropzone, barracks, factory).' },
          { key: 'flood', when: 'every 150 s', does: 'riverbed flood for 25 s; units inside take 8%/s max HP.' },
          { key: 'rival', when: 'first sight of a Lan unit', does: 'Lan/Callaway radio exchange.' },
        ],
        brief: ['Wending Dam at dawn. Voss and Gao are handing the cell to the Lantern in the control house.', 'No base. Halo flight and the air cavalry go in first: kill the AA nests on the west cliffs, then we drop the Titan.', 'General Lan is attacking from the east bank for the same prize. Get there first, and try not to start a second war.'],
      } },
    { id: 'chn4', campaign: 'chn', act: 4, title: 'The Floodgates', pov: 'dominion', date: '03 SEP',
      synopsis: 'The same battle from the east bank: Lan\'s artillery pounds Gao\'s towers between floods while the Americans race from the west.',
      turn: 'Same empty control house, same ceasefire, seen from Lan\'s side. In the confusion Gao\'s men snatch Dr. Bao.',
      places: { westHq: [36, 200], eastHq: [348, 200], control: [192, 150], damW: [130, 150], damE: [254, 150], reservoir: [192, 80], riverbed: [192, 280], t1: [290, 90], t2: [300, 250], t3: [250, 310], gaoFort: [192, 190] },
      setsFlags: [{ flag: 'damEast', on: 'objective:2:done' }], sideOffers: ['sm_letters'],
      design: {
        name: 'The Floodgates', kind: 'Siege · flood hazard · three-way race', shape: 'Base-building artillery siege timed around a recurring flood; mirror of usa4 from the east bank.', mirror: 'usa4',
        faction: 'dominion', sub: 'rocket', date: '03 SEP · 05:00', location: { x: 552, y: 134, label: 'Wending Dam (east bank)' }, daynight: 'cycle', seed: 36, money: 4000, base: true, startSlot: 1,
        map: 'm_wending',
        start: { buildings: HQ(['barracks', 'supplycenter', 'factory', 'techlab'], 'eastHq'), hero: true, units: [{ kind: 'howitzer', n: 2, at: 'eastHq' }, { kind: 'tank', n: 2, at: 'eastHq' }, { kind: 'squad', n: 4, at: 'eastHq' }, { kind: 'truck', n: 1, at: 'eastHq', tag: 'bao' }] },
        unlock: { upgrades: ['rangefinders'] },
        others: [
          { name: 'US West Bank (Col. Callaway)', faction: 'aegis', sub: 'air', ai: 'medium', team: 2, money: 3000, slot: 0 },
          { name: 'Gao\'s Loyalists', faction: 'dominion', sub: 'shock', ai: 'hard', money: 3000, slot: 2 },
          { name: 'Lantern Contractors', faction: 'aegis', sub: 'strike', ai: 'medium', money: 2000, slot: 3 },
        ],
        objectives: [
          { tier: 'primary', text: 'Destroy the three east-bank gun towers', pred: 'destroy', args: ['towers'], at: [300, 250] },
          { tier: 'primary', text: 'Seize the dam\'s east abutment', pred: 'capture', args: [254, 150], after: 0, at: [254, 150] },
          { tier: 'primary', text: 'Take the control house before the Americans do', pred: 'race', args: [192, 150, 0], after: 1, at: [192, 150] },
          { tier: 'secondary', text: 'Build a Heavy Artillery Park and a Flak Battery', pred: 'builtAll', args: [['emplacement', 'flak']] },
          { tier: 'secondary', text: 'Keep the Red Dragon alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'Lose no units to the floods', pred: 'custom', args: ['floodLosses', 0] },
        ],
        beats: [
          { key: 'flood', when: 'every 150 s (offset so it lines up with usa4 in mission time)', does: 'riverbed flood for 25 s; units inside take 8%/s max HP. If fordsMarked: safe rocks are shown and the damage is halved.' },
          { key: 'rival', when: 'first sight of a US unit', does: 'Callaway/Lan radio exchange.' },
          { key: 'baoTaken', when: 'objective 2 resolved', does: 'a loyalist jeep squad grabs the bao truck and drives off the south edge (scripted, cannot be stopped).' },
        ],
        brief: ['Wending Dam. Gao is inside with the cell and the Lantern\'s broker.', 'Break his east-bank towers with artillery, take the abutment, and cross the crest road to the control house.', 'Gao opens the floodgates whenever he likes. Stay out of the riverbed when the sirens sound.'],
      } },
    { id: 'mec4', campaign: 'mec', act: 4, title: 'Night Train', pov: 'militia', date: '12 SEP',
      synopsis: 'Using the guest list, the Coalition ambushes the Lantern\'s armoured train on the Iron Line. Su is aboard as a prisoner, sold by Gao.',
      turn: 'Auntie frees the woman who robbed her. The vault car is airlifted away, with a Phantom tracker on it if the player was quick.',
      places: { hq: [60, 60], trainEnter: [0, 320], bridgeW: [110, 270], junction: [200, 230], siding: [210, 300], tunnel: [300, 130], bridgeE: [360, 110], trainExit: [400, 100], train: [200, 230], depot: [340, 340] },
      setsFlags: [{ flag: 'suFreed', on: 'objective:1:done' }, { flag: 'cellTracked', on: 'objective:2:done' }], sideOffers: ['sm_lamplighter'],
      design: {
        name: 'Night Train', kind: 'Interception · rescue', shape: 'Moving-target interception with two solutions (blow a bridge or throw a switch), then a timed boarding rescue.',
        faction: 'militia', sub: 'insurgents', date: '12 SEP · 00:20', location: { x: 540, y: 290, label: 'The Iron Line' }, daynight: 'night', seed: 37, money: 2500, base: true,
        map: { id: 'm_ironline', name: 'The Iron Line', size: 400, biome: 'desert', slots: [[60, 60], [340, 340]], points: [['rig', 200, 300], ['supply', 60, 120]],
          features: [
            'Railway on a raised paved embankment: (0,320) → (80,300) → (140,240) → (200,230) → (260,160) → (320,120) → (400,100).',
            'Two rail bridges over dry gorges at (110,270) and (360,110), each made of 3 tagged destructible blocks.',
            'Junction town (200,230) with a switch house: holding it 10 s throws the switch and diverts the train into a dead-end siding ending at (210,300).',
            'Mountain tunnel where the rail passes (300,130), with cliffs on either side.',
            'Coalition camp north-west (60,60); Lantern rail depot south-east (340,340).',
          ] },
        start: { buildings: HQ(['barracks'], 'hq'), hero: true, units: [{ kind: 'builder', n: 2, at: 'hq' }, { kind: 'rpg', n: 4, at: 'hq' }, { kind: 'squad', n: 4, at: 'hq' }, { kind: 'jeep', n: 3, at: 'hq' }] },
        unlock: { upgrades: ['overdrive'] },
        others: [{ name: 'Lantern Rail Guard', faction: 'aegis', sub: 'strike', ai: 'medium', money: 2000, wake: 300 }],
        objectives: [
          { tier: 'primary', text: 'Stop the train before it reaches the coast', pred: 'custom', args: ['trainStopped'], limit: 600, at: [200, 230] },
          { tier: 'primary', text: 'Free Major Su from the prison car', pred: 'custom', args: ['freeSu'], after: 0 },
          { tier: 'secondary', text: 'Plant a tracker on the vault car before it is lifted', pred: 'custom', args: ['tracker', 45], after: 0 },
          { tier: 'secondary', text: 'Keep the Phantom alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'Destroy all four escort cars', pred: 'destroy', args: ['escort'] },
        ],
        beats: [
          { key: 'train', when: '120 s', does: 'train enters at (0,320): engine (tank, invulnerable while moving), 4 escort cars (aa/tank, tag escort), prison car (truck, tag prison), vault car (truck, tag vault); follows the rail at speed 4 and reaches (400,100) at ~600 s.' },
          { key: 'stop', when: 'bridge ahead of the engine destroyed, or switch thrown before the engine passes the junction', does: 'train halts; escort cars deploy and fight.' },
          { key: 'lifter', when: 'train stopped + 30 s', does: 'a shielded heli (tag lifter) flies in from the east edge; when it reaches the vault car the car is lifted (removed) and the heli escapes east. Phantom next to the car for 4 s beforehand plants the tracker.' },
        ],
        brief: ['The guest list gave us the Lantern\'s train schedule: the Iron Line, past midnight, heading for the coast.', 'You cannot outgun a train. Blow a bridge or throw the junction switch, then take it apart.', 'Major Su Lian is aboard, sold by Gao with the cargo. We get her out.'],
      } },
    { id: 'chn5', campaign: 'chn', act: 5, title: 'Dragon\'s Heart', pov: 'dominion', date: '20 SEP',
      synopsis: 'China finale. Lan storms Gao\'s Red Arsenal: commandos free Dr. Bao, the lab holds while he burns the cell schematics, and the Red Dragon leads the climb to Gao\'s fortress.',
      turn: 'Gao is in chains and the knowledge needed to build another cell is gone. Lan answers Callaway\'s call.',
      places: { hq: [176, 320], gate: [176, 200], prison: [80, 120], lab: [176, 140], armory: [240, 170], gaoHq: [280, 60], cmdoStart: [20, 40] },
      setsFlags: [{ flag: 'baoSafe', on: 'objective:1:done' }, { flag: 'gaoDefeated', on: 'objective:2:done' }], sideOffers: ['sm_threeflags'],
      design: {
        name: 'Dragon\'s Heart', kind: 'Commando rescue · defence · assault (finale)', shape: 'Three-phase finale: a night commando rescue, a timed lab defence, then a hero-led assault up a switchback road.',
        faction: 'dominion', sub: 'horde', date: '20 SEP · 01:00', location: { x: 760, y: 110, label: 'The Red Arsenal' }, daynight: 'cycle', seed: 38, money: 3500, base: true,
        map: { id: 'm_arsenal', name: 'The Red Arsenal', size: 352, biome: 'temperate', slots: [[176, 320], [280, 60], [310, 220]], points: [['plant', 176, 140], ['rig', 240, 170], ['rig', 90, 260]],
          features: [
            'Mountain valley closed by cliffs. The only vehicle route is a switchback road from Lan\'s camp (176,320) up to the arsenal gate (176,200).',
            'Walled arsenal compound (110–250 × 90–200) with three gates: prison block west (80,120), Bao\'s lab in the centre (176,140, plant point), armory (240,170, rig).',
            'Gao\'s HQ fortress on a high terrace (280,60) reached by a single ramp.',
            'Narrow ledges on the west cliffs from (20,40) to the prison: infantry only, the commando route.',
            'Flak everywhere makes air useless. Night until 18:00 (dawn).',
          ] },
        start: { buildings: HQ(['barracks', 'factory', 'supplycenter', 'techlab'], 'hq'), hero: true, units: [{ kind: 'tank', n: 3, at: 'hq' }, { kind: 'howitzer', n: 2, at: 'hq' }, { kind: 'squad', n: 4, at: 'hq' }, { kind: 'sniper', n: 2, at: 'cmdoStart', tag: 'cmdo' }, { kind: 'rpg', n: 2, at: 'cmdoStart', tag: 'cmdo' }] },
        unlock: { upgrades: ['massprod'] },
        others: [{ name: 'Gao\'s Loyalists', faction: 'dominion', sub: 'shock', ai: 'hard', money: 2500 }, { name: 'Lantern Contractors', faction: 'militia', sub: 'smugglers', ai: 'medium', money: 1500, wake: 600 }],
        objectives: [
          { tier: 'primary', text: 'Commandos: free Dr. Bao from the prison block', pred: 'custom', args: ['freeBao'], at: [80, 120] },
          { tier: 'primary', text: 'Defend the lab for 5:00 while Bao burns the schematics', pred: 'custom', args: ['labHold', 300], after: 0, at: [176, 140] },
          { tier: 'primary', text: 'Destroy Colonel Gao\'s headquarters', pred: 'hqDown', args: [], after: 1, at: [280, 60] },
          { tier: 'secondary', text: 'Keep the Red Dragon alive', pred: 'protect', args: ['hero'] },
          { tier: 'secondary', text: 'Capture the armory', pred: 'capture', args: [240, 170] },
          { tier: 'bonus', text: 'Win before dawn (18:00)', pred: 'within', args: [1080] },
        ],
        beats: [
          { key: 'stealth', when: 'until objective 0 done', does: 'prison patrols + searchlight tower; alarm sends {squad:4} at the commandos and wakes Gao\'s full AI early.' },
          { key: 'assault', when: 'objective 1 revealed', does: 'Gao waves {tank:2, squad:4} at the lab every 60 s for 5 min.' },
        ],
        brief: ['The Red Arsenal. Colonel Gao holds Dr. Bao inside and is building cell cradles for the Lantern.', 'Commandos go in over the west ledges first. No guns from the valley until the Doctor is free.', 'Then hold his lab while he burns every schematic, and take Gao\'s fortress.'],
      } },
    { id: 'usa5', campaign: 'usa', act: 5, title: 'Last Light', pov: 'aegis', date: '24 SEP',
      synopsis: 'USA finale. Abandoned by the Lantern, Voss attacks Callaway\'s Ashford depot at night to steal Titan prototypes for a ticket out.',
      turn: 'Voss is captured at dawn and gives up Marrow Rock, the Lantern\'s fortress in the Grey Sea.',
      places: { hq: [90, 160], bridge: [160, 160], ford: [160, 60], ridge: [170, 280], gen1: [70, 130], gen2: [120, 190], gen3: [60, 200], vossCamp: [260, 160], arty: [280, 110] },
      setsFlags: [{ flag: 'vossCaptured', on: 'objective:3:done' }], sideOffers: ['sm_threeflags'],
      design: {
        name: 'Last Light', kind: 'Night survival · dawn counter-attack (finale)', shape: 'Night tower defence on a power grid that switches off turret lines, flipping to a dawn counter-attack and a capture-alive finish.',
        faction: 'aegis', sub: 'armor', date: '24 SEP · 20:00', location: { x: 215, y: 150, label: 'Ashford Heights' }, daynight: 'cycle', seed: 39, money: 2000, base: true,
        map: { id: 'm_heights', name: 'Ashford Heights', size: 320, biome: 'temperate', slots: [[90, 160], [260, 160]], points: [['rig', 200, 90], ['rig', 200, 240], ['supply', 60, 230]],
          features: [
            'The Ashford river again, north to south at x≈160, with the old stone bridge (160,160) from First Light and a north ford (160,60).',
            'Callaway\'s base on an 8-high hill (90,160) with three ramps. Three generators (tag gen) at (70,130), (120,190) and (60,200) each power one turret line: north, bridge, south.',
            'South ridge path (170,280) that bypasses the bridge: the sneaky route.',
            'Voss\'s camp in the east-bank farmland (260,160), with captured rocket artillery on a rise (280,110).',
            'Night for 10:00, then a forced switch to dawn.',
          ] },
        start: { buildings: [...HQ(['barracks', 'factory', 'supplycenter', 'techlab', 'radar'], 'hq'), { type: 'turret', at: [130, 70] }, { type: 'turret', at: [136, 100] }, { type: 'turret', at: [140, 160] }, { type: 'turret', at: [140, 250] }, { type: 'turret', at: [136, 222] }, { type: 'turret', at: [120, 130] }, { type: 'warehouse', at: 'gen1', tag: 'gen' }, { type: 'warehouse', at: 'gen2', tag: 'gen' }, { type: 'warehouse', at: 'gen3', tag: 'gen' }],
          hero: true, units: [{ kind: 'tank', n: 3, at: 'hq' }, { kind: 'squad', n: 6, at: 'hq' }, { kind: 'rpg', n: 3, at: 'hq' }, { kind: 'aa', n: 1, at: 'hq' }] },
        unlock: { upgrades: ['optics'] },
        others: [{ name: 'Voss\'s Rogue Brigade', faction: 'aegis', sub: 'strike', ai: 'easy', money: 1500, wake: 180 }],
        objectives: [
          { tier: 'primary', text: 'Hold the hill until dawn', pred: 'survive', args: [600] },
          { tier: 'primary', text: 'Keep at least one generator running', pred: 'custom', args: ['genAlive', 1] },
          { tier: 'primary', text: 'Break Voss\'s camp at dawn', pred: 'hqDown', args: [], after: 0, at: [260, 160] },
          { tier: 'primary', text: 'Capture General Voss', pred: 'custom', args: ['captureVoss'], after: 2 },
          { tier: 'secondary', text: 'Halo flight survives', pred: 'protect', args: ['halo'], when: ['haloRescued'] },
          { tier: 'secondary', text: 'Keep Anvil alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'Lose no generator', pred: 'protect', args: ['gen'] },
        ],
        beats: [
          { key: 'wave', when: 'every 75 s from 75 s until dawn (7 waves); routes rotate ford → bridge → ridge', does: 'Voss wave {tank:k>2?1+k/4:0, squad:2+k/2, rpg:1} from the far bank of that crossing at the generator behind it; with defectorSafe the next route is pinged 35 s ahead.' },
          { key: 'arty', when: '240 s, every 20 s until dawn', does: 'two captured guns on the rise (howitzer, tag arty) call 2 scripted shells (World.schedule) onto the hill; killing both stops it.' },
          { key: 'gen', when: 'a generator dies', does: 'its turret line stops firing until rebuilt.' },
          { key: 'dawn', when: '600 s', does: 'daylight; Halo flight (if haloRescued) arrives with 2 helis; Voss AI turtles.' },
          { key: 'voss', when: 'objective 2 done', does: 'Voss\'s jeep (tag voss) flees toward the east edge; disable it (≤30% HP) and touch it with infantry to capture. Destroying it fails the objective.' },
        ],
        brief: ['Ashford, where it began. Voss has nothing left but his brigade, and he wants our Titan prototypes as his ticket out.', 'Hold the hill through the night. The generators keep the turret lines alive, so guard them.', 'At dawn we cross the river, and I want him alive.'],
      } },
    { id: 'mec5', campaign: 'mec', act: 5, title: 'The Lighthouse', pov: 'militia', date: '02 OCT',
      synopsis: 'Coalition finale. Phantom and Su slip into the Lantern\'s Corvo Point fortress, open the sea gate and light the beacon, then Auntie\'s boats land to storm it.',
      turn: 'The Lantern escapes by yacht to Marrow Rock. Auntie swallows her pride and calls Callaway and Lan.',
      places: { village: [60, 280], boats: [20, 330], cliffPath: [120, 80], seaGate: [270, 120], harbour: [240, 200], lighthouse: [320, 80], keep: [300, 100], pier: [330, 220], bat1: [200, 40], bat2: [300, 180], bat3: [220, 300] },
      setsFlags: [{ flag: 'lanternRouted', on: 'win' }], sideOffers: ['sm_threeflags'],
      design: {
        name: 'The Lighthouse', kind: 'Infiltration · amphibious assault (finale)', shape: 'Two-act finale: a two-hero stealth infiltration that opens the door for an amphibious base-building assault.',
        faction: 'militia', sub: 'smugglers', date: '02 OCT · 03:00', location: { x: 850, y: 302, label: 'Corvo Point' }, daynight: 'night', seed: 40, money: 0, base: true,
        map: { id: 'm_corvo', name: 'Corvo Point', size: 352, biome: 'temperate', slots: [[60, 280], [300, 100], [240, 220]], points: [['rig', 150, 200], ['plant', 240, 200]],
          features: [
            'Rocky headland pointing east into the sea: water along the south (z > 320) and east (x > 330).',
            'Lighthouse fortress on the tip: walled keep (300,100) and lighthouse tower (320,80), where reaching it and holding 10 s lights the beacon.',
            'Walled harbour (240,200, plant point) with a sea gate (270,120) worked from a gate house; the Lantern\'s yacht pier is at (330,220).',
            'Dark cliff path from the fishing village (60,280) along the north cliffs, (120,80) to (240,60). Infantry only.',
            'Three coastal batteries at (200,40), (300,180) and (220,300) cover the landing beach below the village.',
          ] },
        start: { buildings: [], hero: true, units: [{ kind: 'sniper', n: 1, at: 'village', tag: 'su' }, { kind: 'sniper', n: 2, at: 'village', tag: 'team' }] },
        unlock: { buildings: ['dropzone'] },
        others: [{ name: 'Lantern Syndicate', faction: 'aegis', sub: 'strike', ai: 'hard', money: 3000, wake: 9999 }, { name: 'Lantern Marines', faction: 'militia', sub: 'smugglers', ai: 'medium', money: 1500, wake: 9999 }],
        objectives: [
          { tier: 'primary', text: 'Phantom and Su: reach the sea gate unseen', pred: 'reach', args: [270, 120, 12, 'team'], at: [270, 120] },
          { tier: 'primary', text: 'Open the sea gate', pred: 'sabotage', args: ['gatectl', 'team'], after: 0, at: [270, 120] },
          { tier: 'primary', text: 'Light the lighthouse beacon', pred: 'custom', args: ['beacon', 10], after: 1, at: [320, 80] },
          { tier: 'primary', text: 'Destroy the three coastal batteries', pred: 'destroy', args: ['battery'], after: 2 },
          { tier: 'primary', text: 'Storm the Lantern\'s fortress', pred: 'hqDown', args: [], after: 3, at: [300, 100] },
          { tier: 'secondary', text: 'Keep the Phantom alive', pred: 'protect', args: ['hero'] },
          { tier: 'bonus', text: 'No alarm before the beacon', pred: 'noAlarm', args: [] },
        ],
        beats: [
          { key: 'tracker', when: 'start, if cellTracked', does: 'keep revealed; Phantom line.' },
          { key: 'landing', when: 'objective 2 done', does: 'place HQ, barracks and supply center at the village; spawn squad 6, rpg 4, tank 2, jeep 3 and builder 2 from the boats; +$4000; wake both enemy AIs.' },
          { key: 'yacht', when: 'objective 4 revealed + 120 s, or keep below 50% HP', does: 'the Lantern\'s yacht (invulnerable) leaves the pier east.' },
        ],
        brief: ['Corvo Point. The Lantern keeps his treasures in the lighthouse fortress, and our boats are waiting in the dark for one light.', 'Phantom and Su go in alone along the cliff path. Open the sea gate, light the beacon, and the Coalition lands.', 'Until that light is burning, nobody fires a shot.'],
      } },
    { id: 'red1', campaign: 'joint', act: 6, title: 'Red Cell', pov: 'pick', date: '18 OCT',
      synopsis: 'Callaway, Lan and Nadira land together on Marrow Rock. The player picks a faction and the other two fight alongside as AI allies.',
      turn: 'The vault opens and the cell is recovered intact. Which ending you get depends on the choices made across all three campaigns.',
      places: { beachW: [40, 200], beachS: [200, 370], beachNE: [350, 60], keep: [200, 200], vault: [200, 230], bat1: [90, 90], bat2: [330, 300], bat3: [80, 330], camp: [290, 170] },
      setsFlags: [], sideOffers: [],
      design: {
        name: 'Red Cell', kind: 'Joint assault (grand finale)', shape: 'Grand alliance: pick a faction while two AI allies take the other beaches. Flags from all three campaigns shape the opposition, the support and the ending.',
        faction: 'pick', sub: '', date: '18 OCT · 17:30', location: { x: 390, y: 418, label: 'Marrow Rock' }, daynight: 'cycle', seed: 41, money: 3000, base: true, startSlot: { aegis: 0, dominion: 1, militia: 2 },
        map: { id: 'm_marrow', name: 'Marrow Rock', size: 400, biome: 'temperate', slots: [[40, 200], [200, 370], [350, 60], [200, 200], [290, 170]], points: [['plant', 200, 230], ['rig', 90, 90], ['rig', 330, 300], ['rig', 80, 330]],
          features: [
            'Fortress island in the Grey Sea (land radius ~170 around 200,200) with three beaches below the cliffs, one ramp each: west (40,200), south (200,370), north-east (350,60).',
            'Central crag (200,200), 14 high, topped by the Lantern\'s keep. The sea-cave vault (200,230) is reached by a single narrow path that only heroes fit through.',
            'Three headland batteries (90,90), (330,300), (80,330), each next to a rig.',
            'Lantern contractor camp at (290,170).',
            'Storm every 200 s: vision ×0.5 for 25 s. Dusk into night.',
          ] },
        start: { buildings: HQ(['barracks', 'supplycenter'], 'beach'), hero: true, units: [{ kind: 'squad', n: 4, at: 'beach' }, { kind: 'rpg', n: 2, at: 'beach' }, { kind: 'tank', n: 2, at: 'beach' }] },
        unlock: { upgrades: ['fieldrepair'] },
        others: [
          { name: 'US Task Force (Callaway)', faction: 'aegis', sub: 'armor', ai: 'medium', team: 0, money: 3000, slot: 0, when: ['!pick:aegis'] },
          { name: 'PLA Expedition (Lan)', faction: 'dominion', sub: 'rocket', ai: 'medium', team: 0, money: 3000, slot: 1, when: ['!pick:dominion'] },
          { name: 'Coalition Flotilla (Auntie)', faction: 'militia', sub: 'smugglers', ai: 'medium', team: 0, money: 3000, slot: 2, when: ['!pick:militia'] },
          { name: 'Lantern Syndicate', faction: 'aegis', sub: 'strike', ai: 'hard', money: 6000, slot: 3 },
          { name: 'Lantern Contractors', faction: 'militia', sub: 'smugglers', ai: 'hard', money: 4000, slot: 4 },
        ],
        objectives: [
          { tier: 'primary', text: 'Secure your beachhead', pred: 'custom', args: ['beachhead'] },
          { tier: 'primary', text: 'Silence the three headland batteries', pred: 'destroy', args: ['battery'] },
          { tier: 'primary', text: 'Hero strike team: reach the sea-cave vault', pred: 'reach', args: [200, 230, 10, 'hero'], after: 1, at: [200, 230] },
          { tier: 'primary', text: 'Hold the vault for 2:00 while it is opened', pred: 'hold', args: [200, 230, 120], after: 2, at: [200, 230] },
          { tier: 'primary', text: 'Destroy the Lantern\'s keep', pred: 'hqDown', args: [], after: 3, at: [200, 200] },
          { tier: 'secondary', text: 'All three armies still stand', pred: 'allyStands', args: [] },
          { tier: 'bonus', text: 'Win within 30:00', pred: 'within', args: [1800] },
        ],
        beats: [
          { key: 'storm', when: 'every 200 s', does: 'vision ×0.5 for 25 s.' },
          { key: 'allies', when: 'start', does: 'allied heroes spawn with their AIs. With brigadeSpared, add 1 Brigade volunteer company (tank 2, squad 4) to the US side; with haloRescued, add Halo flight (heli 2) to the US side; with jointNet, allies answer pings at once.' },
          { key: 'vault', when: 'objective 2 done', does: 'paused cutscene with the three heroes at the vault door.' },
        ],
        brief: ['Marrow Rock, the Lantern\'s last fortress. Three beaches and three armies, one beach each.', 'Silence the headland guns, send the heroes into the sea-cave vault, then bring down the keep.', 'Choose your flag, Commander. The other two will be right beside you. Probably.'],
      } },
  ],
  // red1 ending: first entry whose conditions all hold.
  endings: [
    { id: 'sunrise', title: 'Sunrise', when: ['cellTracked'], text: 'The cell is recovered intact and wired into the Old Quarter grid under joint guard. Ten thousand homes have light. The Lantern is jailed, and he is bitter about the price.' },
    { id: 'three_keys', title: 'Three Keys', when: ['allyStood'], text: 'The cell is sealed in the vault with three keys, one each for Callaway, Lan and Nadira. Three armies keep a secret together.' },
    { id: 'ashes', title: 'Ashes', when: [], text: 'Nadira buries the cell under concrete. The Lantern is taken, his buyers are not, and every army goes home claiming it won.' },
  ],
};

// ---------- difficulty ----------
export interface DifficultyMods {
  id: 'easy' | 'normal' | 'hard'; name: string; desc: string;
  enemyHp: number; enemyDmg: number; enemyIncome: number;  // multipliers on hostile players' eff (hp/dmg) and income
  playerStartMoney: number;                              // multiplier on MissionDef.money (and side-mission money)
  waveSize: number;                                      // multiplier on each r.wave() count, ceil'd, nonzero stays ≥1
  alertTolerance: number;                                // divides the stealth alert fill rate (>1 = more forgiving)
  timerSlack: number;                                    // multiplier on timed()/within() deadlines only (not survive/hold)
  ai: Record<Difficulty, Difficulty>;                    // authored Side.ai -> effective AI level
  scoreMult: number;
}
export const DIFFICULTY: DifficultyMods[] = [
  { id: 'easy', name: 'Recruit', desc: 'Weaker, poorer enemies, more money and longer clocks. For learning the ropes or just enjoying the story.',
    enemyHp: 0.8, enemyDmg: 0.8, enemyIncome: 0.75, playerStartMoney: 1.3, waveSize: 0.7, alertTolerance: 1.5, timerSlack: 1.3, ai: { easy: 'easy', medium: 'easy', hard: 'medium' }, scoreMult: 0.75 },
  { id: 'normal', name: 'Regular', desc: 'The campaign as designed. Mistakes hurt, but you can recover from them.',
    enemyHp: 1, enemyDmg: 1, enemyIncome: 1, playerStartMoney: 1, waveSize: 1, alertTolerance: 1, timerSlack: 1, ai: { easy: 'easy', medium: 'medium', hard: 'hard' }, scoreMult: 1 },
  { id: 'hard', name: 'Veteran', desc: 'Tougher, richer enemies, bigger waves, tight clocks and twitchy sentries. Every loss counts.',
    enemyHp: 1.2, enemyDmg: 1.15, enemyIncome: 1.25, playerStartMoney: 0.85, waveSize: 1.35, alertTolerance: 0.75, timerSlack: 0.85, ai: { easy: 'medium', medium: 'hard', hard: 'hard' }, scoreMult: 1.5 },
];

// ---------- side missions ----------
export type Pt = [number, number];
// Declarative objective: pred names mirror mission.ts predicates; 'reachAll' = every point visited, 'defuse' = charges() in reverse,
// 'intercept' = destroy tag before any of it reaches [x,z], 'escortN' = at least n of tag reach [x,z], 'earn' = cumulative income ≥ n,
// 'race' = capture point [x,z] before others[s] does, 'restraint' = kill at most n units of others[s], 'custom' = [scriptKey, ...] evaluated by the mission script.
export interface ObjectiveSpec {
  tier: 'primary' | 'secondary' | 'bonus'; text: string; at?: Pt; after?: number; hidden?: boolean;
  pred: 'reach' | 'reachAll' | 'destroy' | 'capture' | 'hold' | 'escort' | 'escortN' | 'sabotage' | 'defuse' | 'intercept' | 'protect' | 'within' | 'losses' | 'noAlarm'
    | 'survive' | 'built' | 'builtAll' | 'hqDown' | 'allyStands' | 'earn' | 'race' | 'restraint' | 'custom';
  args: (number | string | Pt[] | string[])[]; limit?: number; // limit wraps the predicate in timed(limit)
  when?: Cond[];                                                // objective only exists if the conditions hold
}
export type At = Pt | string; // string = a STORY place of the target map
export interface ForceSpec { kind: UnitKind; n: number; at: At; tag?: string }
export interface BuildingSpec { type: BuildingType; at: At; tag?: string }
export interface Effects {
  flags?: Flag[];
  startMoney?: number;
  bonusUnits?: ForceSpec[];                                     // spawned for the player at setup
  enemyStartPenalty?: { tag?: string; kind?: UnitKind; n?: number; hp?: number }[]; // remove n units / scale hp of tagged things
  enemyExtra?: ForceSpec[];                                     // extra enemy units at setup (owner = foes[0])
  enemyMoney?: { side: number; delta: number }[];               // side = index into MissionDef.others
  enemyWakeDelay?: { side: number; secs: number }[];            // added to Side.wake (negative = earlier)
  wavesDelayedBy?: number;                                      // added to every r.every() start
  enemyAlertStart?: boolean;                                    // stealth alarm tripped at t=0 / wake all sides
  revealArea?: (string | { at: Pt; r: number })[];             // explored at start (place name or circle)
  extraUnlock?: { units?: UnitKind[]; buildings?: BuildingType[]; upgrades?: string[]; powers?: string[] };
  heroStartRank?: number;
  supplyDrop?: { at: number; money?: number; units?: { kind: UnitKind; n: number }[]; where: string | Pt };
  allyHelp?: { kind: UnitKind; n: number; at: number; from: string | Pt; to: string | Pt }[]; // player-owned reinforcements at time `at`
  alertTolerance?: number;                                      // multiplies DIFFICULTY.alertTolerance
  timerSlack?: number;                                          // seconds added to the next mission's timed objectives
  bonusBuildings?: BuildingSpec[];                              // pre-built for the player at setup
  objectiveSkipped?: (number | string)[];                       // goal ids (or indices) pre-completed
  pointOwned?: Pt[];                                            // capture points owned at start
  extraObjective?: ObjectiveSpec;
}
export interface SideMission {
  id: SideId; name: string; kind: string;
  after: MissionId | MissionId[]; next: MissionId; // offered once every `after` is won, until `next` is played
  faction: FactionId | 'pick'; sub: string; map: string; seed: number; daynight: 'day' | 'night' | 'cycle'; money: number; base: false;
  bounds: [number, number, number, number];   // playable rect x0,z0,x1,z1; camera + orders clamp here
  start: ForceSpec[]; hero?: boolean;          // hero: the hero unit listed in start also gets tag 'hero'
  enemy: { faction: FactionId; sub: string; ai?: Difficulty; units: ForceSpec[]; buildings: BuildingSpec[]; patrols?: Record<string, Pt[]>; waves?: { at: number; units: { kind: UnitKind; n: number }[]; from: Pt; to: At }[]; orders?: { at: number; tag: string; to: At }[] };
  stealth?: { watchers: string[]; range: number; cone: number; towers?: string[]; towerRange?: number };
  objectives: ObjectiveSpec[];
  features?: Pick<Features, 'support' | 'mutate'>; grow?: PlaySpec['grow']; // bounds is the start rect; grow widens it
  brief: string[];
  onSuccess: Effects; onFail: Effects; onSkip: Effects;
  consequence: { success?: string; fail?: string; skip?: string }; // SIDE_LINES ids played at next-mission start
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

export const ALL_LINES: Line[] = [...LINES, ...SIDE_LINES, ...GAME_LINES];
