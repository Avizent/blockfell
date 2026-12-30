// Tests for 2.34 (phase 4): Glide boost — using a Sky Rocket while gliding.
// node tests/t_glideboost.mjs   (dev server running on :5173)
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

// --- Test 1: Glide boost applies velocity ---
// Set up: give a sky_rocket, enable wings, put player airborne and gliding
await ev(() => {
  const g = window.__bf.game; const inv = g.inventory; const p = g.player;
  p.creative = false;
  // Give sky rockets in selected slot
  inv.set(inv.selected, { id: 'sky_rocket', count: 4 });
  // Put a charge in off hand
  inv.set(40, { id: 'charge_star', count: 2 });
  // Simulate gliding: put player in the air and set gliding flags
  p.y += 60;
  p.onGround = false;
  p.gliding = true;
  p.glideMoth = false;
  p.vy = -0.5;
  p.pitch = 0.0; // looking level
  p.yaw = 0;
  // Record pre-boost state
  window.__boostPre = { vx: p.vx, vy: p.vy, vz: p.vz, rockets: inv.get(inv.selected)?.count, charges: inv.get(40)?.count };
});

// Trigger the boost
await ev(() => {
  const g = window.__bf.game; const inv = g.inventory;
  g.boostGlide(inv.selected);
});

const r1 = await ev(() => {
  const g = window.__bf.game; const inv = g.inventory; const p = g.player;
  const pre = window.__boostPre;
  const speedNow = Math.hypot(p.vx, p.vy, p.vz);
  const speedPre = Math.hypot(pre.vx, pre.vy, pre.vz);
  return {
    boosted: speedNow > speedPre + 0.5,
    rocketConsumed: (inv.get(inv.selected)?.count ?? 0) === pre.rockets - 1,
    chargeConsumed: (inv.get(40)?.count ?? 0) === pre.charges - 1,
  };
});
check('glide boost increases speed', r1.boosted, r1);
check('boost consumes one rocket', r1.rocketConsumed, r1);
check('boost consumes one charge', r1.chargeConsumed, r1);

// --- Test 2: Boost without charge (plain rocket) ---
await ev(() => {
  const g = window.__bf.game; const inv = g.inventory; const p = g.player;
  inv.set(40, null); // clear off hand
  inv.set(inv.selected, { id: 'sky_rocket', count: 2 });
  p.vx = 0; p.vy = -0.3; p.vz = 0;
  p.gliding = true;
  g.useDelay = 0;
  window.__boostPre2 = { vx: p.vx, vy: p.vy, vz: p.vz, rockets: 2 };
});
await ev(() => {
  const g = window.__bf.game;
  g.boostGlide(g.inventory.selected);
});
const r2 = await ev(() => {
  const g = window.__bf.game; const inv = g.inventory; const p = g.player;
  const pre = window.__boostPre2;
  const speedNow = Math.hypot(p.vx, p.vy, p.vz);
  const speedPre = Math.hypot(pre.vx, pre.vy, pre.vz);
  return {
    boosted: speedNow > speedPre + 0.3,
    rocketConsumed: (inv.get(inv.selected)?.count ?? 0) === pre.rockets - 1,
    offhandEmpty: inv.get(40) === null,
  };
});
check('plain boost (no charge) works', r2.boosted, r2);
check('plain boost consumes rocket', r2.rocketConsumed, r2);
check('plain boost leaves offhand empty', r2.offhandEmpty, r2);

// --- Tests 3 and 4: a real right-click, wearing Starwings in the air, then standing on the ground ---
const click = async () => { await page.mouse.click(500, 350, { button: 'right' }); await wait(300); };
await ev(() => {
  window.__bf.allowUnlocked(true);
  const g = window.__bf.game, inv = g.inventory, p = g.player;
  for (let i = 36; i < 40; i++) inv.set(i, null);
  for (let i = 36; i < 40 && !g.wearingWings(); i++) { inv.set(i, { id: 'star_wings', count: 1 }); if (!g.wearingWings()) inv.set(i, null); }
  inv.set(inv.selected, { id: 'sky_rocket', count: 10 }); inv.set(40, null);
  const real = g.boostGlide.bind(g); window.__boosts = 0; g.boostGlide = (s) => { window.__boosts++; real(s); };
  const X = p.x, Z = p.z; g.teleport(X, 118, Z); p.vx = p.vy = p.vz = 0; p.gliding = true; window.__bf.look(0, 0);
});
await wait(200);
const g0 = await ev(() => window.__bf.game.player.gliding);
await click();
const r3 = await ev(() => { const g = window.__bf.game, p = g.player; return { boosts: window.__boosts, speed: Math.hypot(p.vx, p.vz), left: g.inventory.selectedStack?.count }; });
check('a right-click while gliding boosts you', g0 && r3.boosts === 1 && r3.speed > 0.5 && r3.left === 9, [g0, r3]);
await ev(() => { const g = window.__bf.game, p = g.player; const x = Math.floor(p.x), z = Math.floor(p.z); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) window.__bf.setBlock(x + i, 110, z + j, 'stone'); g.teleport(x + 0.5, 111, z + 0.5); p.gliding = false; p.vx = p.vy = p.vz = 0; window.__bf.look(0, 0); });
await wait(500);
const at = await ev(() => { const g = window.__bf.game; g.fireworks.rockets = []; return [g.player.x, g.player.z]; });
await click();
const r4 = await ev(([x, z]) => { const g = window.__bf.game; return { moved: Math.hypot(g.player.x - x, g.player.z - z), up: g.fireworks.active, boosts: window.__boosts }; }, at);
check('on the ground it launches instead, and you stay put', r4.moved < 0.05 && r4.up > 0 && r4.boosts === 1, r4);

// --- No page errors ---
check('no page errors', errors.length === 0, errors);

await b.close();
const p = results.filter(r => r === 'PASS').length, f = results.length - p;
console.log(`\n${p}/${results.length} passed${f ? `, ${f} FAILED` : ''}`);
process.exit(f ? 1 : 0);
