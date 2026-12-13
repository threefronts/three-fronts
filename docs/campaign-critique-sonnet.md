# Three Fronts campaign critique (sonnet pass)

Read-only review of the campaign as designed in `docs/campaign-story.md`, `src/campaign/{story,missions,mission,maps,maps2,features,features2,fromDesign,side,progress}.ts`. The concurrent edits in the working tree (`sm_cutline`, `features.support/mutate/play`, `bridgeCut`) were ignored when judging the design; section 4 notes where they overlap.

**How it was checked**
- `npx tsx scripts/tester/campaign.ts --all --max 1800` (scripted naive player, Recruit/Regular/Veteran/assist/idle for all 16 missions). Bot results are a *relative* signal only (it cannot sneak or micro).
- Three throw-away probes (soft-lock, pilot survival, Voss flight) in the scratchpad, driving `missionWorld()` directly.
- Playwright (own vite on :5293, `--mute-audio`, browser closed after): every mission map loaded via `?mission=<id>`, intro skipped, fog revealed, overview + minimap saved to `.qa/campaign-sonnet/` (`minimaps.png` is the 15-map contact sheet; `<id>-overview.png`, `<id>-play.png`). 0 console/page errors across all 15 maps.

## Scorecard

| Mission | Shape | Bot Recruit / Regular / Veteran (sim time) | Note |
|---|---|---|---|
| usa1 | build, bridge assault | W229 / W218 / W261 | 3.6 min; farm bonus + raid wave never reached |
| chn1 | defend, timer | W423 / L422 / L408 | loses depot on Regular; passes only with extra money |
| mec1 | stealth | W110 / W117 / L53 | alarm in every run; 2 min |
| usa2 | econ + timed assault | W1188 / L1257 / L627 | longest mission |
| chn2 | escort, commando | L209 / L205 / L195 | commandos die in all four runs |
| mec2 | 3-AI conquest | W652 / L518 / L409 | hardest 1-vs-2 in the campaign |
| chn3 | convoy, betrayal | W236 / W282 / L108 | 4.7 min |
| usa3 | assault, defectors | W186 / W415 / W623 | scales sanely with difficulty |
| mec3 | economy race | W424 / L601 / L459 | |
| usa4 | air race | W274 / W253 / L320 (race lost) | 4.2 min |
| chn4 | siege, flood | W226 / W227 / L801 | 3.8 min |
| mec4 | train | W474 / W474 / W477 | identical on every difficulty |
| chn5 | 3-phase finale | L1516 / L1160 / L992 | bot cannot finish; assist also loses |
| usa5 | night defence | timeout / L605 / L931 | |
| mec5 | infiltration+landing | L615 / L951 / L466 (assist W458) | |
| red1 | grand finale | W402 / W455 / L645 | 7.6 min |

Idle (no orders) never wins any mission: cheese-safe on that axis.

---

## P1 — breaks missions or hollows out the story

### 1. Tagged-unit `reach` objectives soft-lock when the tagged unit dies
- `reach(x, z, rad, tag)` only ever returns `done` (`src/campaign/mission.ts:275-277`); with a tag it never fails when the tag is empty. Affected primaries: chn5 "free Bao" (`reach(prison, 12, 'cmdo')`, `fromDesign.ts:44`), chn3 "Break out: get the Red Dragon to the north road" (`story.ts:1161`, tag `hero`), red1 "Hero strike team: reach the sea-cave vault" (`story.ts:1476`, tag `hero`).
- Probe: kill the `cmdo` team in chn5 → 600 s later all goals still `active`, 10 units alive, no result. Same for red1 with the tagged hero dead and batteries down (`st = done,done,active,...`, `result = undefined`). A hero retrained at the HQ is untagged, so it does not help. chn3 is not a hard lock but unwinnable until the AI wipes the army (lost at +600 s).
- Fix: in `reach`, `if (tag && r.total(tag) && !r.live(tag).length) return 'failed'` (one line fixes all three). Better for red1/chn5: make the tag follow the role (`isHero(u.kind)` for the pick faction; spawn 2 replacement commandos once, at cost) so a loss hurts but is recoverable.

