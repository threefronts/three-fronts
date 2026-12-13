# Three Fronts — Campaign Story Bible

Source of truth for all narrative data: `src/campaign/story.ts` (typed and serialisable, no engine logic). This document explains it. The flat voice table is `docs/voice-script.md`, generated from `ALL_LINES`.

All operations, characters and places are invented. The three playable factions are the game's existing ones. Every faction gets human, sympathetic characters plus a home-grown villain. The real antagonist is a stateless arms broker, the Lantern Syndicate. Tone: a gritty-but-human war drama in the style of Generals, with radio banter and gallows humour.

---

## 1. Structure

**One braided campaign, three faction threads, one joint finale.** There are 16 main missions in date order (`ORDER`). Each faction has a five-mission thread (`STORY.campaigns`), and the world map can filter by thread. The existing linear unlock in `progress.ts` (mission *i* unlocks when *i‑1* is done) works unchanged once `MISSIONS` follows `ORDER`. The joint finale `red1` comes last, after all three faction finales. Its `requires: ['usa5','chn5','mec5']` lets the world map show it as a cross-campaign unlock.

| # | id | Date | Thread | Title | Shape | Act |
|---|---|---|---|---|---|---|
| 1 | usa1 | 04 MAY | USA | First Light | tutorial build-up → bridge assault | I Sparks |
| 2 | chn1 | 19 MAY | CHN | Iron Gate | fortify + survive timer | I |
| 3 | mec1 | 02 JUN | MEC | Sand Ghosts | no-base stealth sabotage + extraction | I |
| 4 | usa2 | 21 JUN | USA | Iron Rain | economy → timed armoured assault | II The Auction |
| 5 | chn2 | 08 JUL | CHN | Dragon's Reach | escort + hold → commando infiltration | II |
| 6 | mec2 | 30 JUL | MEC | Black Market | allied conquest, market economy | II |
| 7 | chn3 | 06 AUG | CHN | Homecoming | mobile convoy escort → betrayal → fighting retreat | III Fault Lines |
| 8 | usa3 | 14 AUG | USA | Clean Hands | base assault where officer kills convert enemy groups (restraint bonus) | III |
| 9 | mec3 | 22 AUG | MEC | Salt Road | economy race: markets, caravans, earn $20k | III |
| 10 | usa4 | 03 SEP | USA | High Water | no-base airmobile raid → three-way race (mirror of chn4) | IV High Water |
| 11 | chn4 | 03 SEP | CHN | The Floodgates | artillery siege under a periodic flood hazard → race (mirror of usa4) | IV |
| 12 | mec4 | 12 SEP | MEC | Night Train | moving-target interception (bridge or switch) → boarding rescue | IV |
| 13 | chn5 | 20 SEP | CHN | Dragon's Heart | **finale:** commando rescue → lab defence → hero assault | V Last Lights |
| 14 | usa5 | 24 SEP | USA | Last Light | **finale:** night tower defence on a power grid → dawn counter-attack → capture alive | V |
| 15 | mec5 | 02 OCT | MEC | The Lighthouse | **finale:** two-hero infiltration → amphibious base assault | V |
| 16 | red1 | 18 OCT | Joint | Red Cell | **grand finale:** pick a faction, two AI allies, three beaches | VI |

**Interlocks**
- **The same battle from both sides.** `usa4`/`chn4` are both the Battle of Wending Dam on one map (`m_wending`, same seed) at the same hour. The US comes from the west by air and China from the east by siege, each racing the other to the control house. Both outros play the same meeting at gunpoint with the camera on opposite sides of the doorway (`vo.usa4.014/015` mirror `vo.chn4.014/015`).
- **One betrayal seen from two angles.** In `mec2`, Su takes the cell from Phantom, and the Coalition sees a traitor. In `chn3`, China sees her loyalty: she was bringing it home for Bao to destroy, and Gao is the real betrayer.
- **An ally in one thread is an enemy in another.** Su is a Coalition ally in mec2, a Chinese officer in chn3, and a rescued prisoner in mec4. Auntie's raiders are the enemy in chn3, and Lan's army is a rival third party in usa4.
- **Information asymmetry.** In mec3 the Coalition learns that the dam is a decoy and the cell is leaving on the night train. The US and China don't know this when they fight usa4 and chn4.
- **Cross-thread consequences.** Side missions and bonus objectives set carry-over flags that later missions in other threads read (§6).

## 2. Premise

