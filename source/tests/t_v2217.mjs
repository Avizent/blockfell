// Tests for 2.24: villager enhancements. Biome trades (a swamp, desert or jungle look brings its own offer),
// villager companions (sneak and use to recruit, a second tap to stay or follow, they keep near you and
// come back when you get far away), companions and raid guards fight creatures, greetings in chat, and a
// companion survives a save. node tests/t_v2217.mjs   (dev server running on :5173)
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
async function until(fn, arg, ms = 15000) {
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
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.rules.keepInventory = false; window.__v = []; });

// spawn a villager on the ground `dx` blocks away from the player
const spawnV = (dx, dz, type = 'villager') => ev(([dx, dz, type]) => {
  const g = window.__bf.game; const p = g.player;
  const x = Math.floor(p.x) + dx, z = Math.floor(p.z) + dz;
  const y = g.world.highestSolid(x, z) + 1;
  const v = g.entities.spawnMob(type, x + 0.5, y, z + 0.5, g);
  window.__v.push(v);
  return window.__v.length - 1;
}, [dx, dz, type]);

// ---- 1. biome trades
const tv = await spawnV(3, 0); const td = await spawnV(-3, 0); const tp = await spawnV(0, 3);
const trade = await ev(([a, b, c]) => {
  const g = window.__bf.game;
  const [s, d, p] = [window.__v[a], window.__v[b], window.__v[c]];
  s.setJob('farmer'); s.setVariant('swamp');
  d.setJob('farmer'); d.setVariant('desert');
  p.setJob('farmer');
  const ids = (v) => v.trades.flatMap((t) => [t.cost[0], t.result[0]]);
  const before = s.trades.length;
  const up = s.gainXp(10);
  return {
    swamp: ids(s).some((i) => i === 'raw_bogeel' || i === 'sporecap'),
    desert: ids(d).some((i) => i === 'cactus'),
    plain: !ids(p).some((i) => ['raw_bogeel', 'sporecap', 'cactus', 'bamboo'].includes(i)),
    levelled: up, level: s.level, grew: s.trades.length - before,
    swampStill: ids(s).some((i) => i === 'raw_bogeel' || i === 'sporecap'),
  };
}, [tv, td, tp]);
check('a swamp villager has a bog eel or spore cap offer', trade.swamp === true, trade);
check('a desert villager has a cactus offer', trade.desert === true, trade);
check('a plain farmer has no biome offer', trade.plain === true, trade);
check('levelling up adds the offer for the new level', trade.levelled === true && trade.level === 2 && trade.grew >= 3 && trade.swampStill, trade);

// ---- 2. companions: recruit, stay, follow, limit
const c1 = await spawnV(3, 0); const c2 = await spawnV(0, -3); const c3 = await spawnV(-3, -3);
const rec = await ev(([a, b, c]) => {
  const g = window.__bf.game; const [v1, v2, v3] = [window.__v[a], window.__v[b], window.__v[c]];
  v1.setJob('farmer'); v2.setJob('farmer'); v3.setJob('farmer');
  g.villagerCompanionTap(v1);
  const one = { comp: v1.companion, pet: v1.petOfPlayer, persistent: v1.persistent };
  g.villagerCompanionTap(v2);
  g.villagerCompanionTap(v3);
  return { one, two: v2.companion, third: v3.companion };
}, [c1, c2, c3]);
check('a tap recruits a villager as a companion', rec.one.comp === true && rec.one.pet === true && rec.one.persistent === true, rec);
check('two companions is the limit', rec.two === true && rec.third === false, rec);
await ev((a) => window.__bf.game.villagerCompanionTap(window.__v[a]), c1);
const stayed = await ev((a) => window.__v[a].sitting, c1);
check('a second tap makes a companion stay', stayed === true, { stayed });
const held = await ev((a) => { const v = window.__v[a]; return { x: v.x, z: v.z }; }, c1);
await wait(1500);
const still = await ev(([a, hx, hz]) => { const v = window.__v[a]; return Math.hypot(v.x - hx, v.z - hz); }, [c1, held.x, held.z]);
check('a staying companion does not walk off', still < 0.6, { still });
await ev((a) => window.__bf.game.villagerCompanionTap(window.__v[a]), c1);

