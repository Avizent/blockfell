// Tests for 2.28: Claus, Father Christmas - a festive visitor who trades festive goods and saves under his own type.
// node tests/t_v2228.mjs   (dev server running on :5173)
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
await ev(() => { const g = window.__bf.game; g.rules.doMobSpawning = false; g.weather.set('clear', 99999, true); });

// 1. spawn Claus in front of the player
const spawned = await ev(async () => {
  const g = window.__bf.game;
  const m = g.entities.spawnMob('claus', g.player.x + 3, g.player.y, g.player.z + 3, g);
  const M = await import('/src/entities/Mob.ts');
  return {
    name: m.name, label: m.label, type: m.mobType, variant: m.variant,
    trades: m.trades.length, spec: !!M.MOB_SPECS.claus, isTrader: m.constructor.name,
  };
});
check('Claus is a Mob with the name Claus and his own type', spawned.name === 'Claus' && spawned.type === 'claus' && spawned.spec, spawned);
check('Claus wears the santa look and sells festive goods', spawned.variant === 'santa' && spawned.trades === 6, spawned);
check('Claus is labelled Father Christmas', spawned.label === 'Father Christmas', spawned);

// 2. he saves under his own type, so he reloads as Claus rather than as a trader
const saved = await ev(() => {
  const g = window.__bf.game;
  return g.entities.serialize().filter((e) => e.t === 'mob' && e.m === 'claus').length;
});
check('Claus is saved with the type claus', saved >= 1, { saved });

// 3. a few ticks in the world without errors
await wait(1500);
const ticks = await ev(() => window.__bf.game.tickCount);
check('the world keeps running with Claus in it', ticks > 20 && errors.length === 0, { ticks, errors });

const pass = results.filter((r) => r === 'PASS').length;
console.log(`${pass}/${results.length} passed`);
await b.close();
