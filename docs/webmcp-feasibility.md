# WebMCP for Three Fronts: feasibility

> **Status: parked (2026-12-13).** Phase 1 spike code was removed (it will need big adaptations for multiplayer); the findings below remain valid. No further work until multiplayer is scoped: the gating below is needed for multiplayer regardless of WebMCP, so do it once, there.

## Parked: gating to do with multiplayer
- Worker must enforce ownership: `move`/`attack`/`queue` currently accept any ids/pid. Validate that the issuing player owns every target unit.
- Snapshot must be per-player fog-filtered, including `players` (money/income/spent/upgrades of others) and `ai` (phase/target); expose only in spectate/debug.
- `window.__game` must not exist (or be inert) in networked matches.
- Worker needs command acks (rejections after send are invisible today) and a deterministic `step` command; both also serve lockstep/netcode and replays.
- Observations need filters and paging (agents and network payloads alike).
- Add a test that a snapshot for player A never contains enemy-only fields.
- Agent-vs-human play needs a policy decision (labelled agent slots, rate limits); `consequentialHint` annotations map to this.
- Re-verify the WebMCP API names before resuming: they changed four times since Chrome 147.

## Verdict
Feasible, and cheap to pilot. The game already has the right seam: all player commands go through one `SimClient.send(Cmd)` path into the sim worker, and the worker's snapshot is already fog-filtered per human team. Tools are thin wrappers over that path. Risks are API churn and the lack of a shipped Chrome build, not the design. Keep it behind `?webmcp=1` and treat it as a testing and agent-harness surface, not a shipped feature.

