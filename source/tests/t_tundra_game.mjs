// Tests for 2.25: a tundra village is built in a real world. Finds a seed whose new world has a tundra
// village near spawn, creates that world through the menu, walks there, and checks the village is built
// (snowy grass and blocks around its well). node tests/t_tundra_game.mjs  (dev server on :5173)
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

// 1. find a numeric seed whose new world has a tundra village within 6 regions of spawn
const pick = await page.evaluate(async () => {
  const { World } = await import('/src/world/World.ts');
  for (let seed = 1; seed <= 60; seed++) {
    const w = new World(seed, true, 14);
    for (let rx = -6; rx <= 6; rx++) for (let rz = -6; rz <= 6; rz++) {
      const p = w.generator.villages?.planForRegion(rx, rz);
      if (p && p.style === 'tundra') return { seed, x: p.x, y: p.y, z: p.z, buildings: p.buildings.length };
    }
  }
  return null;
});
check('a seed near 1-60 has a tundra village within 6 regions of spawn', !!pick, pick);
if (!pick) { await b.close(); process.exit(1); }

// 2. create that world through the menu
await page.click('[data-testid=btn-singleplayer]');
await page.click('[data-testid=btn-create-new]');
await page.fill('[data-testid=world-seed]', String(pick.seed));
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'creative'; g.player.flying = true; g.rules.doMobSpawning = false; });

// 3. walk to the village and wait for its chunks
await ev(([x, y, z]) => { const g = window.__bf.game; g.teleport(x + 0.5, y + 12, z + 0.5); }, [pick.x, pick.y, pick.z]);
const loaded = await page.waitForFunction(() => { const s = window.__bf.state().chunks; return s.genQueued === 0 && s.meshQueued === 0 && s.inflight === 0; }, null, { timeout: 120000 }).then(() => true, () => false);
check('the village area has loaded', loaded);

// 4. the village is built: snowy grass and village blocks around its well
const built = await ev(async ([x, y, z]) => {
  const bf = window.__bf;
  const B = await import('/src/world/BlockRegistry.ts');
  let snowy = 0, solid = 0; const hist = {};
  for (let dx = -10; dx <= 10; dx++) for (let dz = -10; dz <= 10; dz++) {
    const top = window.__bf.game.world.highestSolid(x + dx, z + dz);
    if (top < 1) continue;
    const tb = bf.getBlock(x + dx, top, z + dz); hist[tb] = (hist[tb] ?? 0) + 1;
    if (tb === 'snowy_grass') snowy++;
    solid++;
  }
  let builtBlocks = 0;
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) for (let dy = 1; dy <= 5; dy++) {
    const id = bf.getBlock(x + dx, y + dy, z + dz);
    if (id !== 'air') builtBlocks++;
  }
  const rx = Math.floor(x / 320), rz = Math.floor(z / 320);
  const pl = window.__bf.game.world.generator.villages.planForRegion(rx, rz);
  const well = pl.buildings[0];
  const ring = [];
  for (const yy of [well.y, well.y - 1]) { const row = []; for (let xx = well.x0 - 1; xx <= well.x0; xx++) row.push(bf.getBlock(xx, yy, well.z0 - 1)); ring.push(row); }
  return { snowy, solid, builtBlocks, hist, well: { x0: well.x0, z0: well.z0, y: well.y, kind: well.kind }, ring, snowyId: B.SNOWY_GRASS };
}, [pick.x, pick.y, pick.z]);
const grass = built.hist.grass ?? 0;
check('the tundra village ground is snowy grass', built.snowy >= 40 && built.snowy >= grass, built);
check('the village has buildings around its centre', built.builtBlocks > 40, built);
check('no page errors', errors.length === 0, errors.slice(0, 3));
console.log(`${results.filter((r) => r === 'PASS').length}/${results.length} passed`);
await b.close();