Dr. Bao Tingjun's team built the **Red Cell**, a suitcase-sized power cell that can run a heavy tank for a year. **Silas Marrow**, called "the Auctioneer", runs the **Lantern Syndicate**, a stateless broker that leaves a paper lantern as its calling card. He arranges for the cell to vanish in transit. Then he sells the *same rumour* to all three armies: the cell is in *your enemy's* depot. Every battle in Acts I–II is bought and paid for. Each side slowly finds lantern marks and pieces the con together. Each also has an insider who has gone over to the Lantern: **Gen. Voss** (US) and **Col. Gao** (China). The Coalition was the Lantern's paid arsonist in mec1. By the end, the three commanders who were set against each other (Callaway, Lan and Nadira, "Auntie") land together on the Lantern's last rock.

**Acts** (see `STORY.acts`)
1. **Sparks** (usa1, chn1, mec1). Forged paperwork points the armies at each other, and the first lanterns turn up.
2. **The Auction** (usa2, chn2, mec2). The convoy is chased across the map. Voss defects. The Coalition breaks up the auction, then loses the cell to Su.
3. **Fault Lines** (chn3, usa3, mec3). Every faction turns on its own. Gao arrests Su, Callaway hunts Voss, and Auntie buys the guest list.
4. **High Water** (usa4, chn4, mec4). The dam is fought from both banks, and Lan and Callaway agree a ceasefire. The Coalition stops the train and frees Su.
5. **Last Lights** (chn5, usa5, mec5). The faction finales, each closing on a short epilogue (`ending:epi_*`).
6. **Red Cell** (red1). The joint landing. The ending depends on choices made across all three campaigns.

**Endings** (`STORY.endings`; the first match wins)
- **Sunrise**: `cellTracked` + `brigadeSpared` + `civiliansOut`, the mercy path. The cell is wired into the Old Quarter grid under joint guard.
- **Three Keys**: `allyStood` + `magpieSaved` + `jointNet`, the trust path. The cell is sealed with three keys, one each for Callaway, Lan and Nadira.
- **Ashes**: the default. The cell is buried in concrete, the buyers escape, and everyone claims victory.

## 3. Characters

Voice data lives in `SPEAKERS`: pitch and rate for speechSynthesis, an accent hint, and a `ttsPrompt` for AI voice generation. Accent hints are deliberately light. Characters speak plain English, and the text never phonetically spells out an accent.

### United States ("Overwatch")
- **Col. Ruth Callaway** (`callaway`), theatre commander and callsign "Overwatch". She is a fifty-something staff officer who would rather be right than liked. Her humour is dry enough to start fires. Voss's betrayal hits her hard because she vouched for him. She is the one who makes an off-the-record call to a Coalition commander. *Voice:* low warm alto, unhurried, every line sounds like the third time she's said it.
- **Lt. Dex Moreno** (`moreno`), Ranger platoon leader. He jokes on the radio because the alternative is shaking. He finds every crate, every empty vault and every paper lantern, and he gets increasingly tired of finding them. *Voice:* young, fast, breathless, cracks a joke a beat before the danger.
- **Capt. Imani "Halo" Okafor** (`okafor`), attack-helicopter flight lead. She is shot down in usa2, and whether you go back for her echoes through usa4, usa5 and red1 (`haloRescued`). *Voice:* crisp, cool, smiling through the cockpit noise.
- **Sgt. Wes "Anvil" Brandt** (`anvil`), Titan Prototype pilot and US hero. He's a huge, quiet man from a farm town who trained half of Voss's brigade, and he wants them to come home alive (usa3). *Voice:* gravel and slow, every word set down like a wrench.
- **Brig. Gen. Harlan Voss** (`voss`), commander of 2nd Brigade. He's reasonable, charming and convinced that a man who sells the war is just being honest about it. He defects to the Lantern in Act II and is captured in usa5. *Voice:* polished baritone, never raises it.

### China ("The Iron Gate")
- **Gen. Lan Qiuyue** (`lan`), front commander. She is an old soldier who believes that duty runs downward to her soldiers as well as upward. She refuses to let Su be sacrificed, and she ends up fighting her own side (chn5) and shaking hands with an American (usa4/chn4). *Voice:* formal, measured, steel under courtesy.
- **Dr. Bao Tingjun** (`bao`), chief engineer and father of the Red Cell. He is nervous and brilliant, apologises to machines, and is terrified of what he built. He burns its schematics in chn5. *Voice:* quick and fussy, with self-deprecating jokes.
- **Capt. Zhao Ren** (`zhao`), commander of the Red Dragon heavy tank and the Chinese hero. He is theatrical and loud, and loyal to the point of folly. *Voice:* booming, delighted with himself.
- **Maj. Su Lian, "Red Lotus"** (`su`), signals officer. She is the first to spot the lantern cipher (chn1). She goes rogue to stop the auction (mec2), takes the cell "for safekeeping", is arrested by Gao (chn3), sold onto the Lantern's train, rescued by the woman she robbed (mec4), and repays her in mec5. *Voice:* precise, quiet, sardonic.
- **Col. Gao Ming** (`gao`), Loyalist Army commander. He is rule-bound and cold, and believes the state is best served by selling the cell back to itself at a profit. He is defeated in chn5. *Voice:* flat, cold, unhurried.

