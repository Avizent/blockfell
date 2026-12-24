// Tests for 2.34 (phase 1): Sky Rockets, Burst Charges and the charge-chosen star.
// node tests/t_skyrocket.mjs   (dev server running on :5173)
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
await ev(() => { const g = window.__bf.game; g.rules.doMobSpawning = false; g.player.gameMode = 'survival'; });

check('game ready', await ev(() => !!window.__bf.game.fireworks), null);

// a Sky Rocket with a Star Burst Charge in the off hand: both consumed, one rocket launched
await ev(() => {
  const g = window.__bf.game; const inv = g.inventory;
  g.player.creative = false;
  inv.set(0, { id: 'sky_rocket', count: 2 });
  inv.set(40, { id: 'charge_star', count: 2 });
  inv.selected = 0;
  g.fireworks.rockets = [];
});
const before = await ev(() => ({ rockets: window.__bf.game.fireworks.active, particles: window.__bf.game.particles.count }));
await ev(() => window.__bf.game.launchSkyRocket(0));
const after = await ev(() => {
  const g = window.__bf.game;
  return { rockets: g.fireworks.active, rocketLeft: g.inventory.get(0)?.count ?? 0, chargeLeft: g.inventory.get(40)?.count ?? 0 };
});
check('launch adds a rocket', after.rockets === before.rockets + 1, { before, after });
check('launch uses one rocket and one charge', after.rocketLeft === 1 && after.chargeLeft === 1, after);

// it bursts: rocket count returns to zero and the burst leaves particles
await ev(() => { const g = window.__bf.game; for (let i = 0; i < 60; i++) g.fireworks.tick(); });
const burst = await ev(() => ({ rockets: window.__bf.game.fireworks.active, particles: window.__bf.game.particles.count }));
check('rocket bursts into sparks', burst.rockets === 0 && burst.particles > 20, burst);

// without a charge the rocket still launches (random star), no charge consumed
await ev(() => { const g = window.__bf.game; g.inventory.set(40, null); g.fireworks.rockets = []; });
await ev(() => window.__bf.game.launchSkyRocket(0));
const plain = await ev(() => ({ rockets: window.__bf.game.fireworks.active, rocketLeft: window.__bf.game.inventory.get(0)?.count ?? 0 }));
check('plain rocket launches without a charge', plain.rockets === 1 && plain.rocketLeft === 0, plain);

// each charge maps to a shape without throwing
const shapes = await ev(() => {
  const g = window.__bf.game; const out = [];
  for (const c of ['charge_ball', 'charge_star', 'charge_burst', 'charge_ring', 'charge_willow']) {
    g.fireworks.rockets = [];
    g.inventory.set(0, { id: 'sky_rocket', count: 1 });
    g.inventory.set(40, { id: c, count: 1 });
    g.launchSkyRocket(0);
    for (let i = 0; i < 60; i++) g.fireworks.tick();
    out.push(g.fireworks.active);
  }
  return out;
});
check('every charge bursts', shapes.every((n) => n === 0), shapes);
check('no page errors', errors.length === 0, errors);

await page.screenshot({ path: '/tmp/shots/skyrocket.png' }).catch(() => {});
await b.close();
const fail = results.filter((r) => r === 'FAIL').length;
console.log(`${results.length - fail}/${results.length} passed`);
process.exit(fail ? 1 : 0);