### 2. The Halo branch is effectively unobtainable, so most of its payoff is dead content
- `usa2` spawns the downed pilot at 360 s as a lone squad at (226,214) with an enemy wave of 3 squads sent at it (`missions.ts:154`). Probe: pilot has 110 hp and is dead 15 s after spawn (`t366 110/110, t371 60/110, t376 dead`). The player's army is ~180 units away at that stage (30+ s). `escort`'s 180 s timer (`missions.ts:142`) is irrelevant: the unit does not live long enough to be escorted.
- `haloRescued` gates usa4 (Halo flight, objective), usa5 (dawn drop, objective), red1 (2 helis), plus the Okafor lines in usa4/usa5/red1 (her only beats after Act II).
- Fix: spawn the pilot with `inv = true` until a player unit is within ~40 units, delay the wave until then, add a map marker and a camera cut; or give the player a free Ranger fire-team beside her. Keep the 180 s clock.

### 3. Braided order is a hard linear lock; a player stuck on one faction cannot play the others
- `progress.ts:31`: mission *i* needs *i-1* done (only red1 has `requires`). usa1 → chn1 → mec1 → usa2 → ... means one frustrating mission (chn2, mec2) blocks the other two factions' next missions. The bible lists this as open question 2 and never resolves it.
- Fix: act gating instead of strict chain. Unlock mission *m* when its own thread predecessor is done **and** at least two of the three missions of the previous act are done (or all of them for acts 5-6). Keeps spoiler order for most players, allows skipping a stuck faction once. Side offers already key off `after`/`next`, so they stay valid.

### 4. Endings and branches are invisible and gated on optional, cross-thread bonuses
- `STORY.endings` (`story.ts:1491-1495`): Sunrise = `cellTracked` (mec4 secondary) AND `brigadeSpared` (usa3 bonus, 30-kill cap against a Hard AI that attacks from 180 s) AND `civiliansOut` (a side mission). Three Keys = `allyStood` (mec2 bonus) AND `magpieSaved` AND `jointNet` (both side missions). Sunrise is tested first, so a perfect player never sees Three Keys.
- The decision is never presented, red1 plays identically in all branches, and the endings are 3 spoken lines each (`story.ts:469-477`). Most players land on the default "Ashes" without knowing a branch existed. Choice is by accident of bonus objectives, not by dilemma.
- Fix: one explicit beat in red1 (after `holdVault`): a three-way radial or three paused-cutscene choices (destroy / share / give to one faction), with flags only *biasing* the options (e.g. `cellTracked` unlocks "wire into the grid"). Each ending gets a distinct 10-20 s epilogue with the hero lines already written.

---

## P2 — design and balance

### 5. usa4/chn4 "race" is a hidden-timer defeat, and the story flags it feeds are always true
- `race` returns `failed` the moment the rival owns the point (`features2.ts:15-18`); a failed primary is an instant loss (`mission.ts:109-116`). Lan's push starts at 150 s (`fromDesign.ts:74`). Result: Veteran usa4 lost at 320 s (`Failed: Take the dam control house before the Chinese do`), no warning, no ETA.
- `damWest` / `damEast` (`story.ts:1243,1282`) are set on `objective:2:done`, and a win requires it, so they are constants. The `objective:2:failed` lines (`story.ts:329,348`) can only play as a defeat sting, while their text ("Hold position. Do not engage") describes continuing.
- The story promises a *meeting at the doorway* regardless; the mechanic makes each side a pass/fail footrace, and the player plays both sides and "wins" both.
- Fix: make the race a *contest*: whoever holds the house for 20 s with units adjacent triggers the doorway cutscene; the loser's units stand down (`flip` rival to ally via `flips`). Show a rival-ETA banner at 60 s ahead. Make `damWest/damEast` mean "arrived first" (secondary) and let them vary the cutscene.

