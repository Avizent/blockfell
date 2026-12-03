// Tests for 2.19.5: sharper rendering (anisotropic block textures, render scale 100% on touch, Smooth Edges option, inventory icons at device pixel ratio).
// node tests/t_v2195.mjs   (dev server running on :5173)
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://localhost:5173/';
const results = [];
const check = (name, ok, info = '') => { results.push(ok ? 'PASS' : 'FAIL'); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 400)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const errors = [];
const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.evaluate(() => localStorage.removeItem('blockfell.options.v1'));
await page.reload();
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
const a = await page.evaluate(() => {
  const e = window.__bf.engine;
  return { aniso: e.renderer.atlas.array.anisotropy, max: e.renderer.gl.capabilities.getMaxAnisotropy(), smooth: e.options.antialias, scale: e.options.renderScale };
});
check('block textures use the GPU\'s anisotropic filtering', a.aniso > 1 && a.aniso === a.max, a);
check('desktop default: Smooth Edges off, render scale 100%', a.smooth === false && a.scale === 1, a);
// toggling the option stores it (applies on restart)
await page.evaluate(() => window.__bf.engine.setOption('antialias', true));
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('blockfell.options.v1') || '{}').antialias);
check('Smooth Edges option is saved', stored === true, stored);
await page.evaluate(() => window.__bf.engine.setOption('antialias', false));
check('no page errors', errors.length === 0, errors);
const failed = results.filter((x) => x === 'FAIL').length;
console.log(`\n${results.length - failed}/${results.length} passed`);
await b.close();
process.exit(failed ? 1 : 0);
