// Regression for issue #1 (white battlefield): NaN/Inf in the HDR scene target gets smeared over the screen by bloom.
// Metal hides undefined GLSL results, so this runs on SwiftShader, which behaves like D3D/Vulkan drivers.
// Usage: node scripts/tester/nan_frame.mjs [baseUrl] [maps]   (needs `npm run dev` running)
import { chromium } from '/Users/stevengiesel/.npm/_npx/e41f203b7505f1fb/node_modules/playwright-core/index.mjs';
const BASE = process.argv[2] ?? 'http://localhost:5173', MAPS = (process.argv[3] ?? 'fordland,dunes,valley').split(',');
const b = await chromium.launch({ headless: false, executablePath: process.env.HOME + '/Library/Caches/ms-playwright/chromium-1255/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--window-size=1300,800'] });
let failed = false;
for (const map of MAPS) {
  const p = await (await b.newContext({ viewport: { width: 1200, height: 750 } })).newPage();
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto(`${BASE}/?auto=1&q=high&map=${map}`); await p.waitForFunction(() => window.__game, null, { timeout: 240000 });
  await p.waitForFunction(() => !document.body.innerText.includes('DEPLOYING'), null, { timeout: 240000 }); await p.waitForTimeout(5000);
  const bad = await p.evaluate(() => {
    const st = window.__game.stage, rt = st.rt, a = new Uint16Array(rt.width * rt.height * 4);
    st.renderer.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, a);
    let n = 0; for (let i = 0; i < a.length; i++) if ((a[i] & 0x7c00) === 0x7c00) n++;
    return n;
  });
  console.log(`${bad ? 'FAIL' : 'ok  '} ${map}: ${bad} NaN/Inf channels in the scene target`);
  failed ||= bad > 0; await p.context().close();
}
await b.close(); process.exit(failed ? 1 : 0);
