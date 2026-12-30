// Tests for 2.29: the element chart, Wildling elements (and their power damage), and typed Capture Orbs.
// node tests/t_v2229.mjs   (dev server running on :5173)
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
await ev(() => { const g = window.__bf.game; g.rules.doMobSpawning = false; });

const craft = (grid, width = 2) => ev(([gr, w]) => window.__bf.craft(gr, w), [grid, width]);

// 1. the type chart
const chart = await ev(async () => {
  const E = await import('/src/entities/Elements.ts');
  return {
    fireVsGrass: E.effectiveness('fire', 'grass'),
    grassVsFire: E.effectiveness('grass', 'fire'),
    fireVsFire: E.effectiveness('fire', 'fire'),
    waterVsFire: E.effectiveness('water', 'fire'),
    electricVsGrass: E.effectiveness('electric', 'grass'),
    noElement: E.damageMultiplier('fire', null),
    wildCount: Object.keys(E.WILD_ELEMENT).length,
    orbCount: Object.keys(E.ORB_ELEMENT).length,
  };
});
check('the chart: Fire beats Grass (x2), Grass resists Fire (x0.5), neutral is x1', chart.fireVsGrass === 2 && chart.grassVsFire === 0.5 && chart.fireVsFire === 1 && chart.waterVsFire === 2 && chart.electricVsGrass === 1 && chart.noElement === 1, chart);
check('every Wildling has an element and there are seven typed orbs', chart.wildCount === 7 && chart.orbCount === 7, chart);

// 2. the typed orbs are crafted from a Capture Orb and an element ingredient
const recipes = {};
for (const [orb, ing] of [['fire_orb', 'ember_lure'], ['water_orb', 'tide_shard'], ['grass_orb', 'wheat_seeds'], ['electric_orb', 'redstone'], ['ice_orb', 'snowball'], ['stone_orb', 'flint']]) {
  const r = await craft(['capture_orb', ing], 2);
  recipes[orb] = r?.id;
}
check('each typed orb is crafted from a Capture Orb and its element ingredient', Object.entries({ fire_orb: 1, water_orb: 1, grass_orb: 1, electric_orb: 1, ice_orb: 1, stone_orb: 1 }).every(([k]) => recipes[k] === k), recipes);

// 3. a typed orb raises the catch chance against a Wildling it beats, and lowers it against one that resists it
const catches = await ev(() => {
  const g = window.__bf.game;
  const e = g.entities.spawnMob('emberling', g.player.x + 3, g.player.y, g.player.z + 3, g);   // fire
  e.health = e.maxHealth * 0.5;
  const plain = e.catchChance(false, 0);
  const wateryBonus = e.catchChance(false, 0.2);   // a water orb against a fire Wildling
  const resisted = e.catchChance(false, -0.1);
  return { plain, wateryBonus, resisted };
});
check('a typed orb that beats the Wildling catches more easily, and a resisted one less', catches.wateryBonus > catches.plain && catches.resisted < catches.plain, catches);

// 4. the orb keeps its item and element when thrown
const orb = await ev(() => {
  const g = window.__bf.game;
  const s = g.entities.spawnOrb(g.player.x, g.player.y + 1.6, g.player.z, 0, 0, 0, false, 'water_orb');
  return { item: s.orbItem, element: s.element };
});
check('a thrown typed orb carries its item and element (so a miss drops the same orb back)', orb.item === 'water_orb' && orb.element === 'water', orb);

// 5. a plain Capture Orb is unchanged
const plainOrb = await ev(() => {
  const g = window.__bf.game;
  const s = g.entities.spawnOrb(g.player.x, g.player.y + 1.6, g.player.z, 0, 0, 0, false);
  return { item: s.orbItem, element: s.element };
});
check('a plain Capture Orb is unchanged', plainOrb.item === 'capture_orb' && plainOrb.element === null, plainOrb);

check('no page errors during the checks', errors.length === 0, errors);
const pass = results.filter((r) => r === 'PASS').length;
console.log(`${pass}/${results.length} passed`);
await b.close();