### 6. Difficulty curve is inverted: the hardest, longest missions are Act II; the closing acts are short and light
- By the harness: Act II (usa2 20 min, chn2 unwinnable for the bot, mec2 loses on Regular) vs Act IV (usa4/chn4 ~4 min, mec4 8 min) and red1 7.6 min for a bot that cannot sneak. The grand finale has the same shape as red1's own design (reach, hold, hqDown) with Lantern AIs on `hard` but two allies doing half the work.
- mec4 takes 474-477 s on all three difficulties because the train clock dominates; difficulty does nothing there.
- Fix: add escalation to red1 (a counter-attack at `holdVault` 60 s, a second Lantern wave from the sea, the storm timed over the hold), give usa4/chn4 a second phase after the doorway (Gao's fortress at the dam toe is already placed in the map, `places.gaoFort`), and give mec4 a difficulty-sensitive element (escort cars repair, lifter earlier).

### 7. Commando/stealth segments end the mission after a long macro phase, with no fallback
- chn2: `sabotage('radar','cmdo')` (`mission.ts:282`) fails when the 5-unit team dies, which ends the mission after the escort, the 90 s hold and base building. The harness loses chn2 at ~205 s in all four runs ("Failed: Commandos: destroy the island radar"); the alarm wave goes straight at the commandos (`missions.ts:170`).
- Nothing lets the player kill the radar with their own army (the radar has no objective path except charges by the team).
- Fix: make the radar `destroy('radar')` by any means; keep charges as a fast route; alarm brings the garrison to the radar instead of onto the commandos, and a failed team triggers one drop of replacement commandos at the start tile (cost money). That also gives the stealth-vs-brute-force choice (see 4.3).

### 8. The one big twist (Su's "betrayal was loyalty") is never said out loud
- Design text: "Su meant to hand the cell to Bao so he could destroy it" (`story.ts:1141`). Lines: only "It is going where nobody can sell it" (chn3 `event:auntie`). The convoy even drives to Gao's highland gate, not to Bao. Su commands a whole army ("Red Lotus ally", `missions.ts:205`) with no set-up between chn2 (she "leaves the frequency", 8 JUL) and mec2 (30 JUL), and the mec2 climax, Su taking the cell from Phantom, is *dialogue only* (`story.ts:258-259`, doc §10.6).
- Fix: three lines. chn3 intro: Su states the plan ("Bao can burn it. Nobody else can be trusted with the key."). chn3 gate: Lan or Zhao connects it ("She was bringing it to the Doctor."). mec2: spawn a visible Su unit and run the handoff as a short cutscene (the `handover`/`defect` feature already moves ownership).

### 9. Timeline and beat contradictions
- chn5 (20 SEP) ends on "Colonel Callaway, it seems, has news" (`story.ts:392`), but the news (Voss gives up Marrow Rock) is usa5 on 24 SEP (`story.ts:1375`), and mec5 on 2 OCT "A rock in the Grey Sea. I cannot take it alone" is a third reveal of the same location. usa5 (Voss) and mec5 (the yacht) each "discover" Marrow Rock and chn5 pre-announces it.
- mec5's yacht beat triggers at `objective:4:reveal + 120 s` (`fromDesign.ts:218`); an efficient win beats it (the harness win, assist, fired no `event:yacht`). The Lantern's escape is then only implied by the win lines.
- chn1's "The bunkers were not raised in time. Hold with what you have." (`story.ts:137`) plays on a primary failure that ends the mission immediately (`mission.ts:109-116`).
- Fix: reorder so one finale owns the reveal (usa5), and have chn5/mec5 *react* to it; start the yacht on objective 3 done (batteries), not 4 reveal; change the chn1 line or make the bunker timer non-fatal (reduce wave delay bonus instead).

### 10. Villain and mid-game antagonists are under-exposed
- Counts in `story.ts`: Lantern 10 lines over 16 missions, Gao 5, Voss 6. "Silas Marrow" appears only in the speaker table (`story.ts:57`); the name is never spoken; the island is named after him and nobody says why. In red1 he gets 3 lines before dying off-screen to a destroyed building.
- Gao's betrayal (chn3), snatch of Bao (chn4), and boss fight (chn5) hang on 5 lines. Voss defects in Act II by report only.
- Fix: a recurring device, "Lot <n>" intercept in the lose/win outro of every mission (1 line each, 16 lines): he describes what the previous battle fetched. In red1, a paused two-shot cutscene at the vault with the three heroes and Marrow (6-8 lines) replaces the single `objective:3:reveal` line. Give Gao a scene with Lan before chn5, and let Voss speak in usa4.

### 11. Side-mission `bounds` were inert (HEAD): every side op played on the full map
- All 17 side missions carry `bounds` ("camera + orders clamp here", `story.ts:1559`), and nothing outside `story.ts` consumed it at HEAD (`git grep bounds HEAD -- src` finds none), so stealth/short-clock sides could be walked around, and the minimap/camera show the full map. The working tree now clamps unit orders only (not camera or minimap).
- Fix: clamp `Stage.target`, minimap crop, and orders to the rect; fog the outside; use it as the "small start" tool (see 4.1).

### 12. No persistence of anything the player builds: heroes reset every mission
- Heroes (Anvil, Zhao, Phantom) appear in 11 of 16 missions as a "Keep X alive" secondary that gates nothing; rank is reset each mission (`heroStartRank` only from one side mission). Compare WC3/StarCraft/Generals: a named unit that gains rank over the campaign is the glue.
- Fix: store `heroRank` in `bf.campaign` on win (`MissionInfo.earned` already carries flags), apply with `fx.heroStartRank`. Engine path exists (`side.ts` `applyEffects`).

### 13. Objective formula is repetitive; bonuses are often trivial or unexplained
- `hqDown` is a primary in 9 of 16 missions (the last one in 8); a timed hold/survive appears in 7 (chn1, chn2, mec2, usa5, chn5, red1, mec5); "Keep the hero alive" in 11; "Destroy 40 units" twice.
- Bonuses: usa1 "Win within 20:00" is met by a 3.6 min bot win; usa4 shows "Hold fire on General Lan's army 0/0" (restraint with a limit of 0 prints `0/0`); chn3 bonus `protect('convoy')` is a binary fail on the first truck.
- Fix: replace three of the hqDown finales with distinct ends (capture alive, extract, hold a gate against a final wave: usa5/chn5 already half-way there); bonus objectives that teach a mechanic (usa1: "garrison a building", "use Battle Cry"); print "no kills yet" instead of `0/0`.

### 14. Map and biome variety is narrower than the mission variety
- Overview shots (`.qa/campaign-sonnet/minimaps.png`): 10 of 15 maps are the same temperate palette (forest + brown farmhouses: usa1, chn1, usa2, chn2, usa3, usa4, chn5, usa5, mec5, red1); 5 desert; 0 urban even though `urban` is a supported biome and Iron City exists; no snow, rain, jungle or night-urban. The hamlet/forest clutter is the same set everywhere.
- Maps that do not read well from the camera: usa2 (plateau cliff is a dark ring under forest, `usa2-overview.png`), mec3 (the "white salt lake" is the same beige as the desert around it, `mec3-overview.png`), mec4 (rail embankment looks like a road; gorge bridges are brown slashes, `mec4-overview.png`).
- Fix: one urban mission (usa3 Port Merrow is half-way there: add a street grid as in the Iron City generator), one snow or rain map via palette + `weather`, salt-lake albedo (`paved` is 0.16 only), visible rails/sleepers on the Iron Line, cliff walls rendered as a distinct rock material on plateau maps.

### 15. Scale and tension: distances are short, and the train crawls
- Squad 5.5 u/s, tank 4.2 u/s (`config.ts:70-72`). usa1 base→camp 192 units = 35 s; Kharsa Flats convoy road ≈ 420 units = 75 s of uninterrupted driving for a mission billed as a desert crossing (`chn3` bot win at 4.7 min). Campaign maps stop at 400 while skirmish has 576/600/640 (Broken Plain 640 is not used).
- The Night Train moves at `speed: 1` (`fromDesign.ts:157`, the doc says 4, `story.ts:1336`): slower than any unit including howitzers. With a path of ≈495 units it takes ~495 s, which lines up with the 600 s limit but not with the fiction: you can walk beside an "express".
- Fix: train speed 2.5 plus two scheduled stops (stations) or a longer path; larger map for convoy/desert crossings (use a 480-560 plain), put more waypoint fights on the road.

---

## P3 — polish and risks

### 16. usa3 clarity: three targets, one marker; bonus feasibility unconfirmed
- Objective "Neutralize the three Brigade officers" has a single `at: [210,230]` (`story.ts:1194`); officers A (140,150) and C (300,200) are never marked. Hints only on idle.
- `restraint(30)` against a Hard AI that wakes at 180 s: `objective:4:done` never fired in any bot win, so `brigadeSpared` (and the Sunrise ending) has no confirmed path. Fix: mark each jeep when seen; show the kill counter; count only units that were not defending the player's base.

### 17. usa5 climax is a footrace to an empty edge
- Probe: after the camp falls Voss's jeep reaches (315,160) in 15 s and idles; the tank volley then simply bleeds it down (`900 → 746` in 20 s). "Voss is running for the east road" has no pursuit, no escort, no clock. The `captureUnit` rule also *fails the primary* if an AoE kills him (`features2.ts:49`).
- Fix: route him through the bridge with an armoured escort and a 90 s clock (`escapes` feature already supports a path), make AoE damage clamp at 1 hp so the capture can't be lost to splash.

### 18. Goal counters count starting units
- usa1 "Field 6 Ranger squads" counts the two starting squads (`infantry(6)`, `missions.ts:38`); usa2 "Field 4 Main Battle Tanks" counts the free tank (`army(4,['tank'])`, `missions.ts:138`, setup `army0` gives one). The tutorial goal completes 1-2 units early. Fix: count produced units only (diff against r.s.mem at reveal).

### 19. Voice is speechSynthesis only; trigger-on-sight beats can be skipped
- `public/voice/` is empty; every line is TTS. The emotional beats (Su "tell the General I kept my word", the doorway exchange) lose most of their weight. `event:rival` (the Lan/Callaway radio exchange that anchors the mirrored pair) never fired in the usa4 and chn4 harness wins; it fires on first sight, so a fast push misses it (bot logs: "never fired: event:rival").
- Fix: record or generate the ~20 key lines first (list in `docs/voice-script.md`), and trigger `rival` by time as well as sight.

### 20. mec1 stealth is easy to solve, hard to tolerate
- Snipers outrange patrols (58 vs 34, `config.ts:78`, `missions.ts:98`), so the loop "kill watcher from afar, move" works; the harness clears the whole route in ~2 min on Recruit/Regular yet loses in 53 s on Veteran (alert tolerance 0.75 plus `onAlarm` wave). Extraction timer is generous (221 units ≈ 55 s of a 240 s limit).
- Fix: add one watcher the sniper cannot see from outside its cone (tower on a ridge), and make the 240 s limit tighter or conditional on carrying wounded units.

### 21. `protect('hero')` secondaries hide a real interaction
- In base missions the hero can be retrained (Shift+H) but the replacement is untagged, so `protect` stays failed and carry-over flags (`dragonLived`) stay false for ever. Fix: tag the new hero on spawn or count any hero of the right kind.

### 22. Nits
- Plot: "Second prototype" (chn1) vs "the cell" (rest of the story) vs "package" (many lines): pick one object and show it once on screen (cutscene prop).
- usa1's "turn" says the US marches on Iron Gate (`story.ts:1110`), but usa2 goes to the Hollow Plateau; Iron Gate belongs to Voss.
- `sm_threeflags` is `faction: 'pick'`, but `sideDef` plays it as `aegis` (`side.ts:105`).
- Mission HUD shows `0/0` for guard-type bonuses whose denominators are zero until the train/escort exists (mec4 `Destroy all four escort cars 0/0`).

---

## 4. Concrete extension ideas, mapped to the engine

What already exists (HEAD): `features` = flood, weather (vision), dawn (forced day cycle), power-gated turret lines, trains with branch/stops, flips (team change), handover/defect (owner change), escapes (shielded path flight), switches, caravans, corridor; `Run.once/every/cam/blow/drop/wave/charges/place(owner −1)`; `forCamp(camp)` re-specialises a mission from carry-over flags (`others[].when`, `objectives[].when`); `Effects` = timed drops/reinforcements/reveal/heroStartRank/pointOwned/objectiveSkipped; cutscene shots with `zoom/zoomTo/pan`; fog `reveals`.

| # | Idea | Fits? | How |
|---|---|---|---|
| 4.1 | Small start, then zoom-out | **Yes, small.** | `play.rect` + `grow` (working tree has the unit clamp). Missing: clamp `Stage.target` and crop the minimap to the rect, and a `beat` cutscene on grow with `zoom → zoomTo` (supported) plus the existing fog `reveals`. Use in usa1 (start on the home bank; bridge clear opens the valley: teaches the camera in 2 steps), mec1 (start in the canyon mouth), chn5 (prison ledge → lab → whole arsenal). ~½ day. |
| 4.2 | Scripted events | **Yes, already the idiom.** | `r.once/every` + `cam` + `blow`. Make it data: `features.events: {on: On, do: ('cam'|'say'|'wave'|'drop'|'blow'|'flood'|'flip')[]}` (the `When` helper in `features.ts:41` already resolves times, triggers and delays). Candidates: usa2 "dam burst" flooding the south road at 8 min; chn1 rock-slide closing the pass for 40 s; usa3 control-tower blackout; red1 tide in the sea-cave (hero window). |
| 4.3 | Stealth-vs-brute-force choice | **Yes, small.** | Engine has `stealth` meter, `onAlarm` and `noAlarm` bonus. Make the objective any-means (`destroy`, not `sabotage`) and give the *loud* route a real tool (army across the south causeway in chn2; a land route in mec5). The alarm costs time, not the mission (garrison hits the radar, not the commandos). Persist the outcome as `radarQuiet / radarLoud`, read in the next mission (`aaBlind` in usa4 is the same pattern). |
| 4.4 | Recurring paratrooper / air-strike support | **Yes, medium for player-called, small for timed.** | Timed (working tree `features.support`) exists. Player-called: add `paradrop` and `strike` to `config.powers` and `World.usePower` (it already handles barrage/carpet/repair/frenzy/reveal; `Run.drop` is the spawn+incoming marker), grant charges by flag (`haloFueled`, `gunsSpotted`, `jointNet`), and show them in the powers dock. Narrative fit: "Halo flight" and "Brigade volunteers" become literal call-ins. |
| 4.5 | Mid-mission side / viewpoint switch | **Partly.** | A true seat swap is large (`ctx.me`, `w.players[0].team` used for fog and `reveals`, faction palette, `allowed` tech). The cheap version already works: `handOver()` gives a tagged group to the player, `Run.cam` cuts there, `objectives[].when` swaps goals. Use it at chn3's betrayal (take command of Su's loyalists to hold the gate while Zhao breaks out), mec2's Su handoff, and red1's vault (player controls the three heroes as a group while the AI runs the beaches). Reserve the real swap for a skirmish-style "defender's night" if wanted. |
| 4.6 | Maps that change from earlier outcomes | **Yes, mostly runtime.** | `MapDef.sculpt` is flag-blind (static, seed-determined), but everything after load is mutable: `blow`, `terrain.waterLevel`, `place(…, −1)` for neutral ruins/walls, `forCamp` for different `others`/objectives/features. Pattern: persist small terrain edits (`blow`: x, z, r) and neutral buildings as flags and replay them in `setup`. Concrete: usa4 ↔ chn4 (same map, same seed): replay the first mission's craters and wrecked AA nests in the second; `civiliansLost` (sm_longwalk) → burned village at mec1's south; `relayCut` → radar towers missing in chn1; `paymasterDown` → open gate in mec2's Voss base; `bridgeCut` (working tree) → usa5 starts with the bridge down. Cheap variants by map id (`m_heights_burnt`) need `mapOr()`/`getMap()` to take flags. |

