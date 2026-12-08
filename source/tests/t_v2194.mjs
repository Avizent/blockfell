// Tests for 2.19.4 (STAR_GEN_VERSION 2): the Starfall ruin on the Starhollow's outer islands.
// node tests/t_v2194.mjs   (dev server running on :5173)
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://localhost:5173/';
const results = [];
const check = (name, ok, info = '') => { results.push(ok ? 'PASS' : 'FAIL'); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 500)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
const r = await page.evaluate(async () => {
  const S = await import('/src/world/Starhollow.ts');
  const C = await import('/src/world/constants.ts');
  const reg = await import('/src/world/BlockRegistry.ts');
  const seed = 987654;
  const gen = new S.StarGenerator(seed, { structures: true });
  const cache = new Map();
  const chunk = (cx, cz) => { const k = cx + ',' + cz; if (!cache.has(k)) cache.set(k, gen.generateChunk(cx, cz)); return cache.get(k); };
  const at = (x, y, z) => chunk(Math.floor(x / 16), Math.floor(z / 16)).blocks[C.localIndex(((x % 16) + 16) % 16, y, ((z % 16) + 16) % 16)];
  const ruins = [];
  for (let cx = -14; cx <= 14; cx++) for (let cz = -14; cz <= 14; cz++) {
    for (const c of chunk(cx, cz).containers) if (c.loot === 'ruin_star') ruins.push(c);
  }
  if (!ruins.length) return { found: 0 };
  const w = ruins[0];
  const isl = { x: w.x + 3, z: w.z + 2, y0: w.y - 1 };
  const B = reg;
  const chestHere = at(w.x, w.y, w.z) === B.CHEST[0];
  const floor = at(isl.x, isl.y0, isl.z) === B.STARSTONE_BRICKS;
  const doorway = [1, 2, 3].every((h) => at(isl.x, isl.y0 + h, isl.z + 6) === B.AIR);
  const wall = at(isl.x + 6, isl.y0 + 2, isl.z) === B.STARSTONE_BRICKS;
  const partition = at(isl.x, isl.y0 + 2, isl.z - 3) === B.STARSTONE_BRICKS;
  const gap = at(isl.x, isl.y0 + 2, isl.z) === B.AIR;
  const lamp = at(isl.x - 5, isl.y0 + 1, isl.z - 5) === B.GLIMMERSTONE;
  const statue = at(isl.x - 2, isl.y0 + 2, isl.z + 5) === B.STARSTONE_BRICKS && at(isl.x - 2, isl.y0 + 3, isl.z + 5) === B.GLIMMERSTONE && at(isl.x + 2, isl.y0 + 2, isl.z - 5) === B.STARSTONE_BRICKS;
  const path = at(isl.x, isl.y0 + 1, isl.z + 5) === B.AIR && at(isl.x, isl.y0 + 1, isl.z + 1) === B.AIR;
  const interiorClear = at(isl.x - 4, isl.y0 + 2, isl.z + 4) === B.AIR;
  const kinds = [...new Set(ruins.map((c) => c.loot))];
  const other = [...cache.values()].flatMap((c) => c.containers).filter((c) => c.loot === 'starfall').length;
  return { found: ruins.length, chestHere, floor, doorway, wall, partition, gap, lamp, statue, path, interiorClear, kinds, other, version: S.STAR_GEN_VERSION };
});
check('the generator makes Starfall ruins (v3)', r.found > 0 && r.version === 3, r);
if (r.found) {
  check('the ruin cache chest is where the ruin says', r.chestHere, r);
  check('the ruin floor is solid Starstone Bricks', r.floor, r);
  check('the south doorway is open (three high)', r.doorway, r);
  check('the outer wall is built', r.wall, r);
  check('the divider wall is built across the north half, with the middle open', r.partition && r.gap, r);
  check('Glimmerstone lamps in the corners', r.lamp, r);
  check('guardian statues stand either side of the doorway and the north wall, and the way through is clear', r.statue && r.path, r);
  check('the room inside is clear of island rock', r.interiorClear, r);
  check('ruins hold only the cache and ordinary Starfall chests', r.kinds.every((k) => k === 'ruin_star' || k === 'starfall'), r.kinds);
}
check('no page errors', errors.length === 0, errors);
const failed = results.filter((x) => x === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await b.close();
process.exit(failed ? 1 : 0);
