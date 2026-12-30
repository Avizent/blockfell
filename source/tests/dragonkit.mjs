// Shared set-up for the dragon tests: a survival world with a clear stone platform high up.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
export async function start({ touch = false } = {}) {
  fs.mkdirSync('/tmp/shots', { recursive: true });
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  });
  const page = await (await b.newContext(touch ? { viewport: { width: 1080, height: 810 }, hasTouch: true, isMobile: true } : { viewport: { width: 1000, height: 700 } })).newPage();
  const results = [], errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const T = {
    b, page, results, errors,
    check: (name, ok, info = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info)?.slice(0, 500)); },
    ev: (fn, arg) => page.evaluate(fn, arg), wait: (ms) => page.waitForTimeout(ms),
    waitFor: async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(100); } return false; },
    rclick: async () => { await page.mouse.click(500, 350, { button: 'right' }); await page.waitForTimeout(350); },
    aim: () => page.evaluate(() => { const d = window.dragons()[0]; window.__bf.aimAt(d.x, d.y + 0.9, d.z); }),
    use: async (id, n = 1) => { await page.evaluate(([i, c]) => window.hold(i, c), [id, n]); await T.aim(); await page.waitForTimeout(200); await T.rclick(); },
    chat: () => page.evaluate(() => (window.__bf.ui.get().chat ?? []).map((c) => c.text ?? String(c)).slice(-6)),
    end: async () => { T.check('no page errors', !errors.length, errors.slice(0, 3)); await b.close(); console.log(`\n${results.filter(Boolean).length}/${results.length} passed`); return results.every(Boolean); },
  };
  await page.goto(process.env.URL || 'http://localhost:5173/');
  const go = (id) => page.click(`[data-testid=${id}]`);
  await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
  await go('btn-singleplayer'); await T.wait(300); await go('btn-create-new'); await go('btn-create-world');
  await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
  await T.ev(() => {
    window.__bf.allowUnlocked(true);
    const g = window.__bf.game; g.rules.doMobSpawning = false; g.rules.doDaylightCycle = false; g.dayNight.time = 6000;
    g.player.gameMode = 'survival';
    for (const e of g.entities.list) if (e.type === 'mob') e.removed = true;
    const X = Math.floor(g.player.x), Z = Math.floor(g.player.z), Y = 100;
    for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) window.__bf.setBlock(X + x, Y, Z + z, 'stone');
    Object.assign(window, { X, Y: Y + 1, Z });
    g.teleport(X + 0.5, Y + 1, Z + 0.5);
    window.dragons = () => g.entities.list.filter((e) => e.mobType === 'dragon' && !e.removed && e.alive);
    window.hold = (id, n = 1) => { g.inventory.set(g.inventory.selected, id ? { id, count: n } : null); g.inventory.changed(); };
    window.clearMobs = () => { for (const e of g.entities.list) if (e.type === 'mob' || e.type === 'item') e.removed = true; g.tick(); };
    window.mine = (el, dx = 0, dz = -3) => { window.clearMobs(); const d = g.entities.spawnMob('dragon', X + 0.5 + dx, Y + 1, Z + 0.5 + dz, g); d.setElement(el); d.tame(); d.sitting = true; return d; };
    window.items = (id) => g.entities.list.filter((e) => e.type === 'item' && !e.removed && e.stack.id === id).length + g.inventory.slots.filter((s) => s?.id === id).length;
  });
  await T.wait(1200);
  return T;
}
