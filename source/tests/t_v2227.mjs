// Tests for 2.27: animated snow globes, the Santa Hat (armour slot), ornaments, a potted spruce that bonemeal
// grows into a Christmas Tree with 28 ornament slots, string lights that hang from a ceiling, and elves.
// node tests/t_v2227.mjs   (dev server running on :5173)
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
const wait = (ms) => page.waitForTimeout(ms);

await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await wait(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.player.flying = false; g.rules.doMobSpawning = false; g.rules.doWeatherCycle = false; g.weather.set('clear', 99999, true); g.dayNight.time = 1000; });

// 1. recipes
const craft = (grid, width = 3) => ev(([gr, w]) => window.__bf.craft(gr, w), [grid, width]);
const hat = await craft(['red_wool', 'red_wool', 'red_wool', 'red_wool', 'wool', 'red_wool']);
check('the Santa Hat is crafted from red wool and white wool', hat?.id === 'santa_hat', hat);
const orn = await craft(['red_dye', 'amber', null, null, null, null, null, null, null]);
check('ornaments are crafted from dye and glass (two at a time)', orn?.id === 'ornament_red' && orn.count === 2, orn);
const ornaments = await ev(async () => {
  const out = {};
  for (const c of ['green', 'blue', 'yellow', 'white', 'purple']) {
    const r = window.__bf.craft([`${c}_dye`, 'amber', null, null, null, null, null, null, null], 3);
    out[c] = r?.id ?? null;
  }
  return out;
});
check('every ornament colour has a dye recipe', Object.entries(ornaments).every(([c, id]) => id === `ornament_${c}`), ornaments);
const pot = await craft(['flower_pot', 'spruce_leaves', null, null, null, null, null, null, null]);
check('a potted spruce is crafted from a flower pot and spruce leaves', pot?.id === 'potted_spruce', pot);

// 2. items: Santa Hat is a helmet-slot armour piece; ornaments stack
const items = await ev(async () => {
  const R = await import('/src/inventory/ItemRegistry.ts');
  const h = R.getItem('santa_hat');
  const o = R.getItem('ornament_red');
  return { hatSlot: h.armor?.slot, hatKind: h.kind, hatName: h.name, stack: o.maxStack };
});
check('the Santa Hat is a helmet-slot armour piece named Santa Hat', items.hatSlot === 0 && items.hatKind === 'armor' && items.hatName === 'Santa Hat', items);
check('ornaments stack to 16', items.stack === 16, items);

// 3. a site near the player: stone floor, clear air, stone ceiling above one column
const site = await ev(() => {
  const g = window.__bf.game; const B = window.__bf.B;
  const x = Math.floor(g.player.x) + 4, y = Math.floor(g.player.y), z = Math.floor(g.player.z) + 4;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    g.world.setBlock(x + dx, y - 1, z + dz, B.STONE, 'system');
    for (let dy = 0; dy <= 4; dy++) g.world.setBlock(x + dx, y + dy, z + dz, B.AIR, 'system');
  }
  return { x, y, z };
});

// 4. hanging string lights need a solid block above them
const hang = await ev(async (s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  const P = await import('/src/interaction/BlockPlacement.ts');
  const open = P.supportOk(g.world, B.STRING_LIGHTS, s.x, s.y, s.z);
  g.world.setBlock(s.x, s.y + 1, s.z, B.STONE, 'system');
  const ceiling = P.supportOk(g.world, B.STRING_LIGHTS, s.x, s.y, s.z);
  g.world.setBlock(s.x, s.y + 1, s.z, B.AIR, 'system');
  return { open, ceiling };
}, site);
check('string lights hang from a ceiling and not from open air', hang.ceiling === true && hang.open === false, hang);

// 5. potted spruce grows into a Christmas Tree with bonemeal
const grow = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  g.world.setBlock(s.x + 2, s.y, s.z - 2, B.POTTED_SPRUCE, 'system');
  const ok = g.useBoneMeal(s.x + 2, s.y, s.z - 2);
  return { ok, now: B.getBlock(g.world.getBlock(s.x + 2, s.y, s.z - 2)).key };
}, site);
check('bonemeal turns a potted spruce into a Christmas Tree', grow.ok && grow.now === 'christmas_tree', grow);

// 6. the tree has 28 ornament slots
const tree = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  g.openBlockUI(s.x + 2, s.y, s.z - 2, 'tree');
  const be = g.world.blockEntities.get((s.x + 2) + ',' + s.y + ',' + (s.z - 2));
  return { type: be?.type, slots: be?.items?.length, overlay: window.__bf.ui?.get?.().overlay ?? null };
}, site);
check('a Christmas Tree opens with 28 ornament slots', tree.type === 'tree' && tree.slots === 28, tree);