### Middle East Coalition ("Sand Ghosts")
- **Cmdr. Nadira Qassem, "Auntie"** (`nadira`). She mothers her fighters and lies to her suppliers. She takes the Lantern's money in mec1 and regrets it for the rest of the war. She is the one who forgives Su and makes the call that brings three armies together. *Voice:* warm and raspy, sarcasm as a love language.
- **Kamran "Phantom" Vell** (`phantom`), Phantom Commander and the Coalition hero. He is a former teacher who now walks where the moon doesn't. He taught Rafi to shoot, and Rafi's mother taught him. *Voice:* near-whisper, poetic, never in a hurry.
- **Rafi "Little Hawk" Qassem** (`rafi`), scout and Nadira's nephew. He is nineteen and over-eager, and goes from comic relief to the man who knows the tunnels (sm_tunnels, mec4). *Voice:* excitable, his voice cracks.

### Neutral
- **Magpie** (`magpie`), a freelance fixer who sells information to everyone, gender-neutral and of no fixed accent. Magpie makes first contact through the farm dead drop (usa1), sells Auntie the fire (mec1), and is hunted by the Lantern (sm_magpie). If saved, Magpie becomes the Coalition's informant network (the `reveal` power). *Voice:* fast-talking and amused, a salesman to the end.
- **Silas Marrow, "the Auctioneer"** (`lantern`), the Lantern Syndicate's broker. He is cultured and courteous, and he treats war as a sale with lots. He is heard only through intercepts and broadcasts until red1. *Voice:* velvet, amused, like an auction-house host.
- **"Jackal"** (`jackal`), the hired insurgent cell leader in usa1. He is paid to guard a decoy, and he panics when tanks show up. *Voice:* cocky, then frantic.
- Radio chatter: `usradio`, `plaradio`, `lanradio` (Lantern contractors).

## 4. Missions

Missions 1–6 are already built in `missions.ts`. The story only adds voice, cutscenes and flags to them. Missions 7–16 carry a full `design` (`MissionDesign`: map brief, start forces, unlocks, sides, objective chain, scripted beats) for the engine devs to build. Objective indices in triggers (`objective:<i>:…`) match the order of `goals()` in `missions.ts`, or of `design.objectives` for new missions.

**usa1 First Light.** A green commander's first command. The Rangers take the bridge and rig from a hired cell and find a sealed crate. It is a decoy holding papers for "Iron Gate" and a paper lantern. The farm cache is Magpie's dead drop (`magpieContact`). *Change:* the war has a third party, and the US marches on Iron Gate.

**chn1 Iron Gate.** Lan buys Bao six minutes to evacuate the second prototype. Voss knows the schedule to the minute. Zhao asks for a goat path (if `ridgeScouted`, he already has one). Su spots the lantern cipher. *Change:* China knows it was sold out. *Flag:* `ridgeSilenced`.

**mec1 Sand Ghosts.** The Coalition is hired to burn the convoy's fuel. Phantom's team does it quietly, or not. The ledger shows three payments from one lantern. *Change:* Auntie realises she was "the match", and the stranded convoy heads for the plateau. *Flags:* `ghosts` (no alarm), `ledger`.

**usa2 Iron Rain.** The armoured fist arrives. Halo is shot down: go back for her (`haloRescued`) or not. The command post is empty because Voss took the convoy two days earlier. *Change:* Callaway stops trusting Brigade.

**chn2 Dragon's Reach.** The Red Dragon's debut. A causeway blows, unless `causewaySaved`. The vault holds the cell crated for the Old Quarter auction. Lan orders Su to stand down and Su leaves the frequency. *Flag:* `dragonLived`.

**mec2 Black Market.** The auction. Red Lotus fights beside the Coalition, Callaway makes an off-the-record call, and Voss and Gao bid with armies. Phantom holds the cell for one line, and then Su takes it. Auntie lets her go. *Flag:* `allyStood` (bonus).

**chn3 Homecoming.** Su's convoy crosses the Kharsa Flats with Auntie's raiders in pursuit. At the gate Gao arrests Su and seizes the cell. The mission turns from an escort into an escape. *Change:* China's enemy is inside.

**usa3 Clean Hands.** Arrest Voss at Port Merrow. Each officer killed brings a company over to your side, and a restraint bonus rewards sparing the Brigade (`brigadeSpared`). Voss flies off to "a meeting" at Wending Dam.

**mec3 Salt Road.** Auntie is broke, so she fights a trade war with markets, caravans and a toll fort to buy the Lantern's guest list from Magpie, or from "my cousin's cousin" if Magpie is dead. *Change:* only the Coalition knows the dam is a decoy. *Flag:* `guestList`.

