// Tests for 2.24: grave chests that survive a save and reload, and the fallbacks when the death spot is
// water or lava (a dry neighbour is used; with no dry cell, everything scatters as before).
// node tests/t_v2216.mjs   (dev server running on :5173)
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
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.rules.keepInventory = false; });

// ---- 1. the grave survives a save and a reload
await ev(() => { const g = window.__bf.game; for (let i = 0; i < 30; i++) g.inventory.slots[i] = { id: 'dirt', count: 1 }; g.inventory.changed(); });
await ev(() => window.__bf.game.die('mob'));
const worldId = await ev(() => window.__bf.game.record.id);
const made = await ev(() => window.__bf.game.graves[0] ?? null);
check('a grave exists before the save', !!made, made);
await ev(() => window.__bf.game.save());
await page.waitForTimeout(500);
await page.reload();
await page.waitForFunction(() => (window.__bf.game && window.__bf.game.tickCount > 5) || document.querySelector('[data-testid=btn-singleplayer]'), null, { timeout: 90000 });
if (!(await ev(() => !!(window.__bf.game && window.__bf.game.tickCount > 5)))) {
  await ev((id) => window.__bf.engine.playWorld(id), worldId);
  await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
}
const after = await ev(() => {
  const g = window.__bf.game; const gr = g.graves[0];
  if (!gr) return { has: false };
  const be = g.world.blockEntities.get(`${gr.x},${gr.y},${gr.z}`);
  return { has: true, at: gr, type: be?.type, stored: be ? be.items.filter((s) => s).length : -1, torch: g.world.getBlock(gr.x, gr.y + 1, gr.z) !== 0 };
});
check('after a reload the grave is still remembered', after.has === true && after.at.x === made?.x && after.at.z === made?.z, { after, made });
check('after a reload the chest still holds the 27 stacks', after.type === 'chest' && after.stored === 27, after);
check('after a reload the torch still marks it', after.torch === true, after);

// ---- 2. water at the death spot: a dry neighbour is used
const ids = await ev(async () => {
  const B = await import('/src/world/BlockRegistry.ts');
  return { WATER: B.WATER, LAVA: B.LAVA };
});
await ev(() => {
  const g = window.__bf.game; const p = g.player;
  g.player.health = 20; g.player.dead = false;
  // walk clear of the first grave so the water does not overwrite its chest
  const nx = Math.floor(p.x) + 6, nz = Math.floor(p.z);
  const top = g.world.highestSolid(nx, nz);
  p.setPosition(nx + 0.5, top + 1, nz + 0.5);
  for (let i = 0; i < 30; i++) g.inventory.slots[i] = { id: 'dirt', count: 1 }; g.inventory.changed();
});
const spot = await ev((ids) => {
  const g = window.__bf.game; const p = g.player;
  const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
  g.world.setBlock(bx, by, bz, ids.WATER, 'system');
  g.world.setBlock(bx, by + 1, bz, ids.WATER, 'system');
  return { bx, by, bz };
}, ids);
const before2 = await ev(() => window.__bf.game.graves.length);
await ev(() => window.__bf.game.die('drown'));
const w = await ev((s) => {
  const g = window.__bf.game; const gr = g.graves[g.graves.length - 1];
  if (!gr || g.graves.length === 0) return { made: false };
  const centreIsChest = gr.x === s.bx && gr.y === s.by && gr.z === s.bz;
  return { made: g.graves.length > 0, at: gr, centreIsChest, n: g.graves.length };
}, spot);
check('with water at the centre, a grave is made on a dry neighbour', w.made === true && w.centreIsChest === false && w.n === before2 + 1, { w, before2 });
const wet = await ev((a) => { const g = window.__bf.game; const id = g.world.getBlock(a.at.x, a.at.y, a.at.z); return { id, water: a.water, lava: a.lava }; }, { at: w.at, water: ids.WATER, lava: ids.LAVA });
check('the grave cell is not water or lava', w.made && wet.id !== wet.water && wet.id !== wet.lava, wet);

// ---- 3. lava everywhere around the death spot: no grave, the items scatter as before
await ev(() => { const g = window.__bf.game; g.player.dead = false; g.player.health = 20; for (let i = 0; i < 30; i++) g.inventory.slots[i] = { id: 'dirt', count: 1 }; g.inventory.changed(); });
await ev(() => { const g = window.__bf.game; const p = g.player; const nx = Math.floor(p.x) + 10; const top = g.world.highestSolid(nx, Math.floor(p.z)); p.setPosition(nx + 0.5, top + 1, Math.floor(p.z) + 0.5); });
const cage = await ev((ids) => {
  const g = window.__bf.game; const p = g.player;
  const bx = Math.floor(p.x), by = Math.floor(p.y), bz = Math.floor(p.z);
  const ring = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  for (const [dx, dz] of ring) for (const dy of [-1, 0, 1, 2]) g.world.setBlock(bx + dx, by + dy, bz + dz, ids.LAVA, 'system');
  return true;
}, ids);
const beforeLava = await ev(() => window.__bf.game.graves.length);
await ev(() => window.__bf.game.die('lava'));
const afterLava = await ev(() => window.__bf.game.graves.length);
check('with lava all around, no grave is made', afterLava === beforeLava, { beforeLava, afterLava });
const scattered = await ev(() => { const g = window.__bf.game; let n = 0; for (let i = 0; i < g.inventory.size; i++) if (g.inventory.get(i)) n++; return n; });
check('with lava all around, the inventory is still emptied', scattered === 0, scattered);

check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
