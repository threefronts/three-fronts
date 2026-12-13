# Three Fronts performance report (Gabe, perf pass 1 + render pass 2)

Machine: Apple Silicon Mac, Chrome for Testing 1255 (ANGLE/Metal), vsync + frame cap off, DRS off, ratio 1, DPR 1. The machine was shared with other agents, so single runs are noisy (±10–15 %). Render numbers are A/B pairs from the same session, alternating old/new servers (old = render code before this pass on :5322, new on :5321).

Tools (all re-runnable):
- `npx tsx scripts/tester/perf_sim.ts <det|duel|six|fight|all> [--prof] [--secs N]`: drives the real worker module (`sim/worker.ts`: step + snapshot + terrain packing) on a fake clock. Prints per-system ms/tick, snapshot ms, KB posted per snapshot, a sha1 of the sim state (`state`) and of every snapshot (`snaps`). `--prof` adds a V8 CPU profile (self time per function).
- `node scripts/tester/perf_gpu.mjs <ports,A,B> [out.json] [shots-dir]` (env `ONLY`, `REPS`): 1600×900 and 1920×1080 × high/low × idle base / 80-v-80 battle / spectate 300 units. Uncapped frame ms, GPU ms (`EXT_disjoint_timer_query_webgl2`; on ANGLE/Metal it includes queueing, use only as a relative number), draw calls, triangles, programs, textures, per-system main-thread ms, heap, screenshots.

Scenarios (seed 7): `det` valley 2×hard AI 120 s; `duel` valley 2 players (human seat + AI, fog path) 600 s; `six` Dune Sea 6×hard FFA spectate 900 s (peak 207 units); `fight` Great Steppe (681², nav 340²) 2 players + 340 debug-spawned units in one fight, 75 s.

## Determinism

Every sim change keeps results bit-identical. State hash after each scenario (current tree with my changes vs the same tree with my changes reverted):

| scenario | before | after |
|---|---|---|
| det (120 s AI game) | c10e1e90991dd298 | c10e1e90991dd298 |
| duel 600 s | 58ade06d4948a629 | 58ade06d4948a629 |
| fight 75 s, 346 units | 5bcdfb7d71e5e58c | 5bcdfb7d71e5e58c |
| six 900 s, 6 AIs | b2396c26a866a8b5 | b2396c26a866a8b5 |

The snapshot hash changes only because terrain is now sent as a dirty rect (`terrainRect`) instead of the whole map.

## 1. Sim worker: profile before the fixes (ms per 30 Hz tick, worker loop = step + snapshot)

| | duel | six | fight |
|---|---|---|---|
| loop | 0.67 | 3.18 | 9.45 |
| step | 0.56 | 2.54 | 8.48 |
| nav flow fields (`NavGrid.field`) | 0.32 (48 % of CPU) | 1.53 (48 %) | 6.59 (69 %) |
| AI think | 0.09 | 0.46 | 0.41 |
| nav.rebuild (full grid, every 1.5 s while craters land) | 0.03 | 0.17 | 0.19 |
| findTarget (scans every building per call) | 8 % | 8 % | 7 % |
| Hash.clear (clears every cell every tick) | 7 % | 3.4 % | 1.3 % |
| economy (per player × all buildings + per hurt unit × all buildings) | 0.007 | 0.05 | 0.10 |
| vision stamping | 0.01 | 0.02 | 0.06 |
| snapshot pack | 0.05 | 0.55 | 0.35 |
| terrain resend (`packTerrain`, whole map on every crater) | 2.8 % | 4.7 % | 2.4 % |
| KB posted per snapshot | 135 | 971 | 1415 |
| worst tick | 21 ms | 37 ms | 72 ms |

Notes: `damageBlocks` itself is cheap; the all-building scans in `findTarget`/`explode` were the cost. Vision is cheap at 4 Hz. Snapshot typed arrays are small; pooling the transferables isn't worth the round trip.

## 2. Sim fixes (all in `src/sim`, bit-identical)

