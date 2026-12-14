# Three Fronts

Slow-paced isometric RTS (Generals-flavoured): squads, tanks, howitzers, helicopters, artillery barrage and carpet bombing, destructible terrain and buildings, garrisons, king-of-the-hill oil rigs, team-aware AI. One resource: money.

```bash
npm install
npm run dev        # http://localhost:5173  (skip the menu: ?auto=1&map=city&allies=1&enemies=2&ai=hard&ally=medium&seed=7&q=high; add &ffa=1 for free-for-all)
npm test           # vitest: sim rules, deformation, collapse, garrison, AI
npm run sim -- --ai hard,easy --games 10            # headless AI-vs-AI balance runs
npm run sim -- --ai hard,medium,hard,medium --map city
```

## Architecture
| Layer | Where | Notes |
|---|---|---|
| Simulation | `src/sim` | Pure TS, deterministic (seeded), 30 Hz fixed step. Runs in a **Web Worker** (`sim/worker.ts`) on its own clock, fully decoupled from rendering; also runs in Node for tests/balancing. |
| AI | `src/ai/brain.ts` | easy/medium/hard (`cfg.ai`), per-team blackboard, staged synchronized attacks, ping markers (human + AI), garrison, retreat/repair, height-aware staging, artillery/carpet use. |
| Protocol | `src/client` | Worker posts typed-array snapshots (transferable); `SimClient` mirrors state, interpolates between snapshots (45 ms buffer), sends commands. |
| Render | `src/render` | Three.js. Terrain = 1 mesh displaced in the vertex shader from a float height texture (craters/scorch/rubble are texture updates, no geometry rebuild); PBR + procedural splat shader; water shader with shore foam; instanced blocks for buildings (procedural facade/damage shader); instanced units; GPU-billboard particles; ring-buffer debris; shadows follow camera (texel snapped); bloom + grade + ACES post; MSAA; dynamic resolution scaling. |
| Art style | `src/render/stage.ts` | Graphic-novel look: 3-tone cel lighting patched into three's shared light chunks (applies to every lit material), depth-based ink outline + crease lines in the grade pass, punchy saturation, hard-edged inked smoke and starburst explosions, painted-band terrain, moonlit comic night. Pooled fake point lights (`FLASH` in `fog.ts`) light ground/buildings around blasts. |
| UI | `src/ui` | DOM HUD, 2D overlay (bars, range viewshed, markers), rotating minimap. |
| Debug/balance | `src/debug/panel.ts` | **F2**: live balance editing (every number in `config.ts`, saved to localStorage, hot-pushed to the worker), time scale/pause, quality/DRS, perf graph, click-to-spawn, AI difficulty switching, AI-intent + range overlays. `window.__game` exposes everything for the console. |