Ranking by value/cost: 4.3, 4.1, 4.6 (runtime), 4.4 (timed first), 4.2, 4.5 (cheap version), 4.5 (true swap).

---

## Verified fine
- No mission can be won with zero input (harness idle column: no WON!); chn1/chn2/usa2/mec2/chn4/usa4/usa5/mec4/chn5 even lose.
- Objective chains reveal, mark and clear correctly in the harness wins (every primary chain completed on each winning run); carry-over flag plumbing (`setsFlags`, `FLAG_ON`, `campCtx`) is coherent by code reading (not exercised end to end in a browser).
- All 15 campaign maps load, render and show the fog/reveal system with 0 console errors, and the scripted player reached every objective on at least one difficulty in 13 of 16 missions (not chn2, chn5, usa5).
- 16 distinct mission shapes (tutorial build-up, defence timer, stealth, timed armour, escort/infiltration, 3-AI conquest, convoy+betrayal, defect-by-officer, economy race, air race, flood siege, train interception, 3-phase finale, night tower defence, infiltration+landing, joint assault); the Wending Dam mirror pair (same map, seed, flood clock, two outros) is the best idea in the campaign.
- Both mec4 solutions (blow a bridge or throw the junction switch) are implemented and win (harness mec4 wins on every difficulty).
- Difficulty scaling is honest in usa3 (186 → 415 → 623 s) and in hard waves/alert tolerance; side-mission effects apply to `next` only.
- Writing: distinct voices (Callaway's dry staff-officer, Auntie's sarcasm, Zhao's theatre), running gags with payoff (the coffee line in usa3/usa5/red1, the goat in chn1/sm_goatpath, the paper lantern), `when` variants for every flag so unearned flags still read cleanly; Ashes ending guarantees a closer.
- Scripted hazards (flood clock shared by usa4/chn4, forced dawn, power-gated turret lines, sandstorm) ran without errors in the harness; no stuck states found beyond items 1 and 17.
