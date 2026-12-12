# Visual overhaul plan

Goal: the game must look clearly better **at gameplay zoom**, not only in close-ups. Every step is judged on side-by-side screenshots from fixed camera positions, day and night, against the previous step.

## Method
- **Harness first** (step 0): one Playwright script `scripts/tester/shots.mjs <outDir> <tag>` that loads fixed scenarios (valley day, city night, dunes day, highlands dusk; same seeds/cameras as `screenshots/10-*`), waits for a fixed sim time, freezes time-driven shaders, and saves PNGs + a JSON of FPS / draw calls / triangles on high and low. Chromium with `--mute-audio`. Every later step runs it before/after and builds a side-by-side with `magick … +append`.
- One step per agent, executed in order; each step must show a visible gain at gameplay zoom or be reverted.
- Budgets: high quality ≥ 60 fps at 1600×900 on the dev machine; low quality unchanged.

## Steps
1. **Lighting & grade** — warmer sun, cooler sky ambient (hemisphere), stronger key/fill contrast, per-biome colour grade (desert warm, temperate neutral-green, urban cool-steel); fix the bluish day tint; switch tone mapping to AgX or a tuned ACES. Files: `src/render/stage.ts`.
2. **Ambient occlusion** — screen-space AO (three's GTAOPass or an N8AO-style pass) on high, plus a cheap heightmap horizon AO baked into the terrain for low. Files: `stage.ts`, `materials.ts` (terrain).
3. **Shadows** — tighter cascades / higher resolution near the camera, softer penumbra (PCF soft), correct bias (no acne at night). Files: `stage.ts`.
4. **Atmosphere** — height fog and distance haze (aerial perspective), sun shafts at dawn/dusk, drifting dust/ash particles near the camera. Files: `stage.ts`, `fx.ts`.
5. **Unit & building readability** — team-coloured rim/outline on units, thicker ink silhouette for units than terrain, ground selection decals, slight unit scale-up if needed; buildings get stronger roof/wall value contrast. Files: `stage.ts` (ink), `unitModels.ts` material, `worldView.ts`.
6. **Night** — moonlight key with real contrast, emissive windows + street-light pools feeding bloom, muzzle flashes and explosions lighting the ground (pooled lights in `fog.ts`), fog-of-war darker but readable. Files: `stage.ts`, `fog.ts`, `materials.ts`.
7. **Effects** — bigger layered explosions (flash, fireball, shockwave ring, debris, lingering smoke column), burning wrecks, glowing tracers, dust kicked by vehicles. Files: `fx.ts`, `points.ts`.
8. **Terrain at distance** — large-scale tonal variation and baked slope shading so fields don't read flat from the default camera. Files: `materials.ts` (terrain).
9. **Final grade pass** — vignette, subtle sharpening (CAS), check every map day/night, low vs high.

## Orchestration
The orchestrator (main session) runs one cheaper agent (Sonnet) per step with: the step text, the harness command, the files it owns, and the rule "show before/after side-by-sides; revert if no visible gain". The orchestrator reviews each side-by-side before starting the next step and commits each accepted step to `main`.