**usa4 High Water / chn4 The Floodgates.** One battle seen twice. The US makes a no-base air assault from the west cliffs, and China runs an artillery siege from the east bank between floods. Lan's and Callaway's armies race each other to the control house, which turns out to be empty except for a paper lantern. They meet in the doorway and agree a ceasefire. In chn4 Gao's men snatch Bao in the confusion. *Flags:* `damWest`, `damEast`.

**mec4 Night Train.** Stop the train with a bridge or a switch, then board it. The Coalition frees Su, the prisoner who robbed them (`suFreed`). Plant a tracker on the vault car before it is airlifted (`cellTracked`).

**chn5 Dragon's Heart (China finale).** Lan fights her own side. Commandos free Bao, the lab holds while he burns the schematics, and the Red Dragon climbs to Gao's fortress (`baoSafe`, `gaoDefeated`). Epilogue `epi_chn`.

**usa5 Last Light (USA finale).** Back at Ashford, the valley from First Light. Voss attacks at night for the Titans. Hold the generators and turret lines until dawn, cross the old bridge, and take Voss alive (`vossCaptured`). Epilogue `epi_usa`.

**mec5 The Lighthouse (Coalition finale).** Phantom and Su open the sea gate and light the beacon, then Auntie's boats land and storm Corvo Point. The Lantern escapes to Marrow Rock, and Auntie makes the call. Epilogue `epi_mec`.

**red1 Red Cell (joint).** Pick a flag. The other two armies are AI allies on their own beaches. Silence the headland guns, send the three heroes into the sea-cave vault, then bring down the keep. The ending comes from §2.

## 5. Cutscenes

`CUTSCENES[missionId]` holds `Cutscene` entries of kind `intro`, `beat`, `outro-win` and `outro-lose`. Every mission has an intro, at least one in-mission beat, a win outro and a lose outro. That makes 73 in total.

```ts
Cutscene { id, mission, kind, trigger, letterbox, letterboxFade, fadeFromBlack?, fadeToBlack?, skippable: true, pauseSim, shots: Shot[] }
Shot { at: Where, dur, ease, zoom, zoomTo?, yaw, yawTo?, pitch?, pan?: Where, caption?, lines?: lineId[], shake?, ending? }
Where = placeName | { fx, fz }   // place from STORY.missions[].places (world units) or a 0..1 map fraction
```
- **Camera:** `zoom` is `stage.zoom` (visible world height; gameplay is 70). `yaw` and `pitch` are in degrees (gameplay is 45 / 38). `yawTo` and `zoomTo` animate across the shot. `pan` glides the target from `at` toward `pan`. Easing: `linear | in | out | inOut`. The last intro shot ends near the gameplay framing at the player HQ, so the hand-off is seamless.
- **Bars:** letterbox bars slide in over `letterboxFade` seconds and out again at the end.
- **Fades:** intros fade from black and outros fade to black.
- **Skipping:** Esc skips the whole cutscene. Restore the camera, drop the shot lines that haven't started, and keep the subtitles.
- **Pausing:** intros, outros and the two story-critical beats (chn3 betrayal, red1 vault) set `pauseSim: true`. All other beats run live and should be short (≤ 6 s).
- **Captions** are typed in the lower left (location and time stamp), in the same style as the briefing's `.wm-cap`.
- `lines` start in order at the beginning of the shot and queue. If they run longer than the shot, extend the shot rather than cutting the audio.
- `ending: true` (red1 only) queues the lines of the ending chosen by `STORY.endings`.
- Faction finale outros play the `epi_*` lines in their last shot.
- Run.cam() stays as the in-mission "jump" mechanism. A `beat` cutscene with a matching trigger replaces the plain jump.

## 6. Dialog and triggers

```ts
Line { id: 'vo.<mission|side|game|end>.<nnn>', mission, speaker, text, trigger, priority: 1|2|3, interrupt, mood, subtitle: true, when?: Cond[], delay?, repeat? }
```
- **Triggers:**
  - `intro`: played inside the intro cutscene.
  - `start`: at t≈2 s after the intro.
  - `objective:<i>:reveal|done|failed`.
  - `event:<key>`: fire this when `Run.once(key)` executes, or when a design beat with that key runs. Built-in keys for every mission: `alert50`, `alarm`, `heroLost`, `charges`.
  - `timer:<s>`.
  - `win` / `lose`: played inside the outro.
  - `idle-hint`: after about 90 s without player orders. Play once, at lowest priority.
  - `ending:<id>`.
  - `game:<event>`: regular game voice (§7).
