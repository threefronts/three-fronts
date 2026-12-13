export const meta = {
  name: 'improve-loop',
  description: 'One self-improvement iteration of the Three Fronts RTS: 5 beta testers + visual judge, triage, fix in parallel, verify',
  whenToUse: 'Run repeatedly (args: {loop, notes, deferred}) to polish visuals, gameplay/immersion, UI controls, bugs and balance',
  phases: [
    { title: 'Test', detail: 'beta testers + visual judge in parallel, one focus each' },
    { title: 'Triage', detail: 'merge, dedup, split into file-disjoint work packages' },
    { title: 'Fix', detail: 'one fixer per work package' },
    { title: 'Verify', detail: 'tsc, vitest, browser smoke test, repair regressions' },
  ],
}

const A = args || {}
const LOOP = A.loop || 1
const NOTES = A.notes || ''
const DEFERRED = (A.deferred || []).join('\n- ')
const QA = `/Users/stevengiesel/Desktop/battlefield/.qa/loop${LOOP}`
const CONTEXT = `This is improvement loop ${LOOP}. Screenshots/scripts go in ${QA}/<your-focus>/.
${NOTES ? `Orchestrator notes for this loop:\n${NOTES}\n` : ''}${DEFERRED ? `Open items deferred from earlier loops (re-check, still valid?):\n- ${DEFERRED}\n` : ''}`

const FINDINGS = {
  type: 'object',
  properties: {
    findings: { type: 'array', items: { type: 'object', properties: {
      priority: { type: 'string', enum: ['P1', 'P2', 'P3'] },
      title: { type: 'string' },
      evidence: { type: 'string' },
      cause: { type: 'string', description: 'root cause with file:line if known' },
      fix: { type: 'string' },
      files: { type: 'array', items: { type: 'string' } },
    }, required: ['priority', 'title', 'evidence', 'fix', 'files'] } },
    verified: { type: 'array', items: { type: 'string' } },
  },
  required: ['findings', 'verified'],
}

const FOCI = [
  { key: 'visual', agent: 'visual-judge', port: 5201, prompt: `Focus: VISUAL FIDELITY & ANIMATION (run your judge procedure with scripts/tester/judge-shots.mjs; loop tag loop${LOOP}). Do all rotating/animated parts move? Do buildings under construction look good and show rising hp? Can we increase visual fidelity? Judge terrain, water, cities/buildings, unit and building models (poly detail, silhouettes, readability at game zoom), lighting day and night, fog of war (look for z-fighting/flicker, especially at night), particles/explosions, post-processing, the attract-mode menu background. Propose concrete shader/model/material upgrades (new shaders, adopting known techniques, better geometry) that fit the graphic-novel cel style. Check perf impact (FPS, draw calls, triangles via window.__game.stage.renderer.info) on high and low quality.` },
  { key: 'gameplay', port: 5202, prompt: `Focus: GAMEPLAY & IMMERSION. Play real games as a human (scripted via window.__game) on several maps and factions, and spectate AI games. Is there enough to offer (units, buildings, defenses, tech tree depth, powers, maps)? Do actions make sense and give feedback (construction, production, combat, capture, veterancy, garrison, tunnels, announcer, sound)? Does the tech tree make sense (e.g. tunnels need barracks, war factory needs supply)? Is pacing good (time to first fight, game length)? Is the economy generous enough? Is there no overall unit cap? Suggest the highest-impact additions.` },
  { key: 'ui', port: 5203, prompt: `Focus: UI CONTROLS & UX. Evaluate the main menu (live attract background, settings incl. graphics/sound), lobby (game speed, day/night, map/faction/team setup, spectate), in-game HUD, command card, hotkeys (conflicts? discoverable?), tooltips, lock reasons for prerequisites, selection/box-select/control groups, camera controls (pan/zoom/rotate/edge scroll), minimap, rally points, pause menu, game-over screen, spectator panel and time controls. Find anything confusing, missing (e.g. control groups Ctrl+1..9, double-click select same type, queue shift-orders), unresponsive, overlapping or unreadable at 1280x720 and 1920x1080.` },
  { key: 'bugs', port: 5204, prompt: `Focus: BUGS, SOUND & BALANCE. Hunt crashes, console errors, stuck units, pathing failures, AI stalls, desyncs between sim and render, broken restart/quit flows. SOUND (sample-based CC0 sounds in public/sfx, no voice): test the real flow title -> lobby -> game (sessionStorage launch + reload) and ?auto=1 in a --mute-audio browser, attach an AnalyserNode to the Sfx output (window.__game.ctx.sfx) to measure actual signal on combat/production/alert events, check for 404/decode errors, clipping in big fights, silence in attract/spectator mode, volume setting persistence. BALANCE: run headless sims (npm run sim -- --ai hard,medium --map <id> --games N; scripts/tester/*.ts) across maps and factions: win-rate skew per faction, game length (stalls hitting the time cap?), unit usage, any dominant/useless unit or building, economy pacing.` },
  { key: 'progression', port: 5205, prompt: `Focus: PROGRESSION & ECONOMY SYSTEMS. Upgrades/research (every upgrade: does it apply to EXISTING units, is the price/time sensible, do UI lock reasons and progress work, can it be bought during a fight), passive-income buildings (Market etc.: payback time vs. risk, snowball danger), unit abilities (horde bonus, howitzer deploy, faction powers), construction health ramp (new buildings start at ~0.1 % hp and gain hp as built; damage during construction persists; builders can repair) — try to break it: damage a site mid-build, sell a site, build with several builders, build while under attack. Judge whether each faction feels different and whether tech choices matter. Headless sims across factions with the AI: which upgrades/buildings does the AI never use?` },
  { key: 'campaign', port: 5206, prompt: `Focus: CAMPAIGN. Play each mission (title -> CAMPAIGN, and ?auto=1&mission=<id>; scripts/tester/campaign.ts for headless runs): briefing readability, objective tracker, hint banners, scripted waves, win/lose triggers (can a mission soft-lock, be won by cheese, or fail unfairly?), difficulty curve across the 6 missions, retry/next flow, persistence of progress in localStorage, result overlay. Report bugs and tuning with concrete numbers.` },
]

