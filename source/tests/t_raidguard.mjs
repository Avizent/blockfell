// Tests for 2.32: a village in good standing sends one extra Sentinel for a raid.
// The extra guard is not saved, is kept out of the one-per-village check, and leaves when the raid ends.
// node tests/t_raidguard.mjs   (dev server running on :5173)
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
const waitFor = async (fn, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(200); } return false; };

await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await wait(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });

// find a village near spawn, as the village test does
const V = await ev(() => {
  const vp = window.__bf.game.world.generator.villages;
  for (let r = 0; r <= 4; r++) for (let rx = -r; rx <= r; rx++) for (let rz = -r; rz <= r; rz++) {
    if (Math.max(Math.abs(rx), Math.abs(rz)) !== r) continue;
    const p = vp.planForRegion(rx, rz);
    if (p) return { id: p.id, x: p.x, z: p.z, y: p.y };
  }
  return null;
});
check('a village exists near spawn', !!V, V);
if (!V) { await b.close(); process.exit(1); }

await ev(([x, y, z]) => { const g = window.__bf.game; g.player.gameMode = 'creative'; g.player.flying = true; g.teleport(x + 0.5, y + 12, z + 0.5); }, [V.x, V.y, V.z]);
await waitFor(() => ev((v) => { const g = window.__bf.game; return !!g.villages.states.get(v.id)?.populated && g.world.isLoaded(v.x + 8, v.z) && g.world.isLoaded(v.x - 8, v.z); }, V), 60000);
await wait(500);

const guards = (id) => ev((id) => window.__bf.game.entities.list.filter((e) => e.mobType === 'sentinel' && e.villageId === id && e.alive && !e.removed).map((e) => ({ x: e.x, z: e.z, raidOnly: !!e.raidOnly })), id);

// 1. Friendly standing: a raid sends one extra Sentinel, on the far side of the village
await ev((id) => { const g = window.__bf.game; if (g.villages.raid) g.villages.endRaid('reset', false); g.villages.state(id).rep = 30; g.dayNight.time = 1000; }, V.id);
const started = await ev((id) => window.__bf.game.villages.startRaid(id), V.id);
check('a raid starts', started === true, started);
const g1 = await guards(V.id);
check('Friendly standing sends one extra Sentinel', g1.filter((s) => s.raidOnly).length === 1, g1);
const permanent = g1.filter((s) => !s.raidOnly);
const extra = g1.filter((s) => s.raidOnly);
check('the extra Sentinel stands apart from the usual one', permanent.length === 1 && extra.length === 1 && Math.hypot(permanent[0].x - extra[0].x, permanent[0].z - extra[0].z) > 6, { permanent, extra });

// 2. The extra Sentinel is not saved with the world
const saved = await ev((id) => window.__bf.game.entities.serialize().filter((s) => s.s && s.s.village === id).length, V.id);
check('only the usual Sentinel is saved', saved === 1, saved);

// 3. The extra Sentinel does not count as the village's one Sentinel
const hasOwn = await ev((id) => window.__bf.game.entities.list.some((e) => e.mobType === 'sentinel' && e.villageId === id && e.alive && !e.raidOnly), V.id);
check('the usual Sentinel is still counted on its own', hasOwn === true);

// 4. Ending the raid removes the extra Sentinel and keeps the usual one
await ev((id) => window.__bf.game.villages.endRaid('test over', false), V.id);
const g2 = await guards(V.id);
check('the extra Sentinel leaves when the raid ends', g2.filter((s) => s.raidOnly).length === 0 && g2.filter((s) => !s.raidOnly).length === 1, g2);

// 5. Neutral standing sends no extra Sentinel
await ev((id) => { const g = window.__bf.game; g.villages.state(id).rep = 10; }, V.id);
await ev((id) => window.__bf.game.villages.startRaid(id), V.id);
const g3 = await guards(V.id);
check('Neutral standing sends no extra Sentinel', g3.filter((s) => s.raidOnly).length === 0, g3);
await ev((id) => window.__bf.game.villages.endRaid('test over', false), V.id);

check('no script errors', errors.length === 0, errors.slice(0, 5));
await b.close();
console.log(`\n${results.filter((r) => r === 'PASS').length}/${results.length} passed`);