- **`when`:** every condition must hold. A condition is a carry-over `Flag`, a run flag (`r.flags` key such as `alarm`), or `pick:<faction>` (red1). A `!` prefix negates it. Variants are separate lines with complementary `when`; for example `vo.chn2.010/011` (causeway blown) versus `012` (saved), or the mec1 win variants for alarm versus no alarm.
- **Priority and interrupt:** 3 jumps the queue, and `interrupt` cuts the current line (alarm, hero lost, critical failure). Priority 1 is dropped if anything else is playing.
- **Playback:** look for `public/voice/<id>.mp3` first. Otherwise fall back to `speechSynthesis` with the speaker's `pitch` and `rate`, plus the existing squelch. Always show the subtitle with the speaker's name.
- **Lines per mission:** 14–25 per main mission and 3–7 per side mission.
- **Banners:** the current `Run.say()` banners can stay as system text (objective complete and so on). Story lines are additional to them.

### Carry-over flags (`Flag`)
| Flag | Set by | Read by |
|---|---|---|
| magpieContact | usa1 farm (obj 5) | usa2 Magpie tip |
| ridgeSilenced | chn1 ridge guns (obj 3) | chn2 Zhao callback |
| ghosts / ledger | mec1 no-alarm bonus / win | mec2 Lantern callback |
| haloRescued | usa2 pilot (obj 5) | usa4 Halo flight, usa5 dawn, red1 support |
| dragonLived | chn2 hero alive | chn5 / red1 hero rank (optional), red1 line |
| allyStood | mec2 ally bonus | ending Three Keys |
| brigadeSpared | usa3 restraint bonus | red1 Brigade volunteers, ending Sunrise |
| guestList | mec3 win | (story) |
| damWest / damEast | usa4 / chn4 race won | (dialog variants, optional) |
| suFreed / cellTracked | mec4 obj 1 / obj 2 | chn5 Su line, red1 / mec5 reveal, ending Sunrise |
| baoSafe / gaoDefeated / vossCaptured / lanternRouted | finales | epilogues |
| relayCut, relayIntact, ridgeScouted, civiliansOut, civiliansLost, scoutsFreed, scoutsMoved, gunsSpotted, haloFueled, westShore, causewaySaved, saboteursCaught, magpieSaved, magpieDead, paymasterDown, fordsMarked, arsenalMapped, aaBlind, defectorSafe, tunnelsReady, codesStolen, jointNet | side missions | the `next` mission (§8) |

Store the flags in campaign progress, for example `{ done: string[], flags: Flag[], difficulty }` in `bf.campaign`.

## 7. Regular game voice (skirmish and campaign)

`GAME_LINES`: 483 lines with ids `vo.game.<faction>.<class>.<event>.<n>`, built from `GAME_POOLS`. Each faction has six unit classes (`UNIT_CLASS` maps UnitKind → class) with 4–5 variants each for `select`, `move`, `attack` and `underFire`. The hero class uses the hero's story voice (`HERO_SPEAKER`): Anvil, Zhao or Phantom. For builders and trucks, `attack` is the work-order acknowledgement (build, repair, haul). Each faction also has 16 announcer events with 4 variants each. To play one, pick a random variant and throttle per class and event (select/move about 0.7 s, underFire about 8 s per class, announcer as the existing SFX gaps).

| Game event | Source in the engine today |
|---|---|
| select / move / attack | `Input.ack(what)` (ui/input.ts). Use the class of the first selected own unit, or its majority class. |
| underFire | own unit `lastHit` within 0.5 s (same idea as `Sfx.ambient` base-hit). Throttle 8 s per class. |
| unitReady / heroReady / enemyHeroReady | `spawn` (owner me) / `heroReady` (owner me / hostile) |
| constructionComplete / marketBuilt | `built` (owner me). **Needs `type` added to the `built` event** to detect markets. |
| upgradeComplete | `upgrade` (owner me) |
| heroLost / unitLost | `heroLost` (owner me) / `death` (owner me, non-infantry; as the current `lost` cue) |
| baseUnderAttack | the existing own-building `lastHit` check in `Sfx.ambient` |
| powerIncoming | `incoming` (hostile owner) |
| powerReady | client side: a power's `cd` crosses 0 |
| lowFunds | a train or build order refused for money (the `ui_error` path) |
| newTech | mission start when `unlockList(m)` is not empty, or a tech building completes |
| pointCaptured / pointLost | `captured` (`team === mine` / a point previously ours) |
| promoted | `promote` (owner me) |

## 8. Side missions

`SIDE_MISSIONS` lists 17 compact scenarios, each with a `SideMission` spec covering map reuse, play-area `bounds`, start forces, enemy units, buildings, patrols, timed waves and `orders`, optional stealth, an `ObjectiveSpec[]` and a brief. A side mission is offered on the world map once every mission in `after` is won, and stays on offer until `next` is played. Each gap offers a short list (usually two), and the player can play any or none.
- **Faction:** a side mission is played as the faction of its `next` mission, so it is prep work for that operation.
- **Effects:** `onSuccess`, `onFail` and `onSkip` (`Effects`) apply to `next`.
- **Consequence lines:** `consequence.{success,fail,skip}` names the line that plays at the start of `next` and explains the effect.