Unit, building and command icons are from [game-icons.net](https://game-icons.net) (CC BY 3.0), by Lorc, Delapouite and contributors. Scene art is procedural. Sound is CC0 sampled audio in `public/sfx`; music is CC BY 4.0 by Kevin MacLeod in `public/music`. Sources and licenses in `public/CREDITS.md` (also shown in-game under Credits); no voice lines.

## Maps
| Map | Size | Players | Biome |
|---|---|---|---|
| Skirmish Ridge | 336 | 2 | temperate hills |
| Green Valley | 384 | up to 4 | temperate, lakes, hamlets, forests |
| Iron City | 480 | up to 4 | urban |
| Dune Sea | 576 | up to 6 | desert |
| Fordland | 336 | up to 4 | river with two fords |
| Highlands | 384 | up to 4 | central plateau |
| Twin Rivers | 432 | up to 6 | two rivers, four fords |
| Great Steppe | 600 | up to 4 | huge open plain with river |
| Broken Plain | 640 | up to 6 | desert ring of bases, vast open centre: rigs + plant, towers, ruins, oases |
| Anvil Basin | 560 | up to 4 | desert crater, four vehicle gates, infantry-climbable rim |
| Long Meadow | 448 | 2 | temperate 1v1, open plain, three central rigs, wooded flanks |
| Crossfire Steppe | 512 | up to 4 | temperate 2v2, river on the outer flanks only, ruined town centre |

Add a map in `src/sim/maps.ts` (`MapDef`: size, slots, capture points, biome). Terrain size is a runtime parameter everywhere (sim, nav, worker, shaders, minimap).

## Start simple, build up
Every player starts with an HQ, a **Builder** and two squads. Select the Builder, pick Barracks / War Factory / Helipad / Supply Center / Tech Lab / faction defense (`5`–`0`) and place it anywhere (green ghost = valid; dry, flat, free, outside capture rings). The builder drives over and constructs it; more builders = faster, right-click an unfinished building to help. Production is **per building**: select a Barracks (rifle + RPG infantry), HQ (builders), Factory (tanks/howitzers), Supply Center (trucks); its dock shows only what it can train, queued at *that* building. With a production building selected, **right-click sets its rally point**. `Esc` opens the pause menu.

**Overview:** `H`/`Space` jumps to your HQ, `I` cycles idle builders (the IDLE button above the minimap glows when any are idle), ARMY selects every combat unit. Cancel production by clicking a unit in the Production panel or right-clicking its train button: waiting units refund in full, the one in progress refunds half. Oil rigs, depots and power plants stay hidden until scouted. Units answer on the radio (speech synthesis + squelch, voice pitch per faction) and an announcer calls out unit ready, construction complete, base under attack, objectives and incoming strikes; tanks rumble and choppers thump near the camera.

## Economy
Money comes from **Resource Depots** (finite stockpiles; each base has one, a few are neutral): Supply Trucks haul 50 per trip to the HQ; a finished Supply Center comes with one free truck. Oil rigs / power plants are capturable *extra* income (right-click, or click, a point with units selected to send them there).

## Factions
`src/sim/factions.ts`: **United States** (tough, expensive armour & air; *Guardian Turret* cannon), **China** (cheap masses & heavy artillery; garrisonable *Fortified Bunker* MG), **Middle East Coalition** (fast, cheap, strong economy; *Rocket Nest* anti-armour/anti-air). Each has three sub-factions, its own unit/building names and building palette; stats are data multipliers (unit hp/cost/speed/dmg/range/vision, build cost/time, income, power cost/cooldown, garrison range) resolved to per-player unit defs (`World.def(owner, kind)`). Garrisoned buildings fly the occupier's flag behind sandbags.

The Middle East Coalition can also dig a **Tunnel Network** (`N`): any ground unit right-clicked onto an entrance joins one shared network (10 units, safe underground). Select any entrance and press `U` to pop the whole network out there, or just order the units somewhere and they emerge from the entrance closest to the destination. Units inside the network heal. A builder parked in a tunnel pops out at the entrance nearest its new construction site.

**MEC Workers:** in skirmish the MEC has no Builder or Supply Truck. The cheap **Worker** ($100, infantry) does both jobs: it builds (tunnels included) and hauls 30% of a truck load per trip. HQ and Supply Center both train Workers; a Supply Center's free Worker starts hauling. Right-click a depot with Workers or Trucks selected to haul from it. MEC starts with one Worker (campaign too: a mission that unlocks Builders or Trucks unlocks Workers for the MEC).

**Carriers:** APC 5 infantry; the USA **Recon Humvee** and MEC **Technical Pickup** carry 1 (the Humvee's rider shoots from the roof; the China Scout Jeep carries no one); the USA **Chinook** (Airfield, `⇧C`, $650, unarmed) carries 8 and must land to load or unload (`D` lands/takes off; boarding troops and `U` land it automatically). Landed it counts as a ground unit for collision and damage; shot down in flight, its riders die with it.

**Veterancy:** kills earn XP (victim cost); ranks at 1.5× / 3× / 6× own cost give +12 % damage, +10 % HP, faster fire (gold chevrons). **Repair:** right-click a damaged own building with builders; costs 10 % of its build price for a full rebuild.

## Late units (Tech Lab)
One late unit per faction, all vehicles (Reactive Plating applies), built at a War Factory and gated behind a Tech Lab (`UNIT_REQUIRES`):

| Faction | Unit (kind) | Key | Cost / HP | Stats | Role | Counters |
|---|---|---|---|---|---|---|
| United States | Heavy Assault Tank (`ironside`) | ⇧I | $1100 / 1100 | cannon 110, splash 4.5, range 40, speed 3.3 | Slow breacher: outlasts a tank line, splash vs infantry | ATGM Carrier, RPG, air |
| China | ATGM Carrier (`hunter`) | ⇧X | $650 / 240 | rocket 170, range 66 (min 8), cooldown 4.5 s, speed 4.6 | Long-range anti-armour, fragile, weak vs infantry | Fast units, infantry rush |
| Middle East Coalition | Car Bomb (`vbied`) | ⇧B | $500 / 160 | rocket 600 splash 6, range 4, speed 5.8, dies after its shot | One-shot suicide vehicle, best vs structures and garrisons | Any infantry or AA in its path |

Sim: `UnitDef.suicide` makes the unit die after firing (`fire()` in `sim/combat.ts`).

AI (`ai/brain.ts`, medium/hard): `ironside` weighted at 3+ tanks (max 4 alive); `hunter` counter-picked against enemy tanks/helicopters (max 6 alive); `vbied` (max 2 alive) when an enemy building holds a garrison. `ironside` and `hunter` use the `LATE` saving rule: the AI holds cash until it can afford the wanted unit.

## Lobby, fog, day/night
Pick map, seed, per-slot controller (You / AI easy-medium-hard / Closed), faction, sub-faction, team, and your start position (click a numbered spot, double-click to start there). Fog of war: only what your units/buildings see is shown; explored ground stays dimmed, enemy structures appear once seen. A day/night cycle (`cfg.cycle`) darkens the world and halves vision at night. Cities are generated with an organic street layout; a connectivity pass carves roads so every base/point is reachable.

## Rules worth knowing
- Effective range = `range × (1 + 0.3·clamp(Δheight/8))`; direct-fire needs line of sight over terrain *and* standing building blocks. Selected unit shows its true viewshed.
- Squads in buildings: untargetable, +35 % range; the building takes the fire. Blocks die individually, unsupported blocks fall, <25 % left ⇒ collapse (garrison takes 80 % max-HP damage).
- Craters/scorch/rubble/debris/wrecks persist for the whole match.
- Howitzers need a friendly spotter (vision) to fire.
- Allies share nothing but vision and markers: `Z`/`X` pings are read by AI allies.

## Added in the polish pass
- Main menu runs a live AI battle on a hidden backdrop map (boot loading screen first); graphics + sound settings in the main menu.
- Lobby: game speed and day/night (cycle / always day / always night); **Spectate AI battle** (`?auto=1&spec=1`): full vision, player panel, pause/1×/2×/4×, auto director camera.
- Economy roughly doubled, no unit cap. Tech tree prerequisites (`BUILD_REQUIRES` in `config.ts`): e.g. Tunnel ← Barracks, War Factory ← Supply Center; locked buttons say why.
- New buildings: Radar (C), Supply Drop Zone (M), AA Battery (F), Heavy Artillery Emplacement (L). New units: Scout Jeep (J), mobile AA (K), Sniper (O, needs Tech Lab).
- Higher-poly models, terrain detail + grass/flower/pebble clutter, city street dressing, tile-culled vegetation/facades with LOD.
- Ideas backlog from studying the Generals engine: `docs/ideas-inventory.md`; visual plan: `docs/visual-overhaul-plan.md`.

Known open issues: 4–6 player AI games on large maps can stall to the time cap; test `hard AI beats easy AI` times out.
