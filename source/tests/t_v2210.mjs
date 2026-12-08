// Tests for 2.21: gold, redstone, lapis and diamond ore (tiered), diamond tools (tier 3),
// granite, diorite and andesite, the Shield, and generator 13.
// node tests/t_v2210.mjs   (dev server running on :5173)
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
  const B = await import('/src/world/BlockRegistry.ts');
  const I = await import('/src/inventory/ItemRegistry.ts');
  const TN = await import('/src/meshing/textureNames.ts');
  const S = await import('/src/render/itemSprites.ts');
  const out = { version: T.GEN_VERSION };
  const blk = (k) => { try { return B.blockByKey(k); } catch { return null; } };
  out.blocks = {};
  for (const k of ['gold_ore', 'redstone_ore', 'lapis_ore', 'diamond_ore', 'granite', 'diorite', 'andesite']) {
    const d = blk(k);
    out.blocks[k] = d ? { id: d.id, minTier: d.minTier, tex: d.tex, drops: d.drops } : null;
  }
  const item = (id) => { try { return I.getItem(id); } catch { return null; } };
  out.items = {};
  for (const id of ['raw_gold', 'gold_ingot', 'redstone', 'lapis_lazuli', 'diamond', 'shield', 'diamond_pickaxe', 'diamond_sword', 'diamond_spear', 'granite', 'diorite', 'andesite']) {
    const d = item(id);
    out.items[id] = d ? { kind: d.kind, tier: d.tool?.tier ?? null, attack: d.attack ?? null, durability: d.durability ?? null } : null;
  }
  out.textures = {};
  for (const t of ['gold_ore', 'redstone_ore', 'lapis_ore', 'diamond_ore', 'granite', 'diorite', 'andesite']) out.textures[t] = TN.TEXTURE_NAMES.includes(t);
  out.sprites = {};
  for (const s of ['shield', 'diamond', 'raw_gold', 'gold_ingot', 'redstone', 'lapis_lazuli', 'diamond_pickaxe']) out.sprites[s] = !!S.SPRITES[s];
  // generated worlds: the new ores and stone variants appear in generator 13
  const gen = new T.TerrainGenerator(31337, { structures: false });
  const count = { gold_ore: 0, redstone_ore: 0, lapis_ore: 0, diamond_ore: 0, granite: 0, diorite: 0, andesite: 0 };
  const ids = Object.fromEntries(Object.keys(count).map((k) => [blk(k)?.id, k]));
  for (let cx = -12; cx <= 12; cx++) for (let cz = -12; cz <= 12; cz++) {
    const c = gen.generateChunk(cx, cz);
    const bl = c.blocks ?? c;
    for (let i = 0; i < bl.length; i++) { const k = ids[bl[i]]; if (k) count[k]++; }
  }
  out.count = count;
  // old generators do not place them
  const old = new T.TerrainGenerator(31337, { structures: false, version: 12 });
  let oldNew = 0;
  for (let cx = -4; cx <= 4; cx++) for (let cz = -4; cz <= 4; cz++) {
    const c = old.generateChunk(cx, cz);
    const bl = c.blocks ?? c;
    for (let i = 0; i < bl.length; i++) if (ids[bl[i]]) oldNew++;
  }
  out.oldNew = oldNew;
  return out;
});
check('generator is version 14', r.version === 14, r.version);
const B0 = r.blocks;
check('gold ore needs an iron pickaxe (tier 2)', B0.gold_ore && B0.gold_ore.minTier === 2, B0.gold_ore);
check('redstone ore needs an iron pickaxe (tier 2)', B0.redstone_ore && B0.redstone_ore.minTier === 2, B0.redstone_ore);
check('lapis ore needs a stone pickaxe (tier 1)', B0.lapis_ore && B0.lapis_ore.minTier === 1, B0.lapis_ore);
check('diamond ore needs an iron pickaxe (tier 2)', B0.diamond_ore && B0.diamond_ore.minTier === 2, B0.diamond_ore);
check('granite, diorite, andesite exist', !!(B0.granite && B0.diorite && B0.andesite), B0);
for (const k of Object.keys(r.textures)) check(`texture ${k} is in the atlas list`, r.textures[k], k);
for (const k of Object.keys(r.items)) check(`item ${k} exists`, !!r.items[k], k);
check('diamond pickaxe is tier 3', r.items.diamond_pickaxe?.tier === 3, r.items.diamond_pickaxe);
check('diamond sword hits harder than iron', (r.items.diamond_sword?.attack ?? 0) > 6, r.items.diamond_sword);
check('shield is a 336-durability item', r.items.shield?.durability === 336, r.items.shield);
for (const k of Object.keys(r.sprites)) check(`sprite ${k} exists`, r.sprites[k], k);
for (const k of Object.keys(r.count)) check(`generated worlds contain ${k}`, r.count[k] > 0, r.count);
check('generator 12 worlds get none of the new ores', r.oldNew === 0, r.oldNew);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