// a companion 6 blocks away walks back to the player
await ev((a) => { const g = window.__bf.game; const p = g.player; const v = window.__v[a]; v.setPos(p.x + 6, g.world.highestSolid(Math.floor(p.x + 6), Math.floor(p.z)) + 1, p.z); }, c1);
const near = await until((a) => { const g = window.__bf.game; const p = g.player; const v = window.__v[a]; return Math.hypot(v.x - p.x, v.z - p.z) < 4; }, c1, 20000);
check('a companion walks back to within 4 blocks of the player', near === true, { near });

// a companion far away (over 16 blocks) is brought back close to the player
await ev((a) => { const g = window.__bf.game; const p = g.player; const v = window.__v[a]; v.setPos(p.x + 24, g.world.highestSolid(Math.floor(p.x + 24), Math.floor(p.z)) + 1, p.z); }, c1);
const back = await until((a) => { const g = window.__bf.game; const p = g.player; const v = window.__v[a]; return Math.hypot(v.x - p.x, v.z - p.z) < 6; }, c1, 20000);
check('a companion far away is brought back near the player', back === true, { back });

// ---- 3. a companion fights a creature near the player
const fight = await ev((a) => {
  const g = window.__bf.game; const v = window.__v[a];
  const s = g.entities.spawnMob('shambler', v.x + 1.5, v.y, v.z + 1.5, g);
  s.persistent = true;
  window.__foe = s;
  return { h0: s.health };
}, c1);
const hit = await until(() => { const f = window.__foe; return !f || !f.alive || f.removed || f.health < 20; }, null, 20000);
const foeNow = await ev(() => { const f = window.__foe; return { hp: f.health, alive: f.alive, removed: f.removed }; });
check('a companion strikes a creature near the player', hit === true && (foeNow.hp < 20 || !foeNow.alive || foeNow.removed), { foeNow, fight });

// ---- 4. a raid guard (an armed smith, level 2) fights during a raid; a farmer in the same raid doesn't
await ev(() => { const g = window.__bf.game; g.villages.raidActiveOrig = g.villages.raidActive; g.villages.raidActive = (id) => id === 'test-village'; });
const gs = await spawnV(-6, 3);
const gd = await spawnV(-6, -3);
await ev(([a, b]) => {
  const g = window.__bf.game; const [sm, fm] = [window.__v[a], window.__v[b]];
  sm.setJob('smith'); sm.gainXp(10); sm.villageId = 'test-village';
  fm.setJob('farmer'); fm.villageId = 'test-village';
  for (const [v, dx] of [[sm, 2], [fm, 2]]) {
    const s = g.entities.spawnMob('shambler', v.x + dx, v.y, v.z + dx, g);
    s.persistent = true;
    window.__foes = (window.__foes || []).concat([[v === sm ? 'smith' : 'farmer', s]]);
  }
}, [gs, gd]);
const guard = await until(() => (window.__foes || []).some(([k, f]) => k === 'smith' && (!f.alive || f.removed || f.health < 20)), null, 25000);
check('a smith guard fights a creature during a raid', guard === true, await ev(() => (window.__foes || []).map(([k, f]) => ({ k, hp: f.health, alive: f.alive }))));
await ev(() => { const g = window.__bf.game; g.villages.raidActive = g.villages.raidActiveOrig; });

// ---- 5. greetings are spoken, one line at a time
const spoken = await ev((a) => {
  const g = window.__bf.game; const v = window.__v[a];
  g.villagerSays(v, 'First greeting test');
  g.villagerSays(v, 'Second greeting test');
  return true;
}, c1);
const chat = await ev(async () => (await import('/src/ui/uiStore.ts')).ui.get().chat.map((c) => c.text));
check('a villager greets the player in chat', chat.some((t) => t.includes('First greeting test')), chat.slice(-3));
check('a second line straight after is not spoken', !chat.some((t) => t.includes('Second greeting test')), chat.slice(-3));

// ---- 6. a companion is kept by a save
const saved = await ev((a) => {
  const g = window.__bf.game; const v = window.__v[a];
  const s = v.serialize();
  const nv = g.entities.spawnMob('villager', v.x + 1, v.y, v.z + 1, g);
  nv.restore(s.v);
  return { comp: s.v.comp, companion: nv.companion, sitting: nv.sitting, petOfPlayer: nv.petOfPlayer };
}, c1);
check('a companion is saved and comes back as a companion', saved.comp === 1 && saved.companion === true && saved.petOfPlayer === true, saved);

check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
