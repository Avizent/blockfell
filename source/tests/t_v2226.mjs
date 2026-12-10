// Tests for 2.26: festive decorations. Craft recipes, the new blocks and their light and models,
// gift boxes that store 27 items and spill them when broken, fireplaces that send up smoke, and the textures.
// node tests/t_v2226.mjs   (dev server running on :5173)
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
const wreath = await craft([null, 'spruce_leaves', null, 'spruce_leaves', 'red_dye', 'spruce_leaves', null, 'spruce_leaves', null]);
check('a wreath is crafted from spruce leaves and red dye', wreath?.id === 'wreath', wreath);
const cane = await craft(['red_dye', 'snowball', null, null, null, null, null, null, null]);
check('candy canes are crafted from red dye and a snowball (two at a time)', cane?.id === 'candy_cane' && cane.count === 2, cane);
const stock = await craft(['red_wool', 'red_wool', 'red_wool', null, 'red_wool', 'snowball'], 2);
check('a stocking is crafted from red wool and a snowball', stock?.id === 'stocking', stock);
const globe = await craft([null, 'glass', null, 'glass', 'snowball', 'glass', 'planks', 'planks', 'planks']);
check('a snow globe is crafted from glass, a snowball and planks', globe?.id === 'snow_globe', globe);
const snowman = await craft(['snowball', 'snowball', 'snowball'], 1);
check('a snowman is crafted from three snowballs', snowman?.id === 'snowman', snowman);
const lights = await craft(['string', 'glass', null, null, null, null, null, null, null]);
check('string lights are crafted from string and glass (four at a time)', lights?.id === 'string_lights' && lights.count === 4, lights);
const bulb = await craft(['glass', 'red_dye', null, null, null, null, null, null, null]);
check('festive bulbs are crafted from glass and red dye (two at a time)', bulb?.id === 'festive_bulb' && bulb.count === 2, bulb);
const fire = await craft(['stone_bricks', 'stone_bricks', 'stone_bricks', 'stone_bricks', 'coal', 'stone_bricks', 'stone_bricks', 'stone_bricks', 'stone_bricks']);
check('a fireplace is crafted from stone bricks and coal', fire?.id === 'fireplace', fire);
const box = await craft(['red_wool', 'red_wool', 'red_wool', 'red_wool', 'string', 'red_wool', 'red_wool', 'red_wool', 'red_wool']);
check('a gift box is crafted from red wool and string', box?.id === 'gift_box', box);

// 2. blocks and items
const blocks = await ev(async () => {
  const B = window.__bf.B;
  const get = (k) => B.blockByKey(k);
  return {
    lightsEmit: get('string_lights')?.lightEmission,
    bulbEmit: get('festive_bulb')?.lightEmission,
    fireEmit: get('fireplace:n')?.lightEmission,
    snowmanRender: get('snowman')?.render,
    snowmanBoxes: get('snowman')?.model?.length,
    giftInteract: get('gift_box:n')?.interact,
    fireFacings: B.FIREPLACE.length,
    giftFacings: B.GIFT_BOX.length,
    flatLights: get('string_lights')?.render === B.RENDER_CROSS,
  };
});
check('string lights glow (light 11) and are flat sprites', blocks.lightsEmit === 11 && blocks.flatLights, blocks);
check('festive bulbs glow brightly (light 14)', blocks.bulbEmit === 14, blocks);
check('fireplaces glow (light 13) and come in four facings', blocks.fireEmit === 13 && blocks.fireFacings === 4, blocks);
check('a snowman is a model of three boxes', blocks.snowmanRender === 5 && blocks.snowmanBoxes === 18, blocks);
check('gift boxes open as storage (chest interaction) in four facings', blocks.giftInteract === 'chest' && blocks.giftFacings === 4, blocks);

const items = await ev(() => { const ids = new Set(window.__bf.items().map((i) => i.id)); return ['wreath', 'candy_cane', 'stocking', 'snow_globe', 'snowman', 'string_lights', 'festive_bulb', 'fireplace', 'gift_box'].filter((k) => !ids.has(k)); });
check('all nine festive items appear in the item list', items.length === 0, { missing: items });

// 3. textures are generated for every festive name (a missing name would throw at load)
const tex = await ev(async () => {
  const N = await import('/src/meshing/textureNames.ts');
  const want = ['wreath', 'candy_cane', 'stocking', 'snow_globe', 'string_lights', 'festive_bulb', 'fireplace_front', 'gift_box_front', 'gift_box_side', 'gift_box_top'];
  return want.filter((n) => !N.TEXTURE_NAMES.includes(n));
});
check('every festive texture name is in the atlas', tex.length === 0, { missing: tex });

// 4. a site near the player: floor, clear air
const site = await ev(() => {
  const g = window.__bf.game; const B = window.__bf.B;
  const x = Math.floor(g.player.x) + 4, y = Math.floor(g.player.y), z = Math.floor(g.player.z) + 4;
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
    g.world.setBlock(x + dx, y - 1, z + dz, B.STONE, 'system');
    for (let dy = 0; dy <= 3; dy++) g.world.setBlock(x + dx, y + dy, z + dz, B.AIR, 'system');
  }
  return { x, y, z };
});

// 5. gift box stores 27 items and spills them when broken
const store = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  g.world.setBlock(s.x, s.y, s.z, B.GIFT_BOX[0], 'system');
  g.openBlockUI(s.x, s.y, s.z, 'chest');
  const be = g.world.blockEntities.get(s.x + ',' + s.y + ',' + s.z);
  return { type: be?.type, slots: be?.items?.length };
}, site);
check('a gift box opens with 27 storage slots', store.type === 'chest' && store.slots === 27, store);

const spill = await ev((s) => {
  const g = window.__bf.game;
  const be = g.world.blockEntities.get(s.x + ',' + s.y + ',' + s.z);
  be.items[0] = { id: 'stick', count: 3 };
  const before = g.entities.list.length;
  g.breakBlockAt(s.x, s.y, s.z, true, true);
  return { grew: g.entities.list.length > before, cleared: g.world.getBlock(s.x, s.y, s.z) === window.__bf.B.AIR };
}, site);
check('breaking a gift box spills what it holds', spill.grew && spill.cleared, spill);

// 6. snowman placed and read back as a model
const snow = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  g.world.setBlock(s.x + 2, s.y, s.z + 2, B.SNOWMAN, 'system');
  return B.getBlock(g.world.getBlock(s.x + 2, s.y, s.z + 2)).key;
}, site);
check('a snowman can be placed', snow === 'snowman', { snow });

// 7. fireplace sends up smoke and sparks without error
const fire2 = await ev((s) => {
  const g = window.__bf.game; const B = window.__bf.B;
  g.world.setBlock(s.x - 2, s.y, s.z + 2, B.FIREPLACE[0], 'system');
  let threw = null;
  try { for (let i = 0; i < 12; i++) g.fireplaceFx(); } catch (e) { threw = String(e); }
  return { threw, placed: B.FIREPLACE.includes(g.world.getBlock(s.x - 2, s.y, s.z + 2)) };
}, site);
check('a lit fireplace near the player runs its smoke effect', fire2.threw === null && fire2.placed, fire2);

await wait(400);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const pass = results.filter((r) => r === 'PASS').length;
console.log(`${pass}/${results.length} passed`);
await b.close();
