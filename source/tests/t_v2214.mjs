// Tests for 2.24: piggyback. A calm creature is lifted onto the player's back, rides with them,
// is set down beside them, and slides off when the carrier dies. Hostile creatures can't be carried.
// node tests/t_v2214.mjs   (dev server running on :5173)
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
await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await page.waitForTimeout(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
const ev = (fn) => page.evaluate(fn);
await ev(() => { const g = window.__bf.game; const p = g.player; g.player.gameMode = 'survival'; for (const e of g.entities.list) if (e.mobType === 'parrot' || e.mobType === 'shambler') e.removed = true; });
// a calm creature two blocks in front of the player
await ev(() => { const g = window.__bf.game; const p = g.player; const m = g.entities.spawnMob('parrot', p.x + 2, p.y, p.z, g); m.persistent = true; window.__carry = m; });
const pre = await ev(() => { const g = window.__bf.game; return { can: g.canPiggyback(window.__carry), carriedNow: !!g.carried }; });
check('a calm parrot can be carried', pre.can === true && pre.carriedNow === false, pre);
// lift it: the mob rides on the player's back
await ev(() => window.__bf.game.pickUp(window.__carry));
await page.waitForTimeout(400);
const on = await ev(() => { const g = window.__bf.game; const p = g.player; const m = window.__carry; return { carried: g.carried === m, d: Math.hypot(m.x - p.x, m.z - p.z), dy: m.y - p.y, by: !!m.carriedBy, vx: m.vx, vz: m.vz }; });
check('the creature rides on the back, close to the player', on.carried && on.by && on.d < 0.6 && on.dy > 0.8, on);
// a hostile creature can't be carried
const hostile = await ev(() => { const g = window.__bf.game; const p = g.player; const z = g.entities.spawnMob('shambler', p.x + 3, p.y, p.z, g); const can = g.canPiggyback(z); z.removed = true; return can; });
check('a shambler (hostile) cannot be carried', hostile === false, hostile);
// set it down: it lands beside the player and is free again
await ev(() => window.__bf.game.putDown());
await page.waitForTimeout(300);
const down = await ev(() => { const g = window.__bf.game; const p = g.player; const m = window.__carry; return { carried: !!g.carried, free: !m.carriedBy, d: Math.hypot(m.x - p.x, m.z - p.z) }; });
check('set down beside the player and free again', !down.carried && down.free && down.d > 0.8 && down.d < 2.5, down);
// the carrier dies: the creature slides off
await ev(() => { const g = window.__bf.game; g.pickUp(window.__carry); });
await page.waitForTimeout(200);
const died = await ev(() => { const g = window.__bf.game; g.player.dead = true; return true; });
await page.waitForTimeout(300);
const after = await ev(() => { const g = window.__bf.game; const r = { carried: !!g.carried, freed: !window.__carry.carriedBy }; g.player.dead = false; return r; });
check('the creature slides off when the carrier dies', after.carried === false && after.freed === true, after);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
