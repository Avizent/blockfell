// Tests for 2.30: village chapels (placement and the Chapel Altar), visits that earn credits,
// and the credit that turns aside the next blow (with a short halo and Swiftness).
// node tests/t_v2230.mjs   (dev server running on :5173)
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

// 1. The generator places chapels in some candidate chunks, and only on flat ground.
const gen = await ev(async () => {
  const { TerrainGenerator, GEN_VERSION } = await import('/src/world/TerrainGenerator.ts');
  const C = await import('/src/world/Chapel.ts');
  const K = await import('/src/world/constants.ts');
  const B = await import('/src/world/BlockRegistry.ts');
  const seed = window.__bf.game.world.seed;
  const g = new TerrainGenerator(seed, { structures: true });
  let candidates = 0, placed = 0, shapeOk = 0, first = null;
  for (let cx = -24; cx < 24; cx++) for (let cz = -24; cz < 24; cz++) {
    if (!C.chapelCandidate(seed, cx, cz)) continue;
    candidates++;
    const chunk = g.generateChunk(cx, cz);
    const alt = C.findChapelAltar({ getBlock: (x, y, z) => chunk.blocks[K.localIndex(x - cx * 16, y, z - cz * 16)] }, seed, cx, cz);
    if (!alt) continue;
    placed++;
    const at = (x, y, z) => chunk.blocks[K.localIndex(x - cx * 16, y, z - cz * 16)];
    const floorY = alt.y - 1;
    const ok = at(alt.x, floorY, alt.z + 1) === B.STONE_BRICKS &&    // stone floor
      at(alt.x, alt.y + 5, alt.z + 1) === B.PLANKS &&                 // planked roof
      at(alt.x, alt.y, alt.z + 5) === B.AIR &&                        // doorway in the south wall
      at(alt.x - 3, alt.y, alt.z) === B.STONE_BRICKS &&               // west wall
      at(alt.x + 3, alt.y, alt.z) === B.STONE_BRICKS;
    if (ok) shapeOk++;
    if (!first) first = { cx, cz, alt };
  }
  return { candidates, placed, shapeOk, first, altarId: B.CHAPEL_ALTAR, version: GEN_VERSION };
});
check('the generator version is 16 or later and chapels are placed in candidate chunks', gen.version >= 16 && gen.placed >= 1, gen);
check('every placed chapel has the room shape (stone floor, planked roof, doorway, walls)', gen.placed >= 1 && gen.shapeOk === gen.placed, gen);

// 2. Walk into a real chapel of this world and check the visit and the blessing.
if (!gen.first) { console.log('no chapel found in range'); process.exit(1); }
const { cx, cz, alt } = gen.first;
// start just outside the room, so the visit itself is what earns the credit
await ev(([x, y, z]) => { const g = window.__bf.game; g.player.x = x + 0.5; g.player.z = z + 0.5; g.player.y = y; g.player.vy = 0; }, [cx * 16 + 14, alt.y, cz * 16 + 14]);
const loaded = await page.waitForFunction(([x, y, z, id]) => window.__bf.game.world.getBlock(x, y, z) === id,
  [alt.x, alt.y, alt.z, gen.altarId], { timeout: 90000 }).then(() => true).catch(() => false);
check('the live world loads the chapel altar', loaded, { alt });

// stand inside the room (feet on the floor level of the altar) and let the visit check run
const visit = (n) => ev(async (count) => {
  const g = window.__bf.game;
  for (let i = 0; i < count; i++) { g.tickChapel(); }
  return g.churchCredits;
}, n);
const before = await ev(() => window.__bf.game.churchCredits);
await ev(([x, y, z]) => { const g = window.__bf.game; g.player.x = x + 0.5; g.player.z = z + 2.5; g.player.y = y; g.player.vy = 0; g.player.vx = 0; g.player.vz = 0; },
  [alt.x, alt.y, alt.z]);
await wait(300);
const afterVisit = await visit(12);
check('visiting the chapel earns one credit', before === 0 && afterVisit === 1, { before, afterVisit });

// leaving and coming back inside the cooldown earns nothing more
await ev(() => { const g = window.__bf.game; g.player.x += 40; });
await wait(200);
await ev(([x, y, z]) => { const g = window.__bf.game; g.player.x = x + 0.5; g.player.z = z + 2.5; g.player.y = y; }, [alt.x, alt.y, alt.z]);
await wait(200);
const again = await visit(12);
check('coming back inside the cooldown earns no extra credit', again === 1, { again });

// 3. A credit turns aside the next blow: no damage, a halo, Swiftness for a minute.
const blow = await ev(() => {
  const g = window.__bf.game;
  g.player.health = 20; g.player.invulnerable = 0; g.churchHalo = 0;
  g.damagePlayer(4, { x: g.player.x + 1, y: g.player.y, z: g.player.z, kind: 'mob' });
  const afterFirst = { health: g.player.health, credits: g.churchCredits, halo: g.churchHalo, swift: g.potions.has('swiftness') };
  g.player.invulnerable = 0;
  g.damagePlayer(4, { x: g.player.x + 1, y: g.player.y, z: g.player.z, kind: 'mob' });
  const duringHalo = g.player.health;
  return { afterFirst, duringHalo };
});
check('a credit turns aside the blow: health unchanged, credit spent, halo and Swiftness on', blow.afterFirst.health === 20 && blow.afterFirst.credits === 0 && blow.afterFirst.halo > 0 && blow.afterFirst.swift, blow);
check('a second blow during the halo does nothing', blow.duringHalo === 20, blow);

// 4. When the halo ends and there is no credit, blows hurt again.
const hurt = await ev(() => {
  const g = window.__bf.game;
  g.churchHalo = 0; g.player.invulnerable = 0; g.player.health = 20;
  g.damagePlayer(4, { x: g.player.x + 1, y: g.player.y, z: g.player.z, kind: 'mob' });
  return g.player.health;
});
check('without a credit or halo, a blow hurts again', hurt < 20, { hurt });

// 5. Credits are saved with the player.
const saved = await ev(() => {
  const g = window.__bf.game;
  g.churchCredits = 2;
  const snap = g.snapshot();
  return JSON.stringify(snap).includes('"churchCredits":2');
});
check('the credit count is written to the player save', saved === true, saved);

check('no page errors during the checks', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((r) => r === 'PASS').length;
console.log(`${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
