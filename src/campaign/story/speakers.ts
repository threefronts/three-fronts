import type { FactionId } from './ids';

export interface Speaker {
  name: string; faction: FactionId | 'neutral'; role: string;
  pitch: number; rate: number; 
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
