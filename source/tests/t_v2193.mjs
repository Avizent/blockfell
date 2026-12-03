// Tests for 2.19.3: an R (right click) button on the touch controls, for iPad and iPhone.
// node tests/t_v2193.mjs   (dev server running on :5173)
import { chromium } from 'playwright-core';

const URL = process.env.URL || 'http://localhost:5173/';
const results = [];
const check = (name, ok, info = '') => { const s = typeof info === 'string' ? info : JSON.stringify(info); results.push([ok ? 'PASS' : 'FAIL', name]); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : s.slice(0, 600)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const ctx = await b.newContext({
  viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1, isMobile: false, hasTouch: true,
  userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const ev = (fn, a) => page.evaluate(fn, a);
const wait = (ms) => page.waitForTimeout(ms);
const waitFor = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await fn()) return true; } catch {} await wait(200); } return false; };
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id, radiusX: 4, radiusY: 4, force: 1 })) });
const lift = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
const centreOf = async (sel) => { const r = await page.locator(sel).first().boundingBox(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null; };
const tapSel = async (sel) => { const c = await centreOf(sel); await touch('touchStart', [[c[0], c[1]]]); await lift(); await wait(150); };
const input = () => ev(() => { const i = window.__bf.engine.input; return { held: i.mouseIsDown(2), focus: i.gameFocus }; });

await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await wait(600);
await tapSel('[data-testid=btn-singleplayer]');
await tapSel('[data-testid=btn-create-new]');
await page.fill('[data-testid=world-name]', 'R Test');
await page.fill('[data-testid=world-seed]', 'rclick');
await tapSel('[data-testid=btn-create-world]');
await waitFor(async () => (await ev(() => window.__bf?.state().screen)) === 'game', 120000);
await wait(2500);

const hasBtn = await ev(() => !!document.querySelector('[data-testid=touch-rclick]'));
check('the R button is on the touch controls', hasBtn);

const c = await centreOf('[data-testid=touch-rclick]');
if (c) {
  // press and hold: the right mouse button is held
  await touch('touchStart', [[c[0], c[1], 0]]);
  await wait(200);
  const down = await input();
  check('holding R holds the right mouse button', down.held === true, down);
  await lift();
  await wait(200);
  const up = await input();
  check('lifting R releases the right mouse button', up.held === false, up);

  // a tap sends a press (the game sees a right click)
  const pressed = await ev(() => {
    const i = window.__bf.engine.input;
    let seen = false;
    const orig = i.consumeMouse.bind(i);
    i.consumeMouse = (bt) => { if (bt === 2 && orig(bt)) seen = true; return false; };
    return new Promise((res) => {
      const el = document.querySelector('[data-testid=touch-rclick]');
      setTimeout(() => { i.consumeMouse = orig; res(seen); }, 1500);
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 77, isPrimary: false, clientX: 0, clientY: 0 }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 77, clientX: 0, clientY: 0 }));
    });
  });
  check('a tap on R is a right click for the game', pressed === true, { pressed });
} else {
  check('R button has a position', false, 'no bounding box');
}

// the look finger still turns the view while R is on screen
const before = await ev(() => window.__bf.game.player.yaw);
const lx = 600, ly = 200;
await touch('touchStart', [[lx, ly]]);
for (let k = 1; k <= 6; k++) { await touch('touchMove', [[lx + k * 12, ly]]); await wait(30); }
await lift(); await wait(200);
const after = await ev(() => window.__bf.game.player.yaw);
check('the view still turns with a finger away from R', after !== before, { before, after });

const failed = results.filter((r) => r[0] === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
if (errors.length) console.log('page errors:', errors.slice(0, 5));
await b.close();
process.exit(failed ? 1 : 0);