| id | Gap | Played as | Map reuse | Objective | Success → next mission | Fail |
|---|---|---|---|---|---|---|
| sm_wire | usa1→chn1 | CHN | m_irongate north | sabotage 2 relay masts (6:00) | waves +40 s, `relayCut` | waves −15 s |
| sm_goatpath | usa1→chn1 | CHN | m_irongate west ridge | find path, capture ridge rig | rocket team on ridge, rig owned, `ridgeScouted` | — |
| sm_longwalk | chn1→mec1 | MEC | m_viper south | escort ≥2 refugee trucks | alert fills 25% slower, patrols revealed, `civiliansOut` | `civiliansLost` (grim line) |
| sm_littlehawk | chn1→mec1 | MEC | m_viper NW (stealth) | free Rafi's scouts | scouts objective pre-done, +3 squads, Phantom rank 1, `scoutsFreed` | +2 guards, `scoutsMoved` |
| sm_spotters | mec1→usa2 | USA | m_hollow below the cliffs | plant 3 beacons | plateau revealed, gun parks at 60% HP, `gunsSpotted` | gun timer −60 s |
| sm_halo | mec1→usa2 | USA | m_ashford | escort ≥2 fuel trucks | +$500, 2 gunships at 5:00, `haloFueled` | +1 enemy heli |
| sm_ferryman | usa2→chn2 | CHN | m_isles west shore | capture + hold rig 1:30 | west rig owned, +howitzer, $800 drop at 2:00, `westShore` | +1 enemy heli |
| sm_wetpowder | usa2→chn2 | CHN | m_isles south (stealth) | defuse 3 causeway charges | causeway not blown, `causewaySaved` | island awake from t=0, `saboteursCaught` |
| sm_magpie | chn2→mec2 | MEC | m_viper | rescue informant Magpie | Informants power, enemy bases revealed, `magpieSaved` | `magpieDead` |
| sm_paymaster | chn2→mec2 | MEC | m_quarter east road | intercept Voss's paymaster | US −$1500 and wakes 90 s later, +$600, `paymasterDown` | US +$500 |
| sm_dryfeet | chn3→chn4 | CHN | m_wending riverbed | mark 3 fords | riverbed revealed, flood damage halved, `fordsMarked` | — |
| sm_flightline | usa3→usa4 | USA | m_wending west cliffs (stealth) | destroy 3 radar masts | AA nests at 50% HP, `aaBlind` | — |
| sm_tunnels | mec3→mec4 | MEC | m_ironline | capture + hold tunnel junction 3:00 | 2 Tunnel Networks pre-built, `tunnelsReady` | — |
| sm_witness | usa4→usa5 | USA | m_merrow town | extract a Brigade defector | waves +30 s, routes pre-pinged, +4 volunteer squads, `defectorSafe` | — |
| sm_letters | chn4→chn5 | CHN | m_irongate pass | intercept a loyalist courier | prison area revealed, `arsenalMapped` | — |
| sm_lamplighter | mec4→mec5 | MEC | m_corvo village (stealth) | steal sea-gate codebook | sea gate revealed, `codesStolen` | sentries 20% twitchier |
| sm_threeflags | all finales→red1 | pick | m_isles island | take + hold relay islet 2:00 | allies answer pings instantly, `jointNet` (Three Keys) | — |

**Effects shape** (all optional): `flags`, `startMoney`, `bonusUnits`, `bonusBuildings`, `enemyStartPenalty` (remove n units or scale the HP of tagged things), `enemyExtra`, `enemyMoney`, `enemyWakeDelay` (per `others` index), `wavesDelayedBy` (added to every `r.every` start), `enemyAlertStart`, `revealArea` (place or circle), `extraUnlock`, `heroStartRank`, `supplyDrop`, `allyHelp` (timed player reinforcements), `alertTolerance` (multiplies difficulty), `timerSlack` (seconds added to timed objectives), `objectiveSkipped` (goal indices pre-done), `pointOwned`, `extraObjective`.

**ObjectiveSpec.pred** mirrors the `mission.ts` predicates. New ones:
- `reachAll`: visit every point.
- `escortN`: at least n of a tag arrive.
- `defuse`: the reverse of `charges`.
- `intercept`: destroy a tag before it arrives.
- `earn`: cumulative income.
- `race`: capture a point before `others[s]` does.
- `restraint`: kill at most n units of `others[s]`.
- `custom`: a mission-script key with arguments.

## 9. Difficulty (`DIFFICULTY`)