## Spec and Chrome status (checked against primary sources, 2026-12-13)
- Spec repo `index.bs` (https://raw.githubusercontent.com/webmachinelearning/webmcp/main/index.bs): `Status: CG-DRAFT`, `Group: webml`. Entry point is **`document.modelContext`** (`partial interface Document`, `[SecureContext, SameObject]`). The spec never mentions `navigator.modelContext`.
- Spec site (https://webmachinelearning.github.io/webmcp/): Draft Community Group Report, "not a W3C Standard". API: `registerTool(ModelContextTool, options)`, `waitForToolsUntil`, `getTools`, `executeTool`, events `ontoolchange`/`ontoolactivated`/`ontoolcancel`. There is **no** `provideContext`, `clearContext` or `unregisterTool`. Unregistration is by aborting `signal`.
- `ModelContextTool`: `name` (1-128 chars, `[A-Za-z0-9_.-]`), `title`, `description` (required), `inputSchema`/`outputSchema` (JSON Schema), `execute(input, options)` (required), `annotations` (`readOnlyHint`, `untrustedContentHint`, `consequentialHint`, `debugging`).
- Security (spec): `[SecureContext]`; `tools` Permissions Policy, default allowlist `'self'` (cross-origin iframes need `allow="tools"`, else `NotAllowedError`); `exposedTo` defaults to same-origin only; section 6 covers prompt injection, tool poisoning, over-parameterisation. I found **no user-gesture requirement** in the spec or Chrome docs.
- Declarative (form-based) API: the repo says it is an exploration (`declarative-api-explainer.md`), but Chrome's docs list a declarative API page. Not used here.
- Chrome timeline (https://developer.chrome.com/docs/ai/webmcp/updates): `provideContext`/`clearContext` removed in 147; `registerTool` takes `AbortSignal` in 148; `navigator.modelContext` deprecated in 150 and **removed in 152**; `execute` gets `signal` in 153; `ontoolactivated`/`ontoolcancel` moved to `document` in 156; `outputSchema` in 159; `waitForToolsUntil` in 160. The brief's `navigator.modelContext` / `provideContext` API is obsolete.
- Chrome imperative API (https://developer.chrome.com/docs/ai/webmcp/imperative-api.md.txt): `await document.modelContext.registerTool({...})`, `executeTool(tool, input, {signal})`, `getTools()` (same-origin by default).
- Enabling: origin trial "from Chrome 149" (https://developer.chrome.com/docs/ai/webmcp). Local dev: `chrome://flags/#enable-webmcp-testing` → Enabled, relaunch. Origin trial desktop 149 to 156, shipping planned 157 (secondary source: Chrome Platform Status via search, not fetched directly).
- Other browsers (https://raw.githubusercontent.com/webmachinelearning/webmcp/main/implementation-status.md): Edge origin trial 150; Opera, Brave (1.102.2), ChatGPT Desktop ship support; Firefox and Safari no status.
- Polyfill: `@w3c/webmcp-polyfill` npm package (named in the repo, not inspected). The spike uses its own ~30-line shim instead of adding a dependency.
- Testing: DevTools tool inspection; Chrome docs recommend calling `document.modelContext.executeTool(...)` directly in tests; evals at `GoogleChromeLabs/webmcp-tools`.

## Fit with the game
What exists:
- `window.__game` (`src/main.ts`): `client`, `ctx`, `controls`, etc. Good for scripts, but it is an unstructured dump, not a tool surface.
- Commands: `SimClient.send(Cmd)` (`src/client/protocol.ts`), handled by `handle()` in `src/sim/worker.ts`. The UI (`src/ui/input.ts`) sends the same `Cmd`s, so tools should too.
- Observation: the worker's `snapshot()` filters units, wrecks, projectiles and buildings by the human viewer team (`viewer`, `hidden()`, `seen()`), so `client.units`/`client.buildings` are fog-correct. Stale enemy buildings persist as last-seen, the same as the human sees.
- Pacing: worker has `speed` and `paused`; `DT` = 1/30 s fixed step; no single-step command yet.
- Validation helpers reused by the spike: `buildBlock` (`src/ui/hud.ts`), `checkPlacement` (`src/sim/placement.ts`), `unitDef` (`src/ui/ctx.ts`), `DEFENSES` mapping from `src/ui/input`/`main.ts`.

Gaps and findings:
1. **The worker does not check ownership.** `move`, `attack`, `stop`, `garrison`, `queue` accept any `ids`/`pid`. The UI is trusted today. Tools must filter ids to own units and `pid` to `ctx.me` (the spike does). The same applies to any future networked mode: the server must validate.
2. **The worker discards results.** `queueUnit`, `placeBuilding`, `usePower` return booleans/objects that `handle()` drops. A tool cannot learn a rejection after sending. Phase 2: worker replies `{m:'ack', reqId, ok, reason}`.
3. **Snapshot leaks beyond fog, via `window.__game`.** `playerInfo()` sends every player's `money`, `income`, `cd`, `spent`, `ups` to the client; `Snap.ai` sends AI phase/target. The tools do not expose these, but any page script can read `__game.client.players` and `__game.client.ai`. For fair agent play this should be gated: send enemy economy and `ai` only in spectate/debug mode. Verify `points` (oil rigs) fog handling the same way; not checked in this pass.
4. **No step command.** Deterministic stepping needs a `{c:'step', n}` case in the worker (run `w.step(DT)` n times while paused). Small sim-side change, phase 2.
5. **Outputs are large.** Chrome guidance: descriptions under 500 chars, outputs under about 1.5K. `observe` is unbounded for big armies. Phase 2: filters (`kind`, `near`, `limit`), paging.
6. **Build/UI coupling.** `buildBlock` lives in `src/ui/hud.ts`, pulling the HUD into the tool layer. Move the pure rules (`buildLock`, `buildBlock`, `DEFENSES` resolution) to a UI-free module.
7. **No multiplayer.** The sim runs in a local worker; `src/sim/connect.ts` is map connectivity, not networking. Anti-cheat is therefore about fairness of AI-agent play, not security. Any future networked mode needs server-side fog and validation; client-side tools are never trusted there.
8. **Page JS is not a security boundary.** Any same-origin script or extension with host permission can call the tools or read `__game`. That is acceptable for a local harness; not for ranked play.

## Proposed tools (spike implements the first seven)
All inputs are JSON Schema; full definitions in `src/webmcp/tools.ts`.

| Tool | Input | Behaviour | Annotation |
|---|---|---|---|
| `observe` | `{}` | `{t, paused, speed, winner, money, selected, units[], buildings[], enemyUnits[], enemyBuildings[]}`; own player only; fog-filtered | readOnly |
| `select` | `{ids: int[]}` | Replace selection with own unit ids; `[]` clears | readOnly |
| `move` | `{ids?, x, z, attackMove?}` | Own, non-garrisoned units; default = selection | |
| `attack` | `{ids?, target:{kind:'unit'\|'building', id}}` | Target must be a known enemy (seen or last-seen) | |
| `build` | `{type, x, z, rot?, builders?}` | Same cost, tech and placement checks as UI; builders default to selected builders | consequential-ish |
| `train` | `{kind, building}` | Own finished producer, money check; charged at queue | |
| `time` | `{action:'pause'\|'resume'\|'speed'\|'advance', speed?, seconds?}` | `advance` runs N game seconds then pauses (wall-clock approx.) | |

Phase 2 additions: `rally`, `garrison`, `stop`, `power` (barrage/carpet/repair/frenzy/reveal), `research`, `cancelResearch`, `dequeue`, `camera` (focus x,z; zoom), `campaign.list` / `campaign.start` / `campaign.briefing` / `campaign.objectives` / `campaign.dialog`, `step` (n ticks while paused), `result`.

## Architecture
- `src/webmcp/shim.ts`: types and `ensureModelContext()`: returns native `document.modelContext` if present; else defines a minimal stand-in with the same `registerTool`/`getTools`/`executeTool` surface.
- `src/webmcp/tools.ts`: `webmcpTools(ctx)` returns tool definitions. Only calls `client.send(Cmd)` and existing pure helpers. No sim logic.
- `src/webmcp/index.ts`: `mountWebMcp(ctx)`: gated on `?webmcp=1`, registers tools, logs native vs shim.
- `src/main.ts`: one import and one call after `mountSaves`.

## Phased plan
1. (Done in spike) 7 tools, shim, Playwright proof, `?webmcp=1` gate.
2. Worker acks (`ack` replies), `step` command, observe filters and paging, pure build-rules module, remaining tools (power, research, rally, garrison, stop, camera).
3. Fairness: gate `players` economy and `ai` in the snapshot to spectate/debug; verify `points` fog; add a test that `observe` never contains enemy-only fields.
4. Campaign tools (list, start, briefing, objectives, dialog) on top of `src/campaign` once that agent's work lands.
5. Agent harness: evals via `GoogleChromeLabs/webmcp-tools` or a scripted agent; deterministic runs by stepping the headless sim in Node.
6. Track Chrome: re-verify API names before each change (the API has changed four times since 147). Replace the shim with native only when a stable Chrome ships `document.modelContext`.

## Risks
- API instability: `navigator`→`document`, `provideContext` removed, `execute` signature changed. Keep the surface small and the shim isolated.
- Not in stable Chrome yet; origin-trial tokens may be needed for non-localhost origins (not verified).
- Spec is a CG draft; the repo and Chrome docs disagree on the declarative API.
- Fairness leaks via `__game` (finding 3). Fix before any agent-vs-human match.
- Large observations cost tokens; keep outputs compact.
