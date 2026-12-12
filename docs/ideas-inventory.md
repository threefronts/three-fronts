# Units, abilities, structures & powers — adoption inventory

Source studied: TheSuperHackers/GeneralsGameCode (engine code only; mechanics described in our own words, our own names).

## Design principle
Add a generic `abilities` field on `UnitDef` (`{ id, kind: 'toggle'|'instant'|'passive', cooldown, params }`) with a small per-ability handler registry in the sim, so faction differences stay data, not forks.

## Ranked top 10 (value / effort)
1. **Spy reveal + emergency repair powers** — high, S. Make powers a data table `{ id, requires, cost, cooldown, radius, effect }`, two powers per faction.
2. **Horde bonus (China)** — high, S. Squads +15% fire rate with ≥5 friends within 20; small ring pulse.
3. **Bunker-buster weapon + new armor row** — high, S. `bld: 3, inf: 0.2`, extra garrison casualties.
4. **Deploy toggles** (howitzer emplace +25% range/+15% ROF after 2 s setup; sniper prone less splash damage) — high, S–M.
5. **Medic aura & repair pads** (helipad heals air, factory heals vehicles; builders repair units) — high, S–M.
6. **Stealth & detectors** (MEC ambush camouflage when still; radar/USA turret/jeep upgrade detect) — high, M; touches fog + AI.
7. **Transport / APC** (jeep variant, 5 infantry, fire from inside with range penalty; reuses garrison) — high, M–L.
8. ~~Countdown superweapon~~ — rejected by the user (no superweapons).
9. **Paradrop (MEC)** — 5 infantry anywhere explored — high, S–M.
10. **Mines & demo charges** (builder minefield 75$, infantry demo charge vs structures) — medium-high, M.

## Also worth it
- Bunker ROF ramp ("spin-up", +60% over 4 s) — S.
- Radar gives full minimap; without it only nearby — S.
- Rubble rebuild discount (50% within 60 s) — S–M.
- Extra armor classes: `heavy` (rifle 0.15) for tanks, `fortified` structures; sub-faction armor mods (reactive armor rocket ×0.8).
- Power variants: smoke/flare barrage, wide slow barrage, cash bounty (10% of kill value), demoralize.
- Status system (burn/EMP/slow) — medium, M–L.

## Skip for now
Hijack/capture vehicles, hole-rebuild, power economy (new resource).

---

# Upgrades & economy — adoption inventory

## Framework (do first)
`cfg.upgrades: Record<id, {cost, time, building, requires?, mods: FactionMods, faction?}>` + `Player.upgrades: Set<id>`; `World.def(owner, kind)` merges researched upgrade mods via the existing faction-mod merge, so upgrades apply to existing units instantly. Research queue on buildings, separate from unit production. Ballpark: early $300–500 / 20–25 s, mid $700–1000 / 30–45 s, late $1500+ / 60 s → 3–5 purchases per match.

## Ranked top 10
| # | Idea | Fit | Effort |
|---|---|---|---|
| 1 | Upgrade framework | high | M |
| 2 | Stat upgrades: Hardened Rounds (Barracks, +15% dmg), Reactive Plating (Factory, +20% vehicle hp), Light-Armor Kits, Rangefinders (Tech Lab, +10% artillery/sniper range), Optics (Radar, +15% vision), Overdrive Engines (+10% vehicle speed); faction-flavoured prices | high | S |
| 3 | Kill bounty as an **unlockable perk**, not a base rule (user: it was a commander-point pick in Generals): research upgrade now, moves into the commander perk tree in Wave C | high | S |
| 4 | Stances at a Command Post: Assault +15% dmg / Fortify −15% dmg taken, +10% bld hp / Recon +25% vision; 8 s switch | high | M |
| 5 | Market (MEC black-market style): +$5/s passive, Smuggler Routes upgrade +$3/s, fragile raid target | high | S |
| 6 | Commander rank points from kill value → small 6–9 node perk tree | high | M–L |
| 7 | Supply Lines (truck load 75→90), Armored Convoys (truck hp ×1.4, speed ×1.15) | high | S |
| 8 | Mass Production (HQ: infantry cost/time −10%) | high | S |
| 9 | Field Hospital aura heal + faster-rate upgrade | medium | S–M |
| 10 | Wreck salvage by builders/trucks (~30% cost) | medium | M |

Lower: garrison income, capability upgrades (smoke/breach), drone add-ons.

---

# Controls/UX, AI, modes & presentation — adoption inventory

## Ranked top 10
1. **Control groups** — Ctrl+n save, n select, double-tap centres camera, Shift+n add; resolve conflict with 5–0 build keys (groups when units selected, build keys when builder selected) — high, S.
2. **Event-jump hotkey** (Backspace cycles recent alerts) + minimap alert pulses — high, S.
3. **End-of-match stats/score screen** (money earned/spent, units built/lost/killed, buildings, captures, money timeline) — high, M.
4. **AI wealth-scaled cadence** (spend faster when rich, slower when poor) + idle-frame gating as difficulty knob — high, S.
5. **Force-fire (Ctrl+RMB on ground/own/neutral building) and force-move (Alt+RMB)** — high, S–M.
6. **Guard order with leash + stance toggle** (hold / return fire / free fire) — high, M.
7. **Scatter key** vs incoming barrages — high, S.
8. **Alert cues with cooldowns** (ally under attack, building lost, insufficient funds) + red flash on refused purchase — high, S.
9. **AI supply-line defence + ring-slot base defences** facing enemy approach — medium, M.
10. **Deterministic replays** (seed + command log, fast-forward; also feeds attract mode and tests) — high, M–L.

Runners-up: positional camera shake, lobby start-cash / powers / crates options, surrender button, patrol (shift-queue + loop), saved camera views (F5–F8), whole-map select-same-type, formation-offset move destinations.

AI anti-stall lessons: re-pick the target opponent, force a staged attack on the nearest enemy structure if none launched in N minutes, rebuild lost production buildings first, reinforce existing attack groups before creating new ones.

---

# Suggested roadmap
- **Wave A (S effort, big feel):** control groups, upgrade framework + stat upgrades, kill bounty, Market, scatter, alert cues + event jump, AI wealth cadence, spy reveal / emergency repair powers, horde bonus, bunker-buster.
- **Wave B (M):** stances, end-of-match stats, force-fire/force-move, guard + stances, deploy toggles, medic/repair pads, APC, supply-line AI defence, lobby start-cash/powers options.
- **Wave C (M–L):** stealth & detectors, paradrop, mines/demo charges, rank perk tree, replays.

## Decision (user)
Approved: Waves A, B and C — **except superweapons** (no countdown/map-wide superweapon of any kind).
Schedule: loop 2 = Wave A part 1, loop 3 = Wave A part 2, loop 4 = Wave B part 1, loop 5 = Wave B part 2, loop 6 = Wave C part 1, loop 7 = Wave C part 2; then the visual overhaul (docs/visual-overhaul-plan.md).