| | Recruit (easy) | Regular (normal) | Veteran (hard) |
|---|---|---|---|
| enemyHp / enemyDmg | 0.8 / 0.8 | 1 / 1 | 1.2 / 1.15 |
| enemyIncome | 0.75 | 1 | 1.25 |
| playerStartMoney | ×1.3 | ×1 | ×0.85 |
| waveSize (ceil, ≥1 if nonzero) | ×0.7 | ×1 | ×1.35 |
| alertTolerance (divides fill rate) | 1.5 | 1 | 0.75 |
| timerSlack (timed/within only) | ×1.3 | ×1 | ×0.85 |
| AI override (authored → effective) | easy→easy, medium→easy, hard→medium | identity | easy→medium, medium→hard, hard→hard |
| scoreMult | 0.75 | 1 | 1.5 |

Player-facing descriptions are in the data. Apply enemy multipliers to hostile players' `eff` (hp, dmg, income), `waveSize` inside `Run.wave`, `alertTolerance` in `Run.stealth`, `timerSlack` in `timed` and `within`, and the AI map in `missionSetup`. `survive` and `hold` durations don't change.

**Scoring and bonuses.**
- **Score:** 1000 per primary, 400 per secondary, 600 per bonus, a time factor (par = the `within` value or 20:00), and −5 per own unit lost. The total is multiplied by `scoreMult`.
- **Medals:** bronze for a win, silver for all secondaries, gold for all secondaries plus all bonuses on Regular or Veteran. Recruit caps at silver.
- **Bonuses are always optional** and never gate progress. Their carry-over flags still count on every difficulty, so story branches don't depend on difficulty.
- Changing difficulty between missions is allowed. Side missions use the campaign difficulty.

## 10. Recommended tweaks to existing missions (for the engine dev)

1. **Trigger plumbing.** `Run.once(key)` should also fire `event:<key>`. `reveal`, `eval` and stealth should fire `objective:<i>:<state>`, `event:alert50`, `event:alarm` and `event:charges` (first plant). A sim `heroLost` for an own unit should fire `event:heroLost`. Every `r.every(key)` tick should fire `event:<key>`; lines play once unless `repeat`.
2. **Order:** `MISSIONS` should follow `ORDER`. Add a `campaign` field for the world-map filter, and give new markers `design.location`.
3. **Unlock redistribution.** Everything is unlocked by mec2, so later missions have nothing new to offer. Move the following out of `chn2.unlock` into the new missions, as already listed in their `design.unlock`:
   - heroes and `nationalism` → chn3
   - `composite` and `carpet` → usa3
   - `convoys` and `reveal` → mec3

   Hero *spawns* via `giveHero` don't need an unlock.

   **Done (integration pass).** Every mission from Act III on brings something new, so the late threads still unlock toys (`allowOf` accumulates in braided order; base-less missions blank units/buildings until their script opens building, e.g. usa4 at the LZ):

   | mission | new | moved from |
   |---|---|---|
   | chn3 | heroes, Nationalism | chn2 |
   | usa3 | Composite Armor, Carpet Bomb | chn2 |
   | mec3 | Armored Convoys, Informants | chn2 |
   | usa4 | Attack Helicopter, Helipad | chn2 |
   | chn4 | Rangefinders | chn2 |
   | mec4 | Overdrive Engines | usa2 |
   | chn5 | Mass Production | chn2 |
   | usa5 | Advanced Optics | chn2 |
   | mec5 | Supply Drop Zone | chn2 |
   | red1 | Field Repair | usa2 |

   The world map shows all 16 operations; routes are drawn per faction thread, and red1 opens only when usa5, chn5 and mec5 are all won (`progress.unlocked` reads `Campaign.requires`). All 17 side missions are offered now that every `next` mission exists.
4. **usa2:** the pilot is Capt. Okafor, so change "bring him home" to "bring her home". Optionally, spawn the Titan with Anvil on the west road when the guns die (`r.once('titan', r.st[2]==='done', …)`); line `vo.usa2.018` and the beat are ready. Without it, the US player first meets Anvil in usa3.
5. **chn2:** if the `causewaySaved` flag is set, skip `r.blow(228,186,9)` in the `cmdo` beat (still drop the commandos). Add `sm_ferryman` effects (west rig owned, drop).
6. **mec2:** rename the `others[0]` side to "Voss's Brigade (rogue)" for story consistency. The outro now ends with Su taking the cell (dialog only).
7. **usa1:** the farm cache banner can become Magpie's line (`vo.usa1.014`); the +$600 stays.
8. **mec1:** goal indices shift if the hero table is missing (`heroGoal`). Prefer stable goal ids (see open question 1).
9. **`built` event:** add the building `type` so `marketBuilt` and `constructionComplete` can be told apart.
10. **Progress storage:** add `flags` and `difficulty` to `bf.campaign`.

