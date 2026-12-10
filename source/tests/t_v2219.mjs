// Tests for 2.25: a real raid played through its waves (wave sizes, victory), a companion that catches up
// when it cannot reach its owner, sledges that seat a creature like boats, and taiga villagers with their own trades.
// node tests/t_v2219.mjs   (dev server running on :5173)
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
async function until(fn, arg, ms = 20000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) { last = await ev(fn, arg); if (last) return last; await wait(250); }
  return last;
}

await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await wait(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.player.flying = false; g.rules.doMobSpawning = false; g.rules.doWeatherCycle = false; g.weather.set('clear', 99999, true); g.dayNight.time = 1000; });

// 1. taiga look trades
const taiga = await ev(async () => {
  const T = await import('/src/entities/Trades.ts');
  const t = T.lookTradeFor('taiga', 1, 5);
  return { ok: !!t, result: t?.result };
});
check('taiga villagers have their own trade at level 1', taiga.ok, taiga);

// find a real village
const V = await ev(() => {
  const vp = window.__bf.game.world.generator.villages;
  for (let r = 0; r <= 4; r++) for (let rx = -r; rx <= r; rx++) for (let rz = -r; rz <= r; rz++) {
    if (Math.max(Math.abs(rx), Math.abs(rz)) !== r) continue;
    const p = vp.planForRegion(rx, rz);
    if (p) return { id: p.id, x: p.x, z: p.z, y: p.y, radius: p.radius, style: p.style };
  }
  return null;
});
check('a village exists in the test world', !!V, V);

// 2. a real raid: spawn a village's villagers, start the raid, clear each wave as it arrives, and watch it end
if (V) {
  await ev((V) => {
    const g = window.__bf.game;
    for (const e of g.entities.list) if (e.constructor.name !== 'ItemEntity') e.removed = true;
    g.teleport(V.x + 0.5, V.y + 1, V.z + 0.5);
    for (let k = 0; k < 2; k++) { const v = g.entities.spawnMob('villager', V.x + 0.5 + k, V.y + 1, V.z + 2.5, g); v.villageId = V.id; }
  }, V);
  await wait(2500);
  const raidStart = await ev((id) => { const g = window.__bf.game; const won0 = (g.progress.stats['raids_won'] ?? 0); g.villages.startRaid(id); window.__raidWon0 = won0; return !!g.villages.raid; }, V.id);
  check('a raid starts at the village', raidStart);
  const sizes = [];
  let lastWave = 0, wins = false;
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    const st = await ev(() => {
      const r = window.__bf.game.villages.raid;
      if (!r) return { ended: true };
      if (r.pause === 0 && r.mobs.length) for (const m of r.mobs) { m.health = 0; m.alive = false; m.removed = true; }
      return { ended: false, wave: r.wave, n: r.mobs.length, pause: r.pause };
    });
    if (st.ended) break;
    if (st.wave !== lastWave && st.wave > 0) { sizes.push(st.n); lastWave = st.wave; }
    await wait(400);
  }
  console.log('raid sizes', JSON.stringify(sizes), 'tick', await ev(() => window.__bf.game.tickCount));
  const after = await ev(() => ({ raid: !!window.__bf.game.villages.raid, rw: window.__bf.game.villages.raid && { w: window.__bf.game.villages.raid.wave, p: window.__bf.game.villages.raid.pause, n: window.__bf.game.villages.raid.mobs.length }, won: (window.__bf.game.progress.stats['raids_won'] ?? 0) - (window.__raidWon0 ?? 0) }));
  check('the raid is over after its waves', !after.raid, after);
  check('the raid plays three waves of 4, 6, 8 mobs on normal', sizes.length === 3 && sizes[0] === 4 && sizes[1] === 6 && sizes[2] === 8, sizes);
  check('clearing every wave wins the raid', after.won === 1, after);
}

// 3. a flat stage for the rest
await ev(() => {
  const g = window.__bf.game, p = g.player;
  const x0 = Math.floor(p.x), z0 = Math.floor(p.z), y = g.world.highestSolid(x0, z0) + 3;
  for (let dx = -10; dx <= 10; dx++) for (let dz = -10; dz <= 10; dz++) {
    window.__bf.setBlock(x0 + dx, y - 1, z0 + dz, 'stone'); window.__bf.setBlock(x0 + dx, y, z0 + dz, 'grass');
    for (let k = 1; k <= 8; k++) window.__bf.setBlock(x0 + dx, y + k, z0 + dz, 'air');
  }
  for (const e of g.entities.list) if (e.constructor.name !== 'ItemEntity') e.removed = true;
  g.teleport(x0 + 0.5, y + 1, z0 + 0.5);
  window.__stage = { x: x0, y, z: z0 };
});
await wait(1500);

// 4. a companion boxed in on all sides catches up with its owner
const pit = await ev(async () => {
  const g = window.__bf.game, S = window.__stage;
  // a sealed cell: stone around the villager's cell on all sides and a roof over it
  const cx = S.x - 5, cy = S.y + 1, cz = S.z;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    for (let k = 0; k <= 2; k++) if (dx !== 0 || dz !== 0) window.__bf.setBlock(cx + dx, cy + k, cz + dz, 'stone');
    window.__bf.setBlock(cx + dx, cy + 3, cz + dz, 'stone');
  }
  window.__bf.setBlock(cx, cy, cz, 'air'); window.__bf.setBlock(cx, cy + 1, cz, 'air'); window.__bf.setBlock(cx, cy + 2, cz, 'air');
  const v = g.entities.spawnMob('villager', cx + 0.5, cy, cz + 0.5, g);
  v.companion = true;
  window.__pit = v;
  return { x: v.x, z: v.z };
});
const dist0 = await ev(() => { const v = window.__pit; const p = window.__bf.game.player; return Math.hypot(v.x - p.x, v.z - p.z); });
const caught = await until(() => { const v = window.__pit; const p = window.__bf.game.player; return Math.hypot(v.x - p.x, v.z - p.z) < 4 ? true : null; }, null, 12000);
check('a companion walled in catches up beside its owner', !!caught && dist0 > 4, { dist0, pit });

// 5. a sledge seats a calm creature in the bow, like a boat
const seat = await ev(() => {
  const g = window.__bf.game, S = window.__stage;
  const sl = g.entities.spawnSledge(S.x - 6 + 0.5, S.y + 1, S.z + 0.5, 0);
  const pig = g.entities.spawnMob('pig', S.x - 6 + 0.5, S.y + 1, S.z + 2, g);
  window.__sl = sl; window.__pig = pig;
  g.boatSeatTap(sl);
  return { seated: sl.passengers.length, cart: pig.cartSeat === sl };
});
check('a sledge takes a creature in its bow seat', seat.seated === 1 && seat.cart, seat);
await wait(1200);
const held = await ev(() => { const sl = window.__sl, pig = window.__pig; return Math.hypot(pig.x - sl.x, pig.z - sl.z) < 1.5; });
check('the seated creature rides along with the sledge', held);
await ev(() => window.__bf.game.boatSeatTap(window.__sl));
const out = await ev(() => window.__sl.passengers.length === 0 && window.__pig.cartSeat == null);
check('a second tap lets the creature out of the sledge', out);

check('no page errors', errors.length === 0, errors.slice(0, 3));
const pass = results.filter((r) => r === 'PASS').length;
console.log(`${pass}/${results.length} passed`);
await b.close();
