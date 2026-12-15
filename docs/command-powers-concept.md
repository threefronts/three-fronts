# Command Powers — concept (pre-overhaul)

## Today

| Power | Who | Unlock | Cost / CD |
|---|---|---|---|
| Artillery Barrage | all | Tech Lab | $500 / 70s |
| Carpet Bombing | all | Helipad | $550 / 100s |
| Flare | all | HQ | $100 / 35s |
| Emergency Repair | USA | Factory | $400 / 90s |
| Frenzy | CHN | Barracks | $350 / 75s |
| Intel Reveal | MEC | Radar (Market) | $300 / 60s |
| Sandstorm | MEC | Tech Lab, skirmish only | $400 / 90s |

Veterancy is per unit: XP from kills, three ranks (+12% dmg, +10% HP, +6% RoF per rank). Heroes start at rank 1.

Problems:
- 3 of 4–5 powers are the same for every faction, and the two shared damage powers are the ones that matter.
- Powers cost money, so they compete with units. A rich player spams them; a player who is behind never uses them.
- Nothing grows over a match. A building unlocks a power and that's it.
- Sandstorm is the only vision-denial power, and it's off outside skirmish.

## Proposal: General's Points

Powers are no longer bought with money. Like Generals, you **earn Command Points (CP)**, reach **General ranks 1–5**, spend **one pick per rank** on a faction tree, and then use each power **for free on a cooldown**.

**How you earn CP**
- 100% of the cost of enemy units and buildings you destroy.
- 25% of the cost of your own units you lose. This is the comeback valve, so the defender still ranks up.
- A small trickle per captured point you hold, so map control counts and turtling does not.

**Ranks**: R1 at the start, then R2 at 3,000 CP, R3 at 8,000, R4 at 16,000, R5 at 28,000. In headless hard-AI free-for-alls this puts R5 at roughly 8–10 minutes.
**Picks:** 1 at R1 and 1 per rank after that, with **R5 giving 2**, for 6 in total. Each tree has 8 nodes, so **you can't take everything**, and that choice is the build identity.
**Tier gates:** T1 nodes need R1, T2 nodes need R3, T3 nodes need R5. A node's building requirement still applies, so you can't drop Carpet Bombing without an airfield.
**Cooldowns** replace cost: T1 is 60–90s, T2 120–180s, T3 240–300s.

**Flare** is a tier 1 pick for every faction. No faction starts with any power.

## Faction trees

Every tree also has **Flare** in tier 1. Rebel Ambush sits in tier 2, so MEC can't spring fighters onto capture points in the first minutes.

The design rule: **each faction gets its own verb.** USA *sees and strikes precisely*, China *saturates and inspires*, MEC *hides and ambushes*. Each tree has one veterancy node, each shaped differently.

### USA: See & Strike

| Tier | Node | Type | Effect |
|---|---|---|---|
| T1 | **Recon Scan** | active | Radar sweep: reveals a r=40 area for 8s and **uncovers stealth and smoke** in it. CD 60s. |
| T1 | **Advanced Training** ⭐ | passive | Main Battle Tanks come out at **Veteran**. (The PoC first covered all vehicles and aircraft, which was too strong for a tier 1 pick.) |
| T1 | Emergency Repair | active | Existing power, unchanged. |
| T2 | **Spy Drone** | active | Puts a slow, steerable drone over a point for 60s with vision r=24. AA can shoot it down. |
| T2 | **Paradrop** | active | 2 Ranger squads + 1 Javelin team drop anywhere you have vision. |
| T2 | **Precision Strike** | active | 3 guided missiles on one target point: small radius, very high damage vs vehicles and buildings. |
| T3 | **Fuel-Air Bomb** | active | One huge blast (r=14), the base-cracker. |
| T3 | **Strafing Run** | active | A gunship pass along a drawn line (reuses the carpet line UI), anti-armour. |

### China: Saturate & Inspire

| Tier | Node | Type | Effect |
|---|---|---|---|
| T1 | **Smoke Barrage** | active | Smoke shells cover a r=16 area for 20s (see below). CD 75s. |
| T1 | **Red Guard Training** ⭐ | passive | Rifle squads come out at **Veteran**. |
| T1 | Frenzy | active | Existing power, unchanged. |
| T2 | Artillery Barrage | active | Existing barrage. Taking it again at R4 adds more shells and a wider radius (Generals-style levels). |
| T2 | **Cluster Mines** | active | Scatters hidden mines over an area that hurt vehicles. Shows up under Recon Scan. |
| T2 | **Conscription** | active | 3 free rifle squads at your nearest barracks, and Morale goes up. |
| T3 | Carpet Bombing | active | Existing power, now China-only. |
| T3 | **EMP Strike** | active | Disables vehicles, aircraft and buildings in r=18 for 10s. |

