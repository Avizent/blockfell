// Tests for 2.22: the swamp biome. Generator 15 puts swamp on low, damp ground near sea level;
// swamp ground is mud where it sits lowest and grass on the rises; generator 14 has no swamp.
// node tests/t_v2212.mjs   (dev server running on :5173)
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
  const T = await import('/src/world/TerrainGenerator.ts');
  const BI = await import('/src/world/BiomeSystem.ts');
  const BR = await import('/src/world/BlockRegistry.ts');
  const C = await import('/src/world/constants.ts');
  const out = { version: T.GEN_VERSION, biomeName: BI.BIOMES[BI.BIOME_SWAMP]?.name, swamp15: 0, swamp14: 0, samples: 0, lowMud: 0, lowNotMud: 0, highGrass: 0, highNotGrass: 0, chunkMud: 0, chunkSwamp: 0, chunkSwampCols: 0, neighbours: 0 };
  const g15 = new T.TerrainGenerator(4242, { structures: true });
  const g14 = new T.TerrainGenerator(4242, { structures: true, version: 14 });
  const tmp = { height: 0, biome: 0, mountain: 0, river: 0 };
  for (let x = -1500; x < 1500; x += 7) for (let z = -1500; z < 1500; z += 7) {
    const c = g15.column(x, z, tmp);
    out.samples++;
    if (c.biome === BI.BIOME_SWAMP) {
      out.swamp15++;
      const s = g15.surfaceBlock({ ...c }, false);
      if (c.height <= C.SEA_LEVEL + 2) { out.lowMud += s === BR.MUD ? 1 : 0; out.lowNotMud += s === BR.MUD ? 0 : 1; }
      else { out.highGrass += s === BR.GRASS ? 1 : 0; out.highNotGrass += s === BR.GRASS ? 0 : 1; }
    }
    if (g14.column(x, z, tmp).biome === BI.BIOME_SWAMP) out.swamp14++;
  }
  // a generated chunk that holds swamp columns should show mud on its surface
  outer: for (let cx = -40; cx < 40; cx++) for (let cz = -40; cz < 40; cz++) {
    const ch = g15.generateChunk(cx, cz);
    let n = 0, mud = 0;
    for (let lz = 0; lz < 16; lz++) for (let lx = 0; lx < 16; lx++) {
      const c = g15.column(cx * 16 + lx, cz * 16 + lz, { height: 0, biome: 0, mountain: 0, river: 0 });
      if (c.biome !== BI.BIOME_SWAMP) continue;
      n++;
      if (c.height <= C.SEA_LEVEL + 2 && ch.blocks[C.localIndex(lx, c.height, lz)] === BR.MUD) mud++;
    }
    if (n >= 20) { out.chunkSwampCols += n; out.chunkMud += mud; out.chunkSwamp++; if (out.chunkSwamp >= 3) break outer; }
  }
  return out;
});
check('generator is version 15', r.version === 15, r.version);
check('the swamp biome is named Swamp', r.biomeName === 'Swamp', r.biomeName);
check('swamp appears in generator 15 terrain', r.swamp15 > 0, r);
check('generator 14 has no swamp', r.swamp14 === 0, r.swamp14);
const swampShare = r.swamp15 / r.samples;
check('swamp covers a sensible share of the land (1% to 25%)', swampShare >= 0.01 && swampShare <= 0.25, { share: swampShare, r });
check('low swamp ground is mud', r.lowMud > 0 && r.lowNotMud === 0, r);
check('high swamp ground is grass', r.highGrass > 0 && r.highNotGrass === 0, r);
check('generated swamp chunks show mud on their low ground', r.chunkSwamp > 0 && r.chunkMud > 0, r);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
console.log('swamp share', (swampShare * 100).toFixed(2) + '%', 'low mud', r.lowMud, 'high grass', r.highGrass, 'chunks', r.chunkSwamp, 'mud cols', r.chunkMud, '/', r.chunkSwampCols);
await b.close();
process.exit(passed === results.length ? 0 : 1);
