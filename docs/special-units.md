# Special Units: Specialists

Concept, 2026-12-18 (rev 5). One **infantry specialist** per faction, capped at one alive, next to the existing hero. The game has no unit micro today, so specialists bring the **first active ability buttons**: three each, with cooldowns, on the command card. Every ability builds on a system the game already has: craters, rubble, garrisons, collapse, artillery that needs sight, day/night, smoke, sandstorm, dig-in, morale.

Design checks for every ability:
- **No Generals echo:** no charges, hacking, cash theft, crew sniping, hijacking or fake buildings.
- **One button, one clear result** you can see on screen.
- **A counter** the enemy can actually use.

## 1. What other games do

| Game | Mechanic | Take | Leave |
|---|---|---|---|
| C&C Generals / Red Alert 2 | Stealth commandos: charges, hacking, crew sniping, spies, fake structures | n/a | Everything |
| StarCraft | Cloak, detectors, scan; casters with energy and a few strong buttons | **Few, strong, readable buttons** | Binary invisibility, energy bars |
| WARNO / Wargame | Optics vs stealth; spotted, then identified; recon relays | **Contact before identity** | Dice rolls |
| Supreme Commander / Beyond All Reason | Jammers, false radar contacts | Concealment as a field | A separate radar layer |
| Company of Heroes 2/3 | Camouflage near cover, a detection circle, an ambush bonus, call-ins from forward observers, sappers that change the map | **Forward observer call-ins; sappers that reshape terrain; ambush bonus** | Camouflage on every sniper |
| Commandos / Shadow Tactics | Lone specialists with lures and decoys | Specialists who play with perception | Vision cones and heavy micro |
| WWII Ghost Army / PLA practice | Inflatable decoys | **Decoys that look real** | n/a |

