# Three Fronts campaign review

Audit of the campaign as it stands, then what was added. Bot results: `npx tsx scripts/tester/campaign.ts` (normal), `--idle` (must not win), `--sides`. Map renders: `.qa/campaign/contact_sheet.png` (framing is a skirmish camera, not the campaign HUD).

## Ranked findings

### P1
1. **Only 6 of 16 main missions were playable.** `MISSIONS` (world map, progression, `nextMission`, bot, briefing) was built from the hand-built `BUILT` list only, so chn3..red1 were reachable by id but never on the map or in the unlock chain. Fixed: `MISSIONS` now falls back to `designDefs()` for each `ORDER` id (`src/campaign/missions.ts`). The "Fault Lines on" unlock test used `MISSIONS.slice(6)` and passed vacuously before.
2. **Side-mission place names only resolved on the six hand-built maps.** `placesOf` (`side.ts`) searched `MISSIONS`, so every side on a design map silently fell back to the map centre or HQ. Fixed by finding 1.
3. **`SideMission.bounds` was declared but never enforced** ("camera + orders clamp here"). Now enforced as a playable rect for own units (`features.ts` `play`). Camera clamp is render-side and not done.
4. **Side ops are mostly unwinnable for the bot.** Normal bot: 5 of 18 won (sm_goatpath, sm_dryfeet, sm_letters, sm_witness, sm_cutline). Lost within a minute: sm_wire, sm_longwalk, sm_ferryman, sm_littlehawk, sm_lamplighter. Confirmed not caused by the bounds rule (same losses with it disabled). Needs a balance pass on start force vs. authored garrisons.
5. **Several main missions fail the normal bot**: chn1 (depot falls), usa2 (HQ), chn2 (radar raid), mec2 (HQ), mec3 (HQ), chn5 (HQ), usa5 (HQ), mec5 (alarm + HQ). All pass `--idle` (cannot win on their own). Some may be bot limits; the bot has no real micro. Treat as balance questions to playtest, not regressions.
6. **Dead carry-over flags.** `bridgeCut` (new) is read by usa5. Several flags in the story table (`relayCut`, `ridgeScouted`, `civiliansOut`, ...) are written but never read by any line or mission (checked: no reader in `src/campaign`).
7. **Dialogue triggers that never fire** in the bot run: `event:raid` and `objective:farm:done` (usa1); `event:scouts`, `event:heroLost` (mec1). The bot cannot always reach these; check the real route.

### P2
8. **Act III has no side ops before chn3/usa3/mec3** (gaps mec2→chn3, chn3→usa3, usa3→mec3 are empty). Addressed with sm_cutline in the mec1→usa2 gap; the Act III gaps remain thin.
9. **Unlock redistribution is not reflected in tests for design missions** beyond "unlockList non-empty" (test now meaningful after finding 1).
10. **Map variety**: at least four temperate maps read dark and similar in the night cycle (m_irongate, m_hollow, m_isles, m_ironline). Several maps show one base only in the default framing; a pass on lighting per map would help.
11. **m_ashford and m_heights are the same valley** (usa1 vs usa5): now linked by the bridge carry-over, which is a plus, but the terrain is otherwise unrelated.
12. **Story bible claims 73 cutscenes and 14–25 lines per main mission**; not re-verified in this pass.
13. **World map shows no sign of an in-mission map change** (bridge cut, bounds growth). Add a map-state marker on the briefing when a carry-over changes the field.

### P3
14. `sm_cutline` consequence lines are empty (`consequence: {}`); add `vo.sm_cutline.*` lines when the voice pass happens.
15. Side ops use only the six `ENEMY` labels; "Coalition Raiders" for militia enemies is generic.
16. Bot `--all` flag runs 4 configs per mission; it is slow (~20 min); consider a `--fast` preset.
17. Hand-built `usa2` "pilot" line still says "bring him home" per the story bible open item 4 (not checked in this pass).

## Added

- **Engine (`src/campaign/features.ts`)**
  - `support`: scheduled drops (`r.drop`) and shell runs (`w.schedule`) on a fixed timer, optional `max`.
  - `mutate`: terrain change (`r.blow`) on any trigger (`flag:`, `objective:`, `event:`).
  - `play`: playable rect for own units, with optional `grow` that widens it and reveals the new area.
- **Side op `sm_cutline` — Cut the Ashford Line** (`src/campaign/story.ts`, offered after mec1, next usa2, played as USA on `m_ashford`). Starts in a small rect, a bridge garrison must be cleared, the bridge is blown by `mutate` on that objective (routes change), the rect grows to the whole valley, support drops and air strikes run on timers, carries `bridgeCut`.
- **Dynamic map from carry-over (`src/campaign/fromDesign.ts`)**: usa5 (`m_heights`) starts with the old bridge already down when `bridgeCut` is set; verified terrain height at the bridge drops from 4.0 to 1.0 (water 2.4).
- **Tests (`tests/campaign.test.ts`)**: new describe block covering rect enforcement, grow + blast, support timers, usa5 carry-over. The Fault Lines unlock test is now meaningful.

## Not done
- Choice mission (stealth vs assault): needs a `choice` predicate and a second route; not started.
- Viewpoint switch mid-mission: `handover` and `flipTeam` exist but no new mission uses them here.
- Camera pull-back zoom for the bounds growth: render side.
- Bot balance for the side ops and the normal-bot failures in findings 4–5.

## Fix pass (critique items 1–5)

- **Tagged reach soft-lock (item 1):** `reach` with a tag fails when every unit of the tag is dead (`mission.ts`). Covers chn5 free-Bao, red1 vault, chn3 breakout. Test: chn5 `cmdo` wiped → `bao` objective fails.
- **Halo rescue (item 2):** the usa2 pilot spawns shielded (`inv`) and the 3-squad wave is released only once a non-pilot unit is within 40 of her (`missions.ts`). Probe: team walks to her, escorts her home, `haloRescued` earned. Bot now wins usa2 on normal (was L1257).
- **Unlock by act (item 3):** act I stays a strict chain; later missions need their thread's previous mission and at least two of the previous act's three (`progress.ts`). Red1 keeps `requires`. Only adds unlocks, so saves stay valid. Test: one stuck faction (chn1) no longer blocks usa2.
- **Endings (item 4):** Sunrise = `cellTracked` only; Three Keys = `allyStood` only (first match still wins, Ashes default). Each branch gained one extra epilogue line. Not done: a visible in-mission choice in red1.
- **Camera clamp (item 5, partial):** `features.playRect` exposes the play rect in the mission env; `ui/input.ts` clamps pan and keyboard camera to it. Minimap is not clamped yet.
- **Bot-fail investigation (item 5, partial):** chn2 alarm wave retargeted to the radar; it did not change the bot result (commandos still die first), so it was reverted. Remaining normal-bot failures (chn1, chn2, mec2, mec3, chn5, usa5, mec5) look like bot limits and balance; not fixed in this pass.
- **Build fix:** `UNIT_CLASS` in `story.ts` now maps `ironside`, `hunter`, `vbied` (new unit kinds added to `config.ts` in parallel work) to `vehicle`.

Test status: `npm test` 170 passing, `npm run build` passes, `--idle` wins nothing on any main mission.