const common = `You are a beta tester. Test the CURRENT state of /Users/stevengiesel/Desktop/battlefield. Run your own dev server with \`npx vite --port PORT --strictPort --bypass-lock\` in the background and kill it when done. Report findings via the structured output; be concrete, prioritized, max ~12 findings, include file paths each fix would touch.\n${CONTEXT}`

phase('Test')
const reports = await parallel(FOCI.map((f) => () =>
  agent(`${common.replace('PORT', String(f.port))}\n${f.prompt}`, { label: `test:${f.key}`, phase: 'Test', agentType: f.agent || 'beta-tester', schema: FINDINGS })
    .then((r) => ({ key: f.key, ...r }))))
const ok = reports.filter(Boolean)
const total = ok.reduce((n, r) => n + r.findings.length, 0)
log(`${total} findings from ${ok.length}/${FOCI.length} testers`)
if (!total) return { loop: LOOP, fixed: [], deferred: A.deferred || [], note: 'no findings' }

phase('Triage')
const PLAN = {
  type: 'object',
  properties: {
    packages: { type: 'array', maxItems: 5, items: { type: 'object', properties: {
      name: { type: 'string' },
      files: { type: 'array', items: { type: 'string' }, description: 'files this package may edit; disjoint from other packages' },
      tasks: { type: 'array', items: { type: 'string' }, description: 'self-contained task descriptions with evidence, cause and fix' },
    }, required: ['name', 'files', 'tasks'] } },
    deferred: { type: 'array', items: { type: 'string' } },
  },
  required: ['packages', 'deferred'],
}
const plan = await agent(`You are the lead developer triaging beta-test findings for the Three Fronts RTS in /Users/stevengiesel/Desktop/battlefield (read README.md; skim the files findings name to judge them). Findings by focus area:\n${JSON.stringify(ok, null, 1)}\n\nMerge duplicates, drop wrong or low-value items, and pick the highest-impact set that 5 developers can finish in one session (P1s first; aim for a balanced mix of visual/animation, gameplay/progression, campaign, UI controls and bugs/balance; visual-judge regressions are P1). Split them into at most 5 work packages whose editable file sets are DISJOINT (files used by more than one package must go to exactly one package). Each task must be self-contained (evidence, root cause, fix). Put everything else in deferred as one-line items.${A.features ? `\n\nMANDATORY feature work for this loop (approved by the user; include all of it, spread across the packages by file area, alongside only the most critical P1 findings; read docs/ideas-inventory.md for the design notes):\n- ${A.features.join('\n- ')}` : ''}`, { label: 'triage', phase: 'Triage', schema: PLAN })

phase('Fix')
const rules = `Rules: other developers edit other files concurrently — edit ONLY the files listed for your package; never use the Write tool on an existing file, only targeted Edit replacements (re-read and retry if an Edit fails). Surgical minimal edits, match the dense code style, no code comments except a non-obvious why. Fix root causes. Don't edit README.md. Use your own dev server on the given port with --bypass-lock if you need a browser check (Playwright like scripts/tester/art.mjs, always with the --mute-audio Chromium flag; close the browser after). Run \`npx tsc --noEmit\` (ignore errors in files you don't own) before finishing. Return a short report: done, not done, how verified.`
const fixes = await parallel(plan.packages.map((p, i) => () =>
  agent(`You are a game developer on the Three Fronts RTS (/Users/stevengiesel/Desktop/battlefield, read README.md). Work package "${p.name}". Files you may edit: ${p.files.join(', ')} (new files under src/ are fine if needed).\nTasks:\n- ${p.tasks.join('\n- ')}\n\n${rules.replace('the given port', `port ${5211 + i}`)}`, { label: `fix:${p.name}`, phase: 'Fix', agentType: 'general-purpose' })
    .then((r) => ({ name: p.name, report: r }))))

phase('Verify')
const verify = await agent(`You verify an improvement loop of the Three Fronts RTS (/Users/stevengiesel/Desktop/battlefield). Fix reports:\n${JSON.stringify(fixes.filter(Boolean), null, 1)}\n\n1. Run \`npx tsc --noEmit\` and \`npx vitest run\`; fix any breakage (targeted Edits only).\n2. Start \`npx vite --port 5220 --strictPort --bypass-lock\`, and with Playwright (see scripts/tester/art.mjs; launch Chromium with --mute-audio, close it after) load the title screen, the lobby, \`?auto=1\` games on 3 different maps, and \`?auto=1&spec=1\`; collect page/console errors and fix regressions. Kill the server after.\n3. Spot-check that each reported fix actually works.\nReturn a concise summary: checks status, regressions fixed, fixes that did not hold.`, { label: 'verify', phase: 'Verify', agentType: 'general-purpose' })

return { loop: LOOP, fixes: fixes.filter(Boolean), deferred: plan.deferred, verify }