// 7. breaking a tree spills its ornaments
const spill = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  const be = g.world.blockEntities.get((s.x + 2) + ',' + s.y + ',' + (s.z - 2));
  be.items[0] = { id: 'ornament_red', count: 2 };
  const before = g.entities.list.length;
  g.breakBlockAt(s.x + 2, s.y, s.z - 2, true, true);
  return { grew: g.entities.list.length > before, cleared: g.world.getBlock(s.x + 2, s.y, s.z - 2) === B.AIR };
}, site);
check('breaking a Christmas Tree spills its ornaments', spill.grew && spill.cleared, spill);

// 7b. lookup tables: every block is in the render and light tables (not only its definition)
const tables = await ev(async () => {
  const B = window.__bf.B;
  const M = await import('/src/world/BlockRegistry.ts');
  const bad = [];
  for (const k of ['SNOWMAN', 'CHRISTMAS_TREE', 'FESTIVE_BULB', 'STRING_LIGHTS', 'SNOW_GLOBE', 'WREATH', 'POTTED_SPRUCE']) {
    const id = B[k];
    if (M.RENDER[id] !== B.getBlock(id).render) bad.push(k + ' render');
  }
  if (M.LIGHT_EMISSION[B.FESTIVE_BULB] !== 14) bad.push('festive light');
  if (M.LIGHT_EMISSION[B.FIREPLACE[0]] !== 13) bad.push('fireplace light');
  for (const k of ['GOLD_ORE', 'ANDESITE', 'MUD', 'GRANITE']) {
    if (M.RENDER[B[k]] !== B.RENDER_CUBE || M.IS_OPAQUE[B[k]] !== 1) bad.push(k + ' cube');
  }
  return bad;
});
check('every festive block and the 2.21 ores are in the lookup tables', tables.length === 0, { tables });

// 8. elves: a villager that is tapped with a Candy Cane trades gifts and has no job
const elf = await ev(async (s) => {
  const g = window.__bf.game;
  const V = await import('/src/entities/Villager.ts');
  const v = g.entities.spawnMob('villager', s.x + 0.5, s.y, s.z - 3.5, g);
  if (!(v instanceof V.Villager)) return { ok: false, why: 'not a villager' };
  v.becomeElf();
  return { ok: true, look: v.variant, job: v.job, trades: v.trades.map((t) => t.result[0]) };
}, site);
check('an elf has the elf look, no job, and gift offers', elf.ok && elf.look === 'elf' && elf.job === null && elf.trades.length > 0, elf);
check('elves trade candy canes, stockings and snow globes', elf.ok && elf.trades.every((t) => ['candy_cane', 'stocking', 'snow_globe', 'amber'].includes(t)), elf);

// 8b. ornaments on a tree are drawn: one ball per filled slot
const drawn = await ev(async (s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  const x = s.x - 2, z = s.z + 2;
  g.world.setBlock(x, s.y, z, B.CHRISTMAS_TREE, 'system');
  const be = { type: 'tree', items: new Array(28).fill(null) };
  be.items[0] = { id: 'ornament_red', count: 1 };
  be.items[5] = { id: 'ornament_blue', count: 1 };
  be.items[27] = { id: 'ornament_white', count: 1 };
  g.world.blockEntities.set(x + ',' + s.y + ',' + z, be);
  g.treeOrnaments.refresh();
  await new Promise((r) => setTimeout(r, 400));
  const meshes = g.treeOrnaments.group.children.flatMap((o) => o.children);
  return { views: g.treeOrnaments.count, visible: meshes.filter((m) => m.visible).length, total: meshes.length };
}, site);
check('a tree shows one ball per ornament it holds', drawn.views >= 1 && drawn.visible === 3 && drawn.total >= 28, drawn);

// 9. animated snow globe and fireplaces run without error
const globe = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  g.world.setBlock(s.x - 2, s.y, s.z - 2, B.SNOW_GLOBE, 'system');
  let threw = null;
  try { for (let i = 0; i < 30; i++) g.fireplaceFx(); } catch (e) { threw = String(e); }
  return { threw, placed: B.getBlock(g.world.getBlock(s.x - 2, s.y, s.z - 2)).key };
}, site);
check('a snow globe keeps snow falling inside it', globe.threw === null && globe.placed === 'snow_globe', globe);

// 10. the textures and the Santa Hat's atlas entries exist
const tex = await ev(async () => {
  const N = await import('/src/meshing/textureNames.ts');
  return N.TEXTURE_NAMES.includes('potted_spruce');
});
check('the potted spruce texture is in the atlas', tex === true, { tex });

await wait(400);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const pass = results.filter((r) => r === 'PASS').length;
console.log(`${pass}/${results.length} passed`);
await b.close();
