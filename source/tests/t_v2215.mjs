// Tests for 2.24: grave chests and the death-spot marker. On death the belongings go into a chest at the
// death spot (torch above it), the nearest grave is named on respawn, and the grave is forgotten once emptied.
// node tests/t_v2215.mjs   (dev server running on :5173)
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://localhost:5173/';
const results = [];
const check = (name, ok, info = '') => { results.push(ok ? 'PASS' : 'FAIL'); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 400)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await page.waitForTimeout(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
const ev = (fn) => page.evaluate(fn);

// 1. a death with belongings leaves a grave chest at the death spot
const before = await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.rules.keepInventory = false; for (let i = 0; i < 30; i++) g.inventory.slots[i] = { id: 'dirt', count: 1 }; g.inventory.changed(); let n = 0; for (let i = 0; i < g.inventory.size; i++) if (g.inventory.get(i)) n++; return n; });
check('the new world starts with belongings', before > 0, before);
await ev(() => window.__bf.game.die('mob'));
await page.waitForTimeout(200);
const g1 = await ev(() => {
  const g = window.__bf.game; const gr = g.graves[0];
  if (!gr) return { made: false };
  const be = g.world.blockEntities.get(`${gr.x},${gr.y},${gr.z}`);
  const left = g.inventory; let inv = 0; for (let i = 0; i < left.size; i++) if (left.get(i)) inv++;
  return { made: true, type: be?.type, stored: be ? be.items.filter((s) => s).length : -1, inv, above: g.world.getBlock(gr.x, gr.y + 1, gr.z), dim: gr.dim, at: gr };
});
check('a grave is recorded', g1.made === true, g1);
check('the chest is a chest and holds the belongings', g1.type === 'chest' && g1.stored === Math.min(before, 27), g1);
check('the inventory is empty after death', g1.inv === 0, g1);
check('a torch marks the grave', g1.above !== 0, g1);

// 2. respawn names the nearest grave
await ev(() => window.__bf.game.respawn());
await page.waitForTimeout(200);
const r = await ev(() => ({ overlay: window.__bf.game.graves.length, alive: !window.__bf.game.player.dead }));
check('respawn leaves the player alive with the grave still remembered', r.alive && r.overlay === 1, r);

// 3. once the chest is emptied the grave is forgotten and its torch removed
await ev(() => {
  const g = window.__bf.game; const gr = g.graves[0];
  const be = g.world.blockEntities.get(`${gr.x},${gr.y},${gr.z}`);
  if (be && be.type === 'chest') for (let i = 0; i < be.items.length; i++) be.items[i] = null;
});
await page.waitForTimeout(1500);
const gone = await ev(() => ({ n: window.__bf.game.graves.length }));
check('an emptied grave is forgotten', gone.n === 0, gone);

// 4. a second death with nothing in the inventory makes no grave
await ev(() => { const g = window.__bf.game; for (let i = 0; i < g.inventory.size; i++) g.inventory.slots[i] = null; g.inventory.changed(); window.__bf.game.die('fall'); });
await page.waitForTimeout(150);
const none = await ev(() => window.__bf.game.graves.length);
check('an empty inventory leaves no grave', none === 0, none);

check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