| fix | file | effect |
|---|---|---|
| Dijkstra flow field on a Dial bucket queue (edges cost ≥ 1, so pop order inside a unit bucket doesn't matter and results are identical); heap kept as a fallback | nav.ts | field build 14.8 → 5.1 ms on a 340² grid (−65 %) |
| Hash.clear only clears cells touched this tick | nav.ts | −7 % CPU (duel) |
| Incremental nav.rebuild: Terrain tracks changed vertex rects, building cell changes `touch()` the grid; full rebuild on load or water-level change | terrain.ts, nav.ts, buildings.ts, connect.ts | rebuild 0.19 → 0.08 ms/tick (fight), lower spikes |
| Terrain snapshot sends only the dirty rect; client patches it in place | worker.ts, protocol.ts, client.ts | KB/snapshot 1415 → 272 (fight), 971 → 56 (six), 135 → 7 (duel) |
| Static building grid for `findTarget` + `explode` (list order kept) + squared-distance prefilter + hoisted effRange/fireY | combat.ts | findTarget no longer walks the 300 city buildings |
| economy: one pass over buildings (per-player sums in the same order), repair candidates gathered once | world.ts | 0.10 → 0.02 ms/tick (fight) |

Results (clean interleaved runs: same tree, my changes reverted vs applied; identical state hashes):

| | duel before → after | six before → after | fight before → after |
|---|---|---|---|
| worker loop ms/tick | 0.585 → 0.287 (−51 %) | 2.78 → 0.98 (−65 %) | 8.39 → 3.82 (−54 %) |
| step ms/tick | 0.545 → 0.267 | 2.58 → 0.93 | 8.07 → 3.68 |
| flow fields ms/tick | 0.315 → 0.128 | 1.53 → 0.60 | 6.20 → 2.52 |
| nav.rebuild ms/tick | 0.033 → 0.003 | 0.165 → 0.055 | 0.188 → 0.080 |
| AI think ms/tick (incl. order path fields) | 0.092 → 0.042 | 0.464 → 0.190 | 0.387 → 0.204 |
| economy ms/tick | 0.007 → 0.003 | 0.053 → 0.008 | 0.100 → 0.015 |
| snapshot ms/tick | 0.040 → 0.020 | 0.202 → 0.043 | 0.321 → 0.134 |
| last-20 % ticks (late game) | 0.244 → 0.202 | 2.24 → 0.78 | 5.54 → 2.37 |
| worst tick | 18.6 → 11.8 ms | 32.3 → 16.0 ms | 53.8 → 23.8 ms |
| KB posted per snapshot | 135 → 7 | 971 → 56 | 1415 → 272 |
| worker heap after run | 16 → 15 MB | 26 → 22 MB | 23 → 18 MB |

## 3. Main thread / GPU: render pipeline before (high, 1600×900, ratio 1)

Pipeline before: shadow map (2048², every 2nd frame) → opaque scene into an MSAA×2 RGBA16F target with depth texture (resolve) → full-res R32F depth copy → ink quad into the MSAA target (separate render call, resolve) → particles (FX layer, resolve) → UnrealBloom (12 passes at ¼ res) + a full-res additive blend back into the MSAA target (resolve) → grade (full res, into a second MSAA×2 RGBA16F target with its own depth texture, resolve) → OutputPass (ACES + sRGB) to the canvas.

CPU profile of a battle frame: 48 % `bufferSubData`. 143 calls, 2.1 MB and 3.8–4.3 ms per frame: instanced attributes were re-uploaded at full capacity every frame. Another 7 % went to `texSubImage2D`, the full float terrain texture (5 MB on big maps) re-uploaded on every crater. Then fx.update 5 %, scene matrix updates done twice per frame (opaque + FX render) 5 %.

## 4. Render fixes (phase 2, src/render)

| fix | file |
|---|---|
| Ink quad moved into the FX-layer render as a fullscreen mesh drawn first (renderOrder −1e6): ink + particles in one pass and one MSAA resolve | stage.ts |
| EffectComposer dropped: the grade pass now adds bloom itself (bloom's full-res additive blend is skipped) and tone-maps + encodes sRGB straight to the canvas (OutputPass removed). This also drops the composer's second MSAA×2 RGBA16F target + depth texture | stage.ts |
| FX render skips the second `scene.updateMatrixWorld` | stage.ts |
| Instanced attribute uploads limited to the drawn instance range (max count over meshes sharing an attribute; ranges set by owners are respected) | stage.ts |
| Meshes that stay empty are no longer re-flagged every frame | worldView.ts |
| Debris matrix upload limited to the changed index range | fx.ts |
| Empty InstancedMeshes are hidden for the frame only, which skips program/uniform/VAO setup in the shadow + colour passes; owners' visibility is untouched | stage.ts |
| Terrain texture: only the dirty rows of the changed rect are uploaded (`addUpdateRange`) | worldView.ts, client.ts |

Uploads per battle frame: bufferSubData 143 calls / 2112 KB / 4.3 ms → 68 calls / 602 KB / 1.25 ms; texSubImage2D 1.08 → 0.02 ms.

A/B frame time (uncapped, ms/frame, old → new):

| case | 1600×900 | 1920×1080 |
|---|---|---|
| idle base, high | 5.48 → 3.95 (−28 %) | 10.77 → 7.55 (−30 %) |
| battle 80v80, high | 7.38 → 5.34 (−28 %) | 13.71 → 6.86 (−50 %) |
| spectate 300 units, high | (old run timed out; 12.74 → see 1080p) | 12.29 → 8.34 (−32 %) |
| idle base, low | 4.69 → 4.05 (−14 %) | 3.78 → 3.26 (−14 %) |
| battle, low | 5.79 → 5.44 (−6 %) | 4.99 → 4.22 (−15 %) |
| spectate 300, low | 6.73 → 4.60 (−32 %) | 5.13 → 5.60 (noise, re-run pending) |

Second A/B run at 1600×900 after the last fixes (empty-mesh hiding, debris ranges). The machine was busier, so all absolute numbers are higher:

| case | old → new ms | fps | stage.render CPU | draw calls |
|---|---|---|---|---|
| idle high | 8.14 → 5.73 (−30 %) | 123 → 175 | 7.33 → 5.01 | 354 → 219 |
| battle high | 9.24 → 9.03 (−2 %, noisy; first run −28 %) | 108 → 111 | 7.65 → 7.27 | 273 → 272 |
| spectate 300 high | 11.20 → 8.47 (−24 %) | 89 → 118 | 9.26 → 6.72 | 506 → 266 |
| idle low | 4.63 → 4.01 (−13 %) | 216 → 250 | 4.03 → 3.31 | 138 → 137 |
| battle low | 6.41 → 4.35 (−32 %) | 156 → 230 | 4.86 → 2.80 | 177 → 174 |
| spectate 300 low | 5.75 → 4.79 (−17 %) | 174 → 209 | 4.21 → 2.91 | 179 → 179 |

(Draw calls alternate between shadow and non-shadow frames, so single-frame counts differ by about 130.)

`stage.render` CPU (three.js submission + GL), battle high 1600: 5.9 → 4.0 ms; 1080p: 11.4 → 4.8 ms. Frames are main-thread/submission bound on this GPU, so the CPU cuts show up directly in fps. Non-render UI JS (interpolate + overlay + minimap + HUD): 0.25 → 0.22 ms battle, 0.47 → 0.41 ms spectate.

Look check: pixel diff of idle high screenshots old vs new = mean |Δ| 0.74/255, 0.5 % of pixels > 24. Old vs old (two runs of the same code) = 0.63/255, 0.47 %, so the difference is within run-to-run noise (water/flag/particle animation). Ink, bloom, tilt-shift, soft particles, tracers and frenzy rim were checked visually in the battle shot.

UI (src/ui): HUD text/style writes go through dirty checks; it used to write `hint.textContent` + `style.display` every frame, plus ~40 textContent/style writes and an objectives innerHTML rebuild every 100 ms. Minimap/overlay colour strings are cached and `fillStyle` is set only when the colour changes.

## 5. RAM

- Removed the composer's 2nd target: RGBA16F resolve + MSAA×2 colour + MSAA×2 depth + depth texture ≈ 36 B/px → −52 MB GPU at 1600×900, −75 MB at 1080p, ×2.25 at render ratio 1.5.
- Worker: flow fields are 4·NC² B each, up to 97 cached plus those units hold: valley 147 KB, Dune Sea 332 KB (≈32 MB), Steppe 462 KB (≈45 MB). Unchanged (the cache size is behaviour).
- Dial queue scratch grows on demand (starts at N ints).
- Terrain snapshot traffic is down ~5–17× (above). This was also the main thread's biggest transient allocation (a full Float32 RGBA terrain per crater burst).
- Leak check (`node scripts/tester/perf_leak.mjs 5321 10`): Dune Sea 6-AI FFA spectate at 4× for 10 wall-minutes (40 game-minutes, up to 295 units), forced GC before each 30 s sample. JS heap 17.7 → 18.9 MB (flat, 18.1–19.7 range). DOM nodes 4009 → 4015, three textures 25 (constant), geometries 149 → 200 (plateaus once the base buildings exist). Wrecks capped at 40, the client event queue drains to 0, the unitById map tracks live units. No leaks found.

## 6. Ranked render/shader plan (remaining)

| # | item | expected | risk |
|---|---|---|---|
| 1 | Shadow map split: cache static casters (buildings, vegetation, props) in a map re-rendered only when the sun moves past a threshold, the snapped window shifts or a building changes; draw only units/debris each update | −1 to −2 ms GPU and ~130 draw calls on shadow frames (high) | medium |
| 2 | Cut draw calls: merge per-kind unit/wreck InstancedMeshes (many sit at count 0 but are still traversed and culled), skip `visible=false` for empty meshes | −0.5 to −1 ms CPU | low |
| 3 | Resolve only depth after the opaque pass (blit depth only; the colour resolve is wasted) | −0.2 to −0.4 ms GPU at MSAA | medium (three internals) |
| 4 | Terrain texture split: R32F height + RGBA8 scorch/rubble/paved instead of RGBA32F | ¾ less terrain texture memory/bandwidth, −0.1 to −0.3 ms | low |
| 5 | Particles: mediump, smaller near-camera quads, cap overdraw in big smoke columns | −0.3 to −1 ms in battles | low-medium (look) |
| 6 | Remaining 68 bufferSubData/frame: pack per-instance team/anim into fewer attributes | −0.5 ms CPU | low |
| 7 | Depth copy at MSAA: soft particles can read the resolved depth texture directly; keep the R32F copy only for ink | −0.1 ms | low |
| 8 | Precompile programs on quality switch (`renderer.compileAsync`) | removes hitch | low |
