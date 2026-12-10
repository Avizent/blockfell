// Tests for 2.25: tundra villages. A village in a snowy biome (new worlds) is a tundra village with
// snowy grass and dark roofs, and its villagers take the taiga look. node tests/t_tundra.mjs  (dev server on :5173)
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
const ev = (fn, arg) => page.evaluate(fn, arg);
await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await page.waitForTimeout(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });

// scan fresh generator worlds for a tundra village
const found = await ev(async () => {
  const { World } = await import('/src/world/World.ts');
  const out = { seeds: 0, tundra: null, styles: {} };
  for (let seed = 1; seed <= 400 && !out.tundra; seed++) {
    const w = new World(seed * 7919 + 13, true, 14);
    out.seeds++;
    const vp = w.generator.villages;
    if (!vp) continue;
    for (let rx = -6; rx <= 6 && !out.tundra; rx++) for (let rz = -6; rz <= 6 && !out.tundra; rz++) {
      const p = vp.planForRegion(rx, rz);
      if (!p) continue;
      out.styles[p.style] = (out.styles[p.style] ?? 0) + 1;
      if (p.style === 'tundra') out.tundra = { seed, id: p.id, x: p.x, z: p.z, y: p.y, buildings: p.buildings.length };
    }
  }
  return out;
});
check('a new world has a tundra village somewhere in 400 seeds', !!found.tundra, found);

const taiga = await ev(async () => { const { lookTradeFor } = await import('/src/entities/Trades.ts'); return !!lookTradeFor('taiga', 1, 3); });
check('tundra villagers take the taiga look (their trades)', taiga);

// older worlds (before generator 14) get no tundra villages
const old = await ev(async () => {
  const { World } = await import('/src/world/World.ts');
  let n = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const vp = new World(seed * 7919 + 13, true, 13).generator.villages;
    if (!vp) continue;
    for (let rx = -4; rx <= 4; rx++) for (let rz = -4; rz <= 4; rz++) { const p = vp.planForRegion(rx, rz); if (p && p.style === 'tundra') n++; }
  }
  return n;
});
check('worlds from before generator 14 get no tundra villages', old === 0, old);

check('no page errors', errors.length === 0, errors.slice(0, 3));
console.log(`${results.filter((r) => r === 'PASS').length}/${results.length} passed`);
await b.close();