## 11. New engine features the design-stage missions need

- Team flip mid-mission (chn3 betrayal).
- Owner change of a tagged group (usa3 defectors).
- Path-following "train" convoy (mec4; patrol code is close).
- Timed area hazard / flood (usa4, chn4).
- Forced night → dawn switch (usa5).
- Building-powered turret lines (usa5).
- Vision multiplier weather (mec3 sandstorm, red1 storm).
- Faction pick for a mission, with AI allies conditioned on `pick:` (red1).
- Hero-only narrow path (red1).
- Invulnerable scripted escape vehicles (usa3 transport, mec5 yacht, mec4 lifter).
- `earn`, `race` and `restraint` predicates.

## 12. Open questions

1. **Goal ids:** objective triggers use goal *indices*. Would you rather add `id` to `Goal` (for example `'bridge'`) so dialog survives reordering?
2. **Braided vs free order:** with braided order (the current linear unlock), stories don't spoil each other. With free per-thread order, the world map needs per-thread unlocks, and cross-thread flags may be read before they are set (they default to false, which is safe).
3. **Naming:** factions use real country names in-game. The story keeps every character, place and operation fictional, and the villain stateless. Confirm this framing is acceptable or rename the factions.
4. **Shared map:** should usa4 and chn4 share one save-compatible map with identical flood timing, or should they be tuned separately?
5. **red1 faction pick:** in the prototype, should the player's faction be chosen before the briefing, or fixed to the most recently completed thread?
6. **Voice production:** generated TTS from `ttsPrompt` versus speechSynthesis only. Does one voice per speaker across all moods suffice, or do you want mood-specific takes?

## 13. Render hand-off (flood, storm, cycle)

The sim already does the gameplay half of floods, storms and forced dawn; the render layer only has to show them. Everything it needs arrives with every snapshot, so a save/load or a late join shows the right state on the first frame.

**Where to read.** `ctx.client.mission?.env` (type `Env` in `src/campaign/features.ts`, filled by `featuresEnv(r)`, posted by the worker as `MissionInfo.env`). It is `undefined` for skirmish and for missions without `features`; treat that as "default water, clear weather, cfg.cycle". Read it in the per-frame render update; do not cache it at scene build.

| field | type | meaning | sim source (saved) |
|---|---|---|---|
| `water` | number, world units | absolute height of the water plane right now. Default maps sit at `2.4` (the `Terrain` default the water mesh and `uWater` are hard-coded to today). | `World.terrain.waterLevel` |
| `flood` | `0 \| 1` | a flood window is active (`water` = base + `FloodSpec.rise`). | run flag `flood` |
| `vision` | number in (0, 1] | weather vision multiplier; product of the active `WeatherSpec.vision` values, `1` = clear. | `World.visionK` |
| `cycle` | `Balance['cycle']` | the mission's day/night cycle, rewritten by `dawn` (usa5 at hold done, chn5 at 1080 s). | `World.cfg.cycle` |

**What the render dev implements.**
1. **Water level.** Each frame ease the water mesh `position.y` (today `translate(…, 2.4, …)` in `worldView.ts`) and the `uWater` uniform of `terrainMaterial`/`waterMaterial` toward `env.water` (~2 s ease; the sim switches in one step). Also set `client.terrain.waterLevel = env.water` so the minimap (`overlay.ts`) and placement ghosts agree. Terrain heights do not change during a flood, so no terrain resend happens (the flood no longer calls `markDirty`).
2. **Flood look.** While `flood === 1`: churned/brown tint, stronger foam and flow on the water shader in the flooded spillway (m_wending bed: x 170–214, z 160–384, bed height 3.1, flood water ≈ 6.9). Optional siren/rush audio. Timing for reference (usa4 and chn4 share it, `WENDING_FLOOD`): first flood at 150 s, then every 150 s, 25 s long, a warning banner 10 s before. The first flood also fires `event:flood` (dialog + a beat cutscene).
3. **Storm look.** When `vision < 1`: scale fog density and tint by `1 - vision`, add blowing dust (desert biome: mec3 sandstorm, `vision` 0.4 for 30 s every 240 s from 240 s) or rain/squall streaks (temperate: red1, 0.5 for 25 s every 200 s from 200 s). Ease in/out over ~3 s; the sim already shrinks unit vision and the fog of war, so this is purely visual. The first storm fires `event:storm`.
4. **Cycle.** Nothing new: `campaign/ui.ts` copies `env.cycle` into `ctx.stage.cycle` and `ctx.cfg.cycle` every 150 ms, and `Stage` derives light from `daylight(cycle, t)`. Just never cache the cycle at init.

If the render needs a flood countdown (for a water-rise animation that starts before the gameplay switch), add `next` (seconds to the next flood) to `featuresEnv` from `FloodSpec`; nothing reads it today.
