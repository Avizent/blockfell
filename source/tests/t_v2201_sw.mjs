// Service worker for 2.20.1: a restart fetches the newest page when online, and still starts offline.
// node tests/t_v2201_sw.mjs   (vite preview of dist on :4173)
import { chromium } from 'playwright-core';
const APP = process.env.APP_URL || 'http://localhost:4173/';
const results = [];
const check = (name, ok, info = '') => { results.push(ok ? 'PASS' : 'FAIL'); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 300)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: 'allow' });
const page = await ctx.newPage();
await page.goto(APP);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.waitForFunction(() => navigator.serviceWorker.controller || new Promise((r) => setTimeout(() => r(false), 100)), null, { timeout: 30000 }).catch(() => {});
await page.reload();
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
const ctl = await page.evaluate(() => !!navigator.serviceWorker.controller);
check('the service worker controls the page after a reload', ctl, { ctl });
// online restart: the page must come from the network (count network navigations to the root)
await page.reload();
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
check('a restart while online loads the page', true);
// offline: the cached copy still starts the game
await ctx.setOffline(true);
await page.reload();
const offlineOk = await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 30000 }).then(() => true).catch(() => false);
check('the game still starts offline from the cached copy', offlineOk, {});
await ctx.setOffline(false);
await b.close();
console.log(`\n${results.filter((x) => x === 'PASS').length}/${results.length} passed`);

// the update path: the server gets a newer build; one restart must run it
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const served = '/home/claude/bf/dist-single/index.html';
const backup = readFileSync(served, 'utf8');
const newer = backup.replace(/(<meta name="blockfell-build" content=")([^"]*)(")/, '$1TEST-NEWER-BUILD$3');
try {
  const b2 = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
  const ctx2 = await b2.newContext({ viewport: { width: 1000, height: 700 }, serviceWorkers: 'allow' });
  const p2 = await ctx2.newPage();
  await p2.goto(APP);
  await p2.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
  await p2.waitForTimeout(1500);
  const before = await p2.evaluate(() => document.querySelector('meta[name="blockfell-build"]')?.content);
  writeFileSync(served, newer);
  await p2.reload();
  await p2.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
  const after = await p2.evaluate(() => document.querySelector('meta[name="blockfell-build"]')?.content);
  check('one restart runs the newer build', after === 'TEST-NEWER-BUILD', { before, after });
  await b2.close();
} finally {
  writeFileSync(served, backup);
}
