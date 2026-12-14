import type { UnitKind } from '../../sim/config';
import type { FactionId, Mood } from './ids';
import type { Line } from './lines';
import type { SpeakerId } from './speakers';

export type VoiceClass = 'infantry' | 'vehicle' | 'air' | 'hero' | 'builder' | 'truck' | 'announcer';
export type UnitEvent = 'select' | 'move' | 'attack' | 'underFire';
export type AnnouncerEvent =
  | 'unitReady' | 'constructionComplete' | 'upgradeComplete' | 'heroReady' | 'heroLost' | 'enemyHeroReady' | 'baseUnderAttack' | 'lowFunds'
  | 'powerReady' | 'powerIncoming' | 'marketBuilt' | 'newTech' | 'unitLost' | 'pointCaptured' | 'pointLost' | 'promoted';
export type GameEventKey = UnitEvent | AnnouncerEvent;

export const UNIT_CLASS: Record<UnitKind, VoiceClass> = {
  squad: 'infantry', rpg: 'infantry', sniper: 'infantry', tank: 'vehicle', jeep: 'vehicle', aa: 'vehicle', howitzer: 'vehicle', ironside: 'vehicle', hunter: 'vehicle', vbied: 'vehicle', convoy: 'vehicle',
  heli: 'air', builder: 'builder', truck: 'truck', titan: 'hero', dragon: 'hero', phantom: 'hero', apc: 'vehicle', medic: 'infantry', worker: 'builder', chinook: 'air',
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

export const GAME_LINES: Line[] = (Object.entries(GAME_POOLS) as [FactionId, Record<VoiceClass, Record<string, string[]>>][]).flatMap(([f, classes]) =>
  (Object.entries(classes) as [VoiceClass, Record<string, string[]>][]).flatMap(([c, evs]) =>
    Object.entries(evs).flatMap(([e, texts]) => texts.map((text, i): Line => ({
      id: `vo.game.${f}.${c}.${e}.${i + 1}`, mission: 'game', speaker: c === 'hero' ? HERO_SPEAKER[f] : (`${f}.${c}` as SpeakerId), text,
      trigger: `game:${e as GameEventKey}`, priority: GAME_PRIO[e as GameEventKey] ?? 2, interrupt: false, mood: GAME_MOOD[e as GameEventKey] ?? 'calm', subtitle: true,
    })))));
