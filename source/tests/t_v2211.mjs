// Tests for 2.21: jungle, swamp, desert and zombie villagers. Villages grow in the Reedwood
// Thicket (jungle) and the spore swamp (generator 14); a villager takes its village's look.
// node tests/t_v2211.mjs   (dev server running on :5173)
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
  const MM = await import('/src/entities/mobModels.ts');
  const V = await import('/src/entities/Villager.ts');
  const out = { version: T.GEN_VERSION, styles: {}, looks: {} };
  // every look builds a model, and the four new looks differ from the plain one
  const base = MM.villagerModel('none');
  for (const l of ['jungle', 'swamp', 'desert', 'zombie']) out.looks[l] = { built: !!MM.villagerModel(l), differs: MM.villagerModel(l) !== base };
  // village styles over a sample of regions (generator 14, and the old generator 13 for comparison)
  const count = async (gen) => {
    const s = {};
    for (let rx = -10; rx <= 10; rx++) for (let rz = -10; rz <= 10; rz++) {
      const p = gen.villages?.planForRegion(rx, rz);
      if (p) s[p.style] = (s[p.style] ?? 0) + 1;
    }
    return s;
  };
  out.styles.v14 = await count(new T.TerrainGenerator(9001, { structures: true }));
  out.styles.v13 = await count(new T.TerrainGenerator(9001, { structures: true, version: 13 }));
  // a villager takes a look, keeps it through a save, and still trades by its job
  const v = new V.Villager(undefined, 'farmer');
  v.setVariant('jungle');
  const saved = v.serialize();
  const w = new V.Villager(undefined, null);
  w.restore(saved.v);
  out.roundTrip = { variant: w.variant, job: w.job };
  return out;
});
check('generator is version 14', r.version === 14, r.version);
for (const l of ['jungle', 'swamp', 'desert', 'zombie']) check(`look ${l} builds its own model`, r.looks[l].built && r.looks[l].differs, r.looks[l]);
check('the new village styles appear in generator 14', (r.styles.v14.jungle ?? 0) + (r.styles.v14.swamp ?? 0) > 0, r.styles);
check('desert villages exist (sandstone style)', (r.styles.v14.sandstone ?? 0) > 0, r.styles);
check('generator 13 plans no jungle or swamp villages', !r.styles.v13.jungle && !r.styles.v13.swamp, r.styles.v13);
check('a villager keeps its look through a save', r.roundTrip.variant === 'jungle', r.roundTrip);
check('and still has its job', r.roundTrip.job === 'farmer', r.roundTrip);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
