// Tests for 2.33: the chapel blessings and the halo timer show in the effects list.
// node tests/t_chapelhud.mjs   (dev server running on :5173)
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
await ev(() => { const g = window.__bf.game; g.rules.doMobSpawning = false; g.player.gameMode = 'creative'; });

// no credits: no chapel rows
await ev(() => { const g = window.__bf.game; g.churchCredits = 0; g.churchHalo = 0; for (let i = 0; i < 20; i++) g.tick(); });
let rows = await ev(() => ({ credits: !!document.querySelector('[data-testid=chapel-credits]'), halo: !!document.querySelector('[data-testid=chapel-halo]') }));
check('no chapel rows without blessings', !rows.credits && !rows.halo, rows);

// two credits: the blessing row shows the count
await ev(() => { const g = window.__bf.game; g.churchCredits = 2; for (let i = 0; i < 20; i++) g.tick(); });
await wait(300);
const credit = await ev(() => document.querySelector('[data-testid=chapel-credits]')?.textContent ?? null);
check('the blessing row shows the count', credit === 'Blessing x2', credit);

// a blow is turned aside: the halo row appears with time left, and the credit is spent
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.player.health = 20; g.player.invulnerable = 0; g.churchHalo = 0; g.damagePlayer(4, { x: g.player.x + 1, y: g.player.y, z: g.player.z, kind: 'mob' }); for (let i = 0; i < 10; i++) g.tick(); g.player.gameMode = 'creative'; });
await wait(300);
const halo = await ev(() => ({ row: document.querySelector('[data-testid=chapel-halo]')?.textContent ?? null, credit: document.querySelector('[data-testid=chapel-credits]')?.textContent ?? null }));
check('the halo row shows while the halo lasts', !!halo.row && /Blessed/.test(halo.row), halo);
check('the credit count drops after the blow', halo.credit === 'Blessing x1', halo);

// the halo ends and its row goes away
await ev(() => { const g = window.__bf.game; for (let i = 0; i < 120; i++) g.tick(); });
await wait(300);
const after = await ev(() => document.querySelector('[data-testid=chapel-halo]') !== null);
check('the halo row goes away when the halo ends', after === false);

check('no script errors', errors.length === 0, errors.slice(0, 5));
await b.close();
console.log(`\n${results.filter((r) => r === 'PASS').length}/${results.length} passed`);