Sources: [WARNO vision guide](https://guides.magicgameworld.com/?p=41624), [WARNO optics relay discussion](https://steamcommunity.com/app/1611600/discussions/0/3767859448789874765), [Supreme Commander (TV Tropes)](https://tvtropes.org/pmwiki/pmwiki.php/Videogame/SupremeCommander), [Supreme Commander manual](https://manuals.thqnordic.com/SupremeCommander/SupremeCommander_PC_Manual_EN.pdf), [Beyond All Reason radar guide](https://www.beyondallreason.info/guide/radar), [CoH2 sniper camouflage](https://primagames.com/eguides/company-of-heroes-2-eguide/advanced-tactics/unit-tactics/snipers), [CoH3 detection circle](https://www.whisperofthehouse.com/company-of-heroes-3-operation-torch/longstop-infiltration), [CoH radio triangulation](https://companyofheroes.fandom.com/wiki/Detector_for_Radio_Triangulation).

## 2. Concealment: still = hidden, moving = contact

| State | Enemy sees | Direct fire | Artillery, powers, `forceFire` |
|---|---|---|---|
| Hidden | nothing | no | blind only |
| **Contact** | a "?" marker with a rough class, jittered | **no lock** | yes |
| Identified | the real unit | yes | yes |

- A specialist standing still is **hidden**. When it moves it becomes a **contact**: the enemy sees something but can't lock onto it. Firing or using an ability makes it a contact for 3 s.
- **Identified** when an enemy is within **12 m**, or inside an **optics** radius (recon Humvee and scout jeep 25, snipers 30, radar and uplink 36), or covered by a Recon Scan.
- Sim: `w.ident[team]` grid and `stateFor(w, u, team)`, which replaces `stealthed()` at the call sites (`combat.ts` ×3, `host/worker.ts`). The snapshot sends contacts as class-only blips (`UF.contact`). The Phantom moves onto this rule as well, so it finally has counters.

## 3. Ability buttons (shared tech)

- `AbilityDef { id, cd, target: 'self' | 'point' | 'unit' | 'building', range, charges? }` in config. `Unit.cd: Record<id, number>`.
- One new command: `{ c: 'ability', ids, id, x, z, target }`. The command card shows the specialist's three buttons with a cooldown sweep. Targeted ones reuse `ctx.mode`, the same way Guard and Ping do.
- Hotkeys **Q / W / E** when only specialists are selected. Q and E already rotate the camera, so either take them over in that case or use **F / R / T**.
- An optional **autocast toggle** (right-click the button) for players who don't micro, and for the AI.

## 4. The specialists

### USA: "Raven", forward observer

The USA's money is in guns and air. Raven makes them see.

| Stat | Value |
|---|---|
| Cost / time | 1300 / 28 s |
| HP / speed | 200 / 5.2 |
| Weapon | suppressed carbine: rifle, dmg 18, range 30, cooldown 0.8 |
| Passive | **Mark:** its hits paint targets (USA habit, +10% damage) |

| Button | Effect | Cooldown | Builds on |
|---|---|---|---|
| **Fire Mission** (point inside Raven's vision) | Every USA howitzer and Firebase within range **+25%** fires one salvo at the point, at full accuracy, interrupting what it was doing. Raven only shows as a contact while calling it. | 45 s | Artillery that needs sight; height bonus |
| **Hornet** (point, 40 m) | Throws a palm-sized drone that flies there and hovers for 25 s: 30 m vision and **optics** (identifies contacts). It can **look inside one building** and show the garrison count, including hidden ones. Rifles can shoot it down (20 HP). | 50 s | Garrisons; the contact layer |
| **Night Eyes** (self, 25 m) | For 20 s, Raven and USA units within 25 m **ignore the night vision penalty and see through smoke and sandstorm**. | 75 s | Day/night cycle; Chinese smoke; MEC storm |

Counters: identify it with optics, then snipe it. Its punch depends on artillery that's in range.

### China: "Paper Tiger", combat sapper

China's power is mass and ground. The sapper reshapes the ground and fakes the mass.

| Stat | Value |
|---|---|
| Cost / time | 900 / 22 s |
| HP / speed | 150 / 5.0 |
| Weapon | carbine: rifle, dmg 10, range 26, cooldown 0.7 |
| Passive | **Lost in the crowd:** inside a horde (5+ Chinese infantry) it stays a contact even when firing |

| Button | Effect | Cooldown | Builds on |
|---|---|---|---|
| **Cratering Charge** (point, 15 m, 4 s fuse) | Blasts a **deep crater** (r 6, depth tuned against `terrain.crater` so its rim slope sits past the vehicle `slopeMax` (0.6) but under infantry's (0.9)), so **tanks can't cross and infantry can**. Craters are permanent, so you can cut a road, block a ford or seal a bridge ramp. Deals blast damage too. | 60 s, 2 charges | Terrain deformation, `slopeMax`, permanent craters |
| **Spider Holes** (point, 20 m) | Digs 3 holes in 8 s. Chinese infantry that enter one are **instantly dug in** (existing −30% damage taken) and **hidden** until they fire. Up to 6 holes; they leave small craters behind. | 40 s | `dig` habit, concealment |
| **Inflate Decoy** (point; choose a Heavy Tank, Rocket Artillery or Bunker) | A decoy that looks **identified and real**: model, name, fake HP bar, and it fires blanks. It pops on any damage or when an enemy comes within 8 m. Up to 4 alive. Draws barrages and carpet bombs and bends AI threat maps. | 30 s | AI threat logic, enemy powers |

Counters: artillery on the holes, infantry to push through craters, cheap shots to pop decoys.

### MEC: "Sleeper", cell organiser

MEC's power is ambush and mobility. The Sleeper turns the city into its terrain.

| Stat | Value |
|---|---|
| Cost / time | 1000 / 24 s |
| HP / speed | 170 / 6.2 |
| Weapon | AK: rifle, dmg 14, range 28, cooldown 0.7 |
| Passive | **Blend in:** only infantry and optics identify it; vehicles within 12 m don't |

| Button | Effect | Cooldown | Builds on |
|---|---|---|---|
| **Go to Ground** (neutral civilian building, 20 m) | The Sleeper and MEC squads within 10 m garrison it, and the building **keeps looking empty and neutral** to the enemy. The first volley gets an **ambush bonus** (+50% damage, 3 s). After that it shows as a contact until something identifies it. | 30 s | Garrisons, neutral buildings |
| **Rat Line** (another civilian building, tunnel or cache within 50 m) | Moves the Sleeper and the garrison it's in there in 4 s, unseen. Escape before a building collapses, or turn up behind a column. | 45 s | Tunnels, garrison collapse |
| **Dust Devil** (point, 30 m) | A 15 m local sandstorm for 12 s: enemy vision inside drops to 8 m and MEC units inside are hidden. Can be cast inside a building's street to cover a withdrawal. | 50 s | Sandstorm zone (`stormMult`), the existing zone system |

Counters: Raven's Hornet and Night Eyes, infantry patrols, and the destruction system: **bring the building down**.

### Cross-faction triangle

- **Raven** sees through Dust Devil and China's smoke, and the Hornet finds hidden garrisons.
- **Paper Tiger** decoys waste Raven's Fire Missions, and craters cut off USA armour.
- **Sleeper** ambushes Chinese hordes in the streets, and Rat Line escapes the barrages they call down.

## 5. Models (Meshy community, CC0)

Pipeline: decimate to about 3 k tris, copy weights from the posed UAL mannequin (`infantry_glb.py` steps 2–3), bake to vertex colours, and add as a separate skinned mesh that shares the UAL armature and clips. Each one needs a team-colour zone. Compare in game before and after before keeping any of them.

| Unit | Pick | Pose | Alternative |
|---|---|---|---|
| Raven | [Soldier 2](https://www.meshy.ai/posts/soldier-2-01a1b1d2-0311-7618-b1dd-88026e55c12b) (tan multicam, NVG, 44 k faces) plus a whip antenna prop | A-pose ✓ | [US Sniper in Desert Ghillie](https://www.meshy.ai/posts/us-sniper-in-desert-ghillie-suit-01a23602-8611-70c2-a254-3e84d20273cb) |
| Paper Tiger | PLA digital-camo soldier ([search](https://www.meshy.ai/search/chinese%20soldier?kind=model), henriknielsen791) plus a satchel prop | Posed, needs re-posing | Existing PLA rifleman plus props |
| Sleeper | [Shemagh fighter in shalwar kameez](https://www.meshy.ai/posts/01a20f6d-e5de-766a-bda8-9a4d8b2d53e0) | A-pose ✓ | [cs](https://www.meshy.ai/posts/cs-01a2074d-fd8a-70ed-96af-791398f7c7f3) |
| Hornet drone | A tiny procedural quad (about 0.4 m), or the `drone` mesh scaled down | n/a | n/a |
| Decoys, holes, nets | Existing meshes with an inflate wobble; small crater stamps | n/a | n/a |

## 6. AI

- **Prerequisite:** the AI acts only on what its own team sees. Audit `ai/brain.ts` for reads of the full `w.units` list. Without this, decoys and hidden garrisons don't work against it.
- **Raven:** Fire Mission on the strongest identified cluster in its vision; Hornet over the next attack target; Night Eyes when attacking at night or into a storm or smoke.
- **Paper Tiger:** craters on the road between the enemy base and our artillery park; decoys in front of the staged attack; spider holes at captured rigs.
- **Sleeper:** Go to Ground in a civilian building on the enemy's path to the nearest rig; Rat Line when the building drops below 40% HP; Dust Devil when retreating.
- The same `autocast` logic serves both the AI and players who don't want to micro.

## 7. Phases

1. **Ability buttons and concealment** (contact layer, shared command, command card cooldowns). The Phantom moves onto the contact layer.
2. **Paper Tiger**: cratering is the cheapest showcase because terrain deformation already exists.
3. **Raven.**
4. **Sleeper.**

Tests (`tests/specialists.test.ts`):
- a moving specialist is a contact and a still one is hidden
- a crater blocks a tank path but not a squad path
- Fire Mission fires every in-range howitzer once
- Hornet reveals a hidden garrison
- Go to Ground keeps the building neutral in the enemy snapshot
- Rat Line moves the garrison
- a decoy pops on damage

## Open decisions

1. Hotkeys: take over Q/W/E when a specialist is selected, or use F/R/T?
2. Should Cratering Charge also be able to blow a **bridge** (existing `blowBridge`)? It's strong on Ashford-style maps.
3. Should Fire Mission override the howitzers' current targets, or only use idle ones?
