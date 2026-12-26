# Three Fronts

A slow-paced isometric real-time strategy game that runs in the browser. Build a base, hold the oil rigs and wear the enemy down with infantry, armour, artillery and helicopters. The art is hand-inked, like a graphic novel.

![Javelin teams laser-lock an armoured column beside a garrisoned outpost on the Dune Sea](client/assets/screenshot.webp)

## Features

- **Three factions, nine doctrines.** Each faction plays differently. Three sub-factions tune each one further.
  - **United States:** few, tough, expensive units. Losses cut your requisition, and builders recover wrecked vehicles.
  - **China:** cheap masses and heavy artillery. Morale grows with kills and unlocks production surges. Builders turn rubble into forts.
  - **Middle East Coalition:** fast irregulars with a strong economy. They use tunnel networks, hidden caches, scrap bolt-ons and sandstorms.
- **Destructible world.** Buildings come down block by block and collapse onto their garrisons. Craters, scorch marks, rubble and wrecks stay for the whole match.
- **Terrain matters.** Height adds range and direct fire needs line of sight. Squads garrison buildings, howitzers need a spotter, and the day/night cycle halves vision.
- **Campaign.** US Army operations at Ashford Crossing.
- **Skirmish.** Up to 6 players on 9 maps (temperate, urban and desert), with AI opponents and allies on easy, medium or hard, in teams or free-for-all.
- **Spectator mode.** Watch an AI battle with full vision and an automatic director camera.
- Veterancy, command powers (barrage, carpet bombing, faction powers), heroes, quicksave and a career record with medals.

## Controls

| Input | Action |
|---|---|
| Left mouse | Select, drag to box-select, double-click to select every unit of that type on screen |
| Right mouse | Move, attack, garrison, board or capture. With a building selected: set its rally point |
| `A` | Attack-move |
| `Shift`+right mouse | Queue the order after the current ones |
| `F` | Retreat to the nearest repair building |
| `W A S D`, wheel, `Q`/`E` | Pan, zoom, rotate |
| `H` / `Space` | Jump to HQ |
| `I` / `.` | Next idle builder / combat unit |
| `Ctrl+1-9` / `1-9` | Set / recall control group |
| `Z` / `X` | Ping attack / defend (AI allies respond) |
| `F5` / `F9` | Quicksave / quickload |
| `Esc` | Pause menu |

The full list is in the **Field Manual** in the main menu. Change keys under **Settings > Key bindings**.

## Development

Requires Node 20+.

```bash
npm install
npm run dev     # game at http://localhost:5173
npm run dev:website   # website at http://localhost:5174
npm test        # vitest: sim rules, destruction, garrisons, AI
npm run build   # client/dist and website/dist
npm run sim -- --ai hard,easy --games 10   # headless AI-vs-AI balance runs
node client/scripts/tester/trailer.mjs /tmp/trailer   # re-record website trailer and stills (needs the game served on port 5180)
```

Skip the menu with URL parameters, e.g. `?auto=1&map=city&allies=1&enemies=2&ai=hard&seed=7&q=high` (add `&ffa=1` for free-for-all, `&spec=1` to spectate). Press **F2** in-game for the debug panel: live balance editing, time scale, spawning and AI overlays.

| Layer | Where | Notes |
|---|---|---|
| Simulation | `client/src/sim` | Pure TypeScript with a seeded RNG, stepping at a fixed 30 Hz. It runs in a Web Worker in the browser and in Node for tests and balancing. |
| AI | `client/src/ai` | Three difficulties with team coordination, staged attacks, garrisoning and retreat/repair. |
| Client | `client/src/client` | Mirrors the worker's snapshots, interpolates between them and sends commands. |
| Render | `client/src/render` | Three.js with a cel-shaded, ink-outlined look and procedural art throughout. Terrain deforms on the GPU. |
| UI | `client/src/ui` | DOM HUD, minimap, lobby and menus. |
| Campaign | `client/src/campaign` | Mission definitions and progress. |

To add a map, add a `MapDef` in `client/src/sim/maps.ts` (size, start slots, capture points, biome).

## Releases

The website ([threefronts.com](https://threefronts.com)) deploys to GitHub Pages on every push to `main` that touches `website/`. The game ([play.threefronts.com](https://play.threefronts.com)) deploys to an Azure Static Web App on release.

To release, add `- ` bullets under `## Unreleased` in [`CHANGELOG.md`](CHANGELOG.md), then run the **release** workflow with `patch`, `minor` or `major`. It moves the notes under the new version, tags `vX.Y.Z`, creates a GitHub release and deploys the game. The game shows its version on the title screen, notes the changes after an update and offers a reload when a newer version goes live.

## Credits

Music by Kevin MacLeod (CC BY 4.0). Icons from [game-icons.net](https://game-icons.net) by Lorc, Delapouite and contributors (CC BY 3.0). Sound effects are CC0, from OpenGameArt and Kenney. Full list: [`client/public/CREDITS.md`](client/public/CREDITS.md).
