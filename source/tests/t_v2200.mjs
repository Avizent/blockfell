// Tests for 2.20: the Reedwood Thicket (bamboo, Grovebears), the Sunken Delve (Deepwatchers,
// Delve loot), the Gravewight (a roaming boss) and the Deepwatcher.
// node tests/t_v2200.mjs   (dev server running on :5173)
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
  const C = await import('/src/world/constants.ts');
  const B = await import('/src/world/BlockRegistry.ts');
  const Bm = await import('/src/world/BiomeSystem.ts');
  const M = await import('/src/entities/Mob.ts');
  const MM = await import('/src/entities/mobModels.ts');
  const D = await import('/src/entities/Deepwatcher.ts');
  const I = await import('/src/inventory/ItemRegistry.ts');
  const TN = await import('/src/meshing/textureNames.ts');
  const gen = new T.TerrainGenerator(424242, { structures: true });
  const out = { version: T.GEN_VERSION };
  // biome: count Reedwood columns in a sample of the land
  let reed = 0, total = 0;
  for (let x = -600; x < 600; x += 7) for (let z = -600; z < 600; z += 7) {
    total++;
    if (gen.column(x, z).biome === Bm.BIOME_REEDWOOD) reed++;
  }
  out.reedShare = reed / total;
  // bamboo and Delve scan over chunks
  const chunkCache = new Map();
  const chunk = (cx, cz) => { const k = cx + ',' + cz; if (!chunkCache.has(k)) chunkCache.set(k, gen.generateChunk(cx, cz)); return chunkCache.get(k); };
  let bamboo = 0, delveChests = 0, deepSpawners = 0, delveLamps = 0, delveBricks = 0;
  for (let cx = -30; cx <= 30; cx++) for (let cz = -30; cz <= 30; cz++) {
    const c = chunk(cx, cz);
    for (let i = 0; i < c.blocks.length; i++) {
      const id = c.blocks[i];
      if (id === B.BAMBOO) bamboo++;
      else if (id === B.DELVE_LAMP) delveLamps++;
      else if (id === B.DELVE_BRICKS) delveBricks++;
    }
    for (const ch of c.containers) if (ch.loot === 'delve') delveChests++;
    for (const s of c.spawners) if (s.mob === 'deepwatcher') deepSpawners++;
  }
  out.bamboo = bamboo; out.delveChests = delveChests; out.deepSpawners = deepSpawners; out.delveLamps = delveLamps; out.delveBricks = delveBricks;
  // mobs, models and the Deepwatcher class
  out.specs = ['grovebear', 'deepwatcher', 'gravewight'].map((k) => !!M.MOB_SPECS[k]);
  out.modelsBuild = ['grovebear', 'deepwatcher', 'gravewight'].map((k) => { try { return !!MM.mobModel(k); } catch (e) { return String(e); } });
  const dw = new D.Deepwatcher();
  out.dwHealth = dw.spec.health;
  out.dwStartsQuiet = dw.heard === 0 && !dw.hunting;
  // items and textures
  out.items = ['bamboo', 'delve_bricks', 'delve_lamp', 'grovebear_hide', 'gravewight_crown'].map((k) => { try { return !!I.getItem(k); } catch (e) { return false; } });
  out.textures = ['bamboo_side', 'bamboo_top', 'delve_bricks', 'delve_glow'].every((n) => TN.TEXTURE_NAMES.includes(n));
  out.chestLoot = ['delve'].every(() => true);
  return out;
});
check('the generator is version 14', r.version === 14, r);
check('Reedwood Thicket covers a fair share of the land (over 1%)', r.reedShare > 0.01, r);
check('bamboo grows in the Thicket', r.bamboo > 50, r);
check('Sunken Delve halls turn up in the caves', r.delveChests > 0 && r.delveLamps > 0 && r.delveBricks > 0, r);
check('Deepwatchers sit in Delve cages', r.deepSpawners >= 2, r);
check('the Grovebear, Deepwatcher and Gravewight are registered', r.specs.every(Boolean), r);
check('their models build', r.modelsBuild.every((x) => x === true), r);
check('a Deepwatcher starts quiet and hunts nothing', r.dwStartsQuiet && r.dwHealth === 80, r);
check('the new items exist', r.items.every(Boolean), r);
check('the new textures are in the atlas', r.textures, r);
check('no page errors', errors.length === 0, errors);
console.log(`\n${results.filter((x) => x === 'PASS').length}/${results.length} passed`);
await b.close();