### MEC: Hide & Ambush

| Tier | Node | Type | Effect |
|---|---|---|---|
| T1 | Intel Reveal | active | Existing "reveal" power, unchanged. |
| T2 | **Rebel Ambush** | active | 4 fighter squads appear **stealthed** at a point you have vision of. |
| T1 | **Battle-Hardened** ⭐ | passive | +50% XP, and scavenging Scrap also gives XP. |
| T2 | **Field Promotion** ⭐ | active | Units in r=20 gain +1 rank (capped at Elite). |
| T1 | **Scavenger Bounty** | passive | Kills pay out 10% of their value. This is the "kill bounty as a commander pick" already planned in `ideas-inventory.md`. |
| T2 | **Sneak Attack** | active | A temporary tunnel exit lasting 30s anywhere you have vision. Links to the Tunnel Network. |
| T3 | Sandstorm | active | Existing storm, **no longer skirmish-only**. |
| T3 | **Scud Volley** | active | 4 heavy, inaccurate rockets: MEC's only big area-damage power. |

⭐ = veterancy node. USA makes **expensive things start strong**, China makes **cheap bodies start strong**, MEC **promotes in the field**.

## Smoke screen: is it worth it?

**Yes, but only as China's T1, and because of how targeting works here.** `combat.ts` only fires at targets that are `spotted` (in the team's vision grid). Smoke removes enemy vision of anything inside it, so:
- Turrets and bunkers **lose their targets**. Armour or a horde can close the distance under cover: the classic C&C smoke push.
- It covers a retreat or a choke crossing.
- It **creates a counter loop**: USA Recon Scan cuts through smoke, and smoke blinds USA Precision Strike and Spy Drone.

Rules: a zone with `kind: 'smoke'`. Units inside it don't stamp vision beyond 6m and can't be spotted from outside unless an enemy is within 6m. Range is unchanged. It's the same mechanism as Sandstorm (the `zones` and `stormMult` path), so it's cheap to build. Sandstorm stays the larger, longer MEC version that also cuts range.

Without that vision coupling, smoke would be only a visual effect. That's why it isn't a shared power.

## What changes in code (for the overhaul)

- `config.ts`: `PowerKind` grows. `powers.*.cost` becomes `tier` plus `cooldown`. A new `commandTree: Record<faction, Node[]>` and `general: { ranks, lossShare, pointTrickle }`. `POWER_FACTION` and `POWER_REQUIRES` become node data.
- `world/powers.ts`: `canPower` checks that the power is unlocked and off cooldown instead of checking money. New effects: scan, smoke, drone, paradrop, mines, EMP, ambush, tunnel, field promotion. Most reuse `reveals`, `zones`, `schedule` and `spawnUnit`.
- `entities.ts` Player: `cp`, `genRank`, `picks: Set<string>`. Passives hook into `spawnUnit` (start rank), `addXp` (XP multiplier) and `killUnit` (bounty, CP).
- Faction subs: "Precision Strike" and "Rocket Forces" currently discount power *cost*. They change to *cooldown* modifiers.
- UI: a General rank badge, a pick-tree panel (hotkey), and powers on the command card shown greyed until picked.
- AI (`brain.ts`): a fixed pick order per faction and difficulty. Easy picks nothing, as today.
- Save/protocol: persist `cp`, `genRank` and `picks`.

## PoC status

Built: CP and ranks, the pick budget, the trees, free powers on cooldowns, all three veterancy nodes, Scavenger Bounty, Recon Scan (also detects stealth), Smoke, Spy Drone, Paradrop, Precision Strike, Fuel-Air Bomb, Strafing Run, Conscription, Rebel Ambush, Field Promotion and Scud Volley. Sandstorm is no longer skirmish-only. The AI picks the highest tier available first.

Picks happen on the command card: an unpicked node shows PICK when you have a spare pick, or R<n> when it's locked. The General rank line sits above the powers.

Simplified or missing in this PoC:
- Cluster Mines, EMP Strike and Sneak Attack are not built yet, so China's tree has 6 nodes and you can take all of them.
- The Spy Drone is a stationary reveal and can't be steered or shot down.
- Ambush fighters are not stealthed.
- Scrap does not give XP for Battle-Hardened.
- There is no barrage level-up.

## Open questions

1. Should picks be **per match** (Generals) or come from a **pre-match loadout** as well? Per match is my recommendation.
2. Should CP come only from kills, or also from **constructing** (Generals gave XP for building)? Kills plus losses plus points is my recommendation, so that builders don't farm it.
3. Should the barrage level-up (taking the same node again) stay, or is it too fiddly? It's cut-able.
4. Should the campaign (currently disabled) use the trees, or fixed per-mission powers?
