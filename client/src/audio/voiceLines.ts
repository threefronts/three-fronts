import type { UnitKind } from '../sim/config';

export type FactionId = 'aegis' | 'dominion' | 'militia';
export type Mood = 'calm' | 'urgent' | 'grim' | 'triumphant';
export type VoiceClass = 'infantry' | 'vehicle' | 'air' | 'hero' | 'builder' | 'truck' | 'announcer';
export type UnitEvent = 'select' | 'move' | 'attack' | 'underFire';
export type BuilderEvent = UnitEvent | 'build' | 'repair';
export type AnnouncerEvent =
  | 'unitReady' | 'constructionComplete' | 'upgradeComplete' | 'heroReady' | 'heroLost' | 'enemyHeroReady' | 'baseUnderAttack' | 'lowFunds'
  | 'powerReady' | 'powerIncoming' | 'marketBuilt' | 'newTech' | 'unitLost' | 'pointCaptured' | 'pointLost' | 'promoted';
export type GameEventKey = BuilderEvent | AnnouncerEvent;

export interface Speaker {
  name: string;
  faction: FactionId;
  role: string;
  pitch: number;
  rate: number;
  accent: string;
  ttsPrompt: string;
}

export const SPEAKERS = {
  anvil: { name: 'Sgt. Wes "Anvil" Brandt', faction: 'aegis', role: 'Titan Prototype pilot (hero)', pitch: 0.7, rate: 0.88, accent: 'rural American drawl', ttsPrompt: 'A big gravel-voiced American man, slow and laconic, every word landing like a dropped wrench.' },
  zhao: { name: 'Capt. Zhao Ren', faction: 'dominion', role: 'Red Dragon heavy-tank commander (hero)', pitch: 0.85, rate: 1.05, accent: 'light Mandarin-accented English', ttsPrompt: 'A booming, theatrical Chinese tank commander, proud and larger than life, light Mandarin accent.' },
  phantom: { name: 'Kamran "Phantom" Vell', faction: 'militia', role: 'Phantom Commander (hero)', pitch: 0.85, rate: 0.85, accent: 'soft Middle Eastern accent', ttsPrompt: 'A soft-spoken Middle Eastern man, near-whisper, calm and poetic, never in a hurry.' },

  'aegis.announcer': { name: 'US announcer', faction: 'aegis', role: 'Command-net announcer', pitch: 1.05, rate: 1.0, accent: 'neutral American', ttsPrompt: 'A calm, clean American female command-computer voice, neutral and precise.' },
  'aegis.infantry': { name: 'Ranger', faction: 'aegis', role: 'Infantry voice', pitch: 1.0, rate: 1.1, accent: 'neutral American', ttsPrompt: 'A young American infantry soldier, clipped and professional, a little adrenaline.' },
  'aegis.vehicle': { name: 'Tank commander', faction: 'aegis', role: 'Vehicle voice', pitch: 0.85, rate: 1.0, accent: 'neutral American', ttsPrompt: 'An American tank commander over an intercom, steady baritone, engine rumble behind.' },
  'aegis.air': { name: 'Gunship pilot', faction: 'aegis', role: 'Air voice', pitch: 1.05, rate: 1.1, accent: 'neutral American', ttsPrompt: 'An American helicopter pilot over a helmet mic, cool and fast, rotor noise behind.' },
  'aegis.builder': { name: 'Engineer', faction: 'aegis', role: 'Builder voice', pitch: 1.0, rate: 1.05, accent: 'neutral American', ttsPrompt: 'A grounded American combat engineer, practical and steady.' },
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

export interface Line {
  id: string;
  speaker: SpeakerId;
  voiceClass: VoiceClass;
  event: GameEventKey;
  text: string;
  priority: 1 | 2 | 3;
  mood: Mood;
}

export const UNIT_CLASS: Record<UnitKind, VoiceClass> = {
  squad: 'infantry', rpg: 'infantry', sniper: 'infantry', tank: 'vehicle', jeep: 'vehicle', aa: 'vehicle', howitzer: 'vehicle', ironside: 'vehicle', hunter: 'vehicle', vbied: 'vehicle', convoy: 'vehicle',
  heli: 'air', builder: 'builder', truck: 'truck', titan: 'hero', dragon: 'hero', phantom: 'hero', apc: 'vehicle', medic: 'infantry', worker: 'builder', chinook: 'air', bomber: 'air',
};
export const HERO_SPEAKER: Record<FactionId, SpeakerId> = { aegis: 'anvil', dominion: 'zhao', militia: 'phantom' };

type Pool<E extends string> = Record<E, string[]>;
type FactionPools = {
  infantry: Pool<UnitEvent>;
  vehicle: Pool<UnitEvent>;
  air: Pool<UnitEvent>;
  hero: Pool<UnitEvent>;
  builder: Pool<BuilderEvent>;
  truck: Pool<UnitEvent>;
  announcer: Pool<AnnouncerEvent>;
};

const GAME_POOLS: Record<FactionId, FactionPools> = {
  aegis: {
    infantry: {
      select: ['Rangers, go.', 'Squad standing by.', 'Ready, sir.', 'Give us a target.', 'Locked and loaded.', 'Infantry on net.'],
      move: ['Moving out!', 'Copy, on the move.', 'Oscar Mike!', 'Relocating to grid.', 'Double time, move!', 'Bounding forward.'],
      attack: ['Engaging hostile!', 'Weapons free!', 'Light \'em up!', 'Target acquired, firing!', 'Suppressing fire!', 'Opening up!'],
      underFire: ['Taking fire! Taking fire!', 'Contact! Contact! Heavy fire!', 'We\'re pinned down! Return fire!', 'Under heavy fire! Need support now!', 'Man down! Taking fire from the front!', 'Contact! Returning fire!'],
    },
    vehicle: {
      select: ['Armor standing by.', 'Tank crew ready.', 'Engines hot.', 'Commander on net.', 'Loaded and ready.'],
      move: ['Rolling out.', 'Moving to position.', 'Tracks rolling.', 'Copy, advancing.', 'Full throttle!'],
      attack: ['Main gun, fire!', 'Target locked, firing!', 'Sending round downrange!', 'Armor engaging!', 'On the way!'],
      underFire: ['We\'re hit! Taking heavy fire!', 'Armor\'s taking hits!', 'Hull damage! Returning fire!', 'Hostiles on us! Need backup!', 'Anti-tank fire! Brace!'],
    },
    air: {
      select: ['Rotors turning.', 'Gunship on station.', 'Eyes in the sky.', 'Air cav, go ahead.', 'Cleared hot, command.'],
      move: ['Vectoring.', 'Low and fast.', 'Copy, repositioning.', 'Inbound on new heading.', 'En route to waypoint.'],
      attack: ['Guns, guns, guns!', 'Rockets away!', 'Target painted, engaging!', 'Making my attack run!', 'Ordnance away!'],
      underFire: ['Taking ground fire! Breaking off!', 'Flak! Taking hits!', 'Warning lights! We\'re hit!', 'Bird\'s taking fire! Evading!', 'Mayday, taking heavy AA!'],
    },
    hero: {
      select: ['Anvil.', 'Titan\'s up. Talk.', 'Reactor\'s hot.', 'Go ahead, command.', 'Standing by.'],
      move: ['Walking. Clear the road.', 'Moving out.', 'Coming through.', 'Advancing to target.', 'On the march.'],
      attack: ['Anvil engaging!', 'Hammer down!', 'Target marked, firing!', 'Main cannon hot!', 'Clearing the lane!'],
      underFire: ['Taking heavy fire! Armor holding.', 'Direct hit! Still standing.', 'Taking hits! Returning fire!', 'They\'re throwing everything at me!', 'Scratching the paint. Firing back!'],
    },
    builder: {
      select: ['Combat engineer, go.', 'Dozer standing by.', 'Builder ready.', 'Give me a grid, command.', 'Heavy equipment ready.'],
      move: ['Rolling to site.', 'Moving heavy equipment.', 'Copy, on the way.', 'Relocating.', 'Dozer moving out.'],
      attack: ['Laying foundation.', 'Clearing the pad.', 'Moving in to work.', 'On site, ready to build.'],
      build: ['Copy, laying foundation!', 'Pouring concrete, hold tight.', 'Construction underway!', 'Raising the structure now.', 'Dozer on site, starting build!', 'Breaking ground!'],
      repair: ['Moving in to repair!', 'Patching her up, hold steady.', 'Welding crew on it!', 'Bringing structure back online.', 'Field repairs underway!', 'Fixing the damage now.'],
      underFire: ['Engineers under fire! Taking hits!', 'We\'re unarmed out here! Need cover!', 'Dozer taking fire! Get us support!', 'Builder under attack! Pull us out!', 'Taking hits at the build site!'],
    },
    truck: {
      select: ['Supply truck, go.', 'Hauling and ready.', 'Logistics on net.', 'Truck\'s fuelled.'],
      move: ['Rolling.', 'On the supply route.', 'Moving cargo.', 'Copy, on the road.'],
      attack: ['Loading up.', 'Supply run, copy.', 'Hauling to HQ.', 'Pick-up confirmed.'],
      underFire: ['Convoy under fire! Taking hits!', 'They\'re hitting the supply truck!', 'Cargo under attack! Need escort!', 'Ambush on the supply road!'],
    },
    announcer: {
      unitReady: ['Unit ready.', 'Unit deployed.', 'Reinforcements ready.', 'Training complete.'],
      constructionComplete: ['Construction complete.', 'Structure online.', 'Building ready.', 'Facility operational.'],
      upgradeComplete: ['Upgrade complete.', 'Research complete.', 'Upgrade online.', 'New capability installed.'],
      heroReady: ['Titan Prototype online.', 'Anvil is ready.', 'Titan deployed.', 'Prototype armor active.'],
      heroLost: ['Titan Prototype lost.', 'Anvil is down.', 'Titan destroyed.', 'We have lost the Titan.'],
      enemyHeroReady: ['Warning: enemy hero detected.', 'Hostile prototype on the field.', 'Enemy champion deployed.', 'Caution: enemy hero active.'],
      baseUnderAttack: ['Our base is under attack.', 'Base under fire.', 'Warning: hostiles in the base.', 'Structures taking damage.'],
      lowFunds: ['Insufficient funds.', 'Low funds.', 'Budget exhausted.', 'We need more funds.'],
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
      select: ['For the People.', 'Riflemen ready.', 'Awaiting orders.', 'Squad assembled.', 'Reporting for duty.'],
      move: ['Advancing.', 'By your command.', 'Moving in formation.', 'Forward!', 'Double march!'],
      attack: ['Open fire!', 'Strike them down!', 'Concentrate fire!', 'Engaging the enemy!', 'Fire at will!'],
      underFire: ['Under fire! Hold the line!', 'Heavy fire! Take cover!', 'Casualties! Close ranks!', 'Enemy fire! Need reinforcements!', 'Pinned down! Returning fire!'],
    },
    vehicle: {
      select: ['Tank crew reporting.', 'Heavy armor ready.', 'Steel and patience.', 'Crew standing by.', 'Turret online.'],
      move: ['Tracks rolling.', 'Advancing heavily.', 'Proceeding.', 'Moving out.', 'Rolling forward.'],
      attack: ['Main gun firing!', 'Crush them!', 'Target in sight, fire!', 'Opening fire!', 'Shell away!'],
      underFire: ['Armor struck! Taking fire!', 'Direct hit, still rolling!', 'Hull breach! Under heavy fire!', 'Enemy anti-tank fire on us!', 'Taking hits! Hold formation!'],
    },
    air: {
      select: ['Gunship ready.', 'The sky is ours.', 'Rotors spun up.', 'Pilot reporting.', 'Weapons armed.'],
      move: ['Inbound.', 'Changing heading.', 'En route.', 'Course set.', 'Climbing to altitude.'],
      attack: ['Rockets released!', 'Strafing run!', 'Diving on target!', 'Firing from above!', 'Target engaged!'],
      underFire: ['Anti-air fire! Taking hits!', 'Rotor damaged! Evading!', 'We are hit! Climbing!', 'Heavy flak! Breaking off!'],
    },
    hero: {
      select: ['The Red Dragon roars!', 'Zhao Ren, reporting!', 'The Dragon is awake.', 'Give me a target!'],
      move: ['The Dragon advances!', 'Make way!', 'Rolling like a storm.', 'Onward!'],
      attack: ['Feel the Dragon\'s breath!', 'Burn them!', 'Into the fire!', 'No one stands before me!'],
      underFire: ['Ha! Is that all?!', 'Taking heavy fire! Hold steady!', 'Armor scorched, spirit unbroken!', 'They dare fire on the Dragon?!'],
    },
    builder: {
      select: ['Engineer Corps.', 'Blueprints ready.', 'Dozer standing by.', 'Builder present.', 'Awaiting construction orders.'],
      move: ['Moving to site.', 'Relocating.', 'Double time!', 'Proceeding.', 'En route to coordinates.'],
      attack: ['Construction begins!', 'Raise it high!', 'Foundation laid.', 'Building for the People.'],
      build: ['Construction underway!', 'Laying steel and concrete!', 'Raising the structure!', 'Building for the People!', 'Foundation going down now!', 'Engineer Corps on site, building!'],
      repair: ['Commencing repairs!', 'Restoring structural integrity!', 'Reinforcing damaged armor!', 'Repair crew moving in!', 'Patching the damage now!', 'It will stand stronger than before!'],
      underFire: ['Engineers under attack!', 'Construction crew under fire!', 'Protect the builders! Need cover!', 'We are taking heavy fire!', 'Dozer taking hits! Send troops!'],
    },
    truck: {
      select: ['Supply column.', 'Truck ready.', 'Cargo awaits.', 'Logistics Bureau.'],
      move: ['Driving.', 'On the supply road.', 'Moving goods.', 'Route confirmed.'],
      attack: ['Loading supplies.', 'Hauling to base.', 'Quota in progress.', 'Delivery underway.'],
      underFire: ['Supply truck attacked!', 'Convoy under heavy fire!', 'Escort needed immediately!', 'Truck taking hits!'],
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
      select: ['Yalla, what now?', 'Fighters ready.', 'Ready, boss.', 'We\'re listening.', 'Rifles up.'],
      move: ['Moving!', 'Quick feet.', 'Through the alleys.', 'Moving, moving!', 'Stay low, go!'],
      attack: ['Hit them!', 'Open fire! Now!', 'Ambush!', 'Light them up!', 'Fire everything!'],
      underFire: ['They found us! Taking fire!', 'Heavy fire, boss! Get down!', 'We\'re pinned! Taking hits!', 'We\'re bleeding out here! Need help!', 'Ambush! Returning fire!'],
    },
    vehicle: {
      select: ['Engine\'s running.', 'Technical ready.', 'Wheels and guns.', 'Driver here, boss.', 'Gunner\'s up.'],
      move: ['Hold on!', 'Driving.', 'Taking a shortcut!', 'Off-road, moving!', 'Punching it!'],
      attack: ['Open up!', 'Fire everything!', 'Bring it down!', 'Light them up!', 'Spray them!'],
      underFire: ['We\'re hit! Taking heavy fire!', 'Bodywork\'s shredded!', 'Engine smoking! Need cover!', 'Too hot! Taking hits!', 'They\'re tearing us up!'],
    },
    air: {
      select: ['Raider up.', 'Rotors spinning, ready.', 'Chopper here.', 'Ready to fly.'],
      move: ['Flying low.', 'Over the dunes.', 'On my way.', 'Hugging the ground.'],
      attack: ['Rockets away!', 'Diving in!', 'Surprise from above!', 'Strafing run!'],
      underFire: ['Flak! Flak! Taking hits!', 'Hit, still flying!', 'Smoke in the cabin!', 'Pull up! Under heavy fire!'],
    },
    hero: {
      select: ['Phantom.', 'I\'m already here.', 'Speak softly.', 'Waiting.'],
      move: ['Like smoke.', 'Unseen.', 'Moving.', 'Through the dark.'],
      attack: ['Quietly.', 'One breath, one shot.', 'They won\'t hear it.', 'Target down.'],
      underFire: ['I\'ve been spotted! Taking fire!', 'Close. Too close.', 'Fading back under fire.', 'They\'re closing in!'],
    },
    builder: {
      select: ['Builder here.', 'Tools ready.', 'What shall we raise?', 'Hands ready.', 'Ready to work, boss.'],
      move: ['On my way.', 'Moving out.', 'Going there.', 'Heading to site.'],
      attack: ['Building!', 'Cheap and strong.', 'Raising it now!', 'Digging in.'],
      build: ['Building it now, boss!', 'Bricks and sweat, starting build!', 'Cheap and strong, going up!', 'Digging the foundation!', 'Raising it fast!', 'Putting it together now!'],
      repair: ['Patching it up, boss!', 'Fixing the holes now!', 'Give me a wrench, on it!', 'Welding it back together!', 'Good as new in a minute!', 'Repairing the damage!'],
      underFire: ['They\'re shooting the builder!', 'I\'m unarmed! Cover me!', 'Taking fire at the site!', 'Builder under attack!', 'Help! They\'re hitting us!'],
    },
    truck: {
      select: ['Truck here.', 'Cargo ready.', 'Delivery service.', 'Wheels ready.'],
      move: ['Driving.', 'Back roads.', 'On the way.', 'Moving the goods.'],
      attack: ['Loading cash.', 'Money run!', 'Hauling it home.', 'Cargo secured.'],
      underFire: ['Truck hit! Taking fire!', 'They\'re ambushing the truck!', 'Help! Under heavy fire!', 'Taking fire on the road!'],
    },
    announcer: {
      unitReady: ['Fighters ready.', 'Unit ready, boss.', 'New blood arrived.', 'Ready to go.'],
      constructionComplete: ['Done building.', 'It\'s up!', 'Construction finished.', 'Structure ready.'],
      upgradeComplete: ['Upgrade done.', 'New gear ready.', 'New trick learned.', 'Upgrade ready.'],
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
const GAME_PRIO: Partial<Record<GameEventKey, 1 | 2 | 3>> = {
  select: 1, move: 1, attack: 1, build: 1, repair: 1,
  underFire: 2, baseUnderAttack: 3, heroLost: 3, powerIncoming: 3, enemyHeroReady: 3,
};

export const GAME_LINES: Line[] = (Object.entries(GAME_POOLS) as [FactionId, Record<VoiceClass, Record<string, string[]>>][]).flatMap(([f, classes]) =>
  (Object.entries(classes) as [VoiceClass, Record<string, string[]>][]).flatMap(([c, evs]) =>
    Object.entries(evs).flatMap(([e, texts]) => texts.map((text, i): Line => ({
      id: `vo.game.${f}.${c}.${e}.${i + 1}`,
      speaker: c === 'hero' ? HERO_SPEAKER[f] : (`${f}.${c}` as SpeakerId),
      voiceClass: c,
      event: e as GameEventKey,
      text,
      priority: GAME_PRIO[e as GameEventKey] ?? 2,
      mood: GAME_MOOD[e as GameEventKey] ?? 'calm',
    })))));
