// Tests for 2.24: a second seat. A plain boat has a bow seat for one calm creature (sneak and use on the
// empty boat); a minecart carries up to two calm creatures behind the driver, and a sneak-use lets out
// only the last one. node tests/t_v2218.mjs   (dev server running on :5173)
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
await ev(() => { const g = window.__bf.game; g.player.gameMode = 'survival'; g.rules.keepInventory = false; window.__near = []; });

// a calm creature `dx` blocks away from the player (kept in window.__near)
const spawnNear = (type, dx, dz) => ev(([type, dx, dz]) => {
  const g = window.__bf.game; const p = g.player;
  const x = Math.floor(p.x) + dx, z = Math.floor(p.z) + dz;
  const y = g.world.highestSolid(x, z) + 1;
  const m = g.entities.spawnMob(type, x + 0.5, y, z + 0.5, g);
  window.__near.push(m);
  return window.__near.length - 1;
}, [type, dx, dz]);

// ---- 1. the bow seat
const boatSpot = await ev(() => {
  const g = window.__bf.game; const p = g.player;
  const x = Math.floor(p.x) - 4, z = Math.floor(p.z);
  const y = g.world.highestSolid(x, z) + 1;
  const bt = g.entities.spawnBoat(x + 0.5, y, z + 0.5, 0);
  window.__boat = bt;
  return { x: x + 0.5, z: z + 0.5 };
});
const cow = await spawnNear('chicken', -4, 1);
await ev(() => window.__bf.game.boatSeatTap(window.__boat));
const seated = await ev((i) => ({ n: window.__boat.passengers.length, cart: window.__near[i].cartSeat === window.__boat }), cow);
check('a calm creature close to the boat takes the bow seat', seated.n === 1 && seated.cart === true, seated);
await ev(() => { window.__boat.setPos(window.__boat.x + 1, window.__boat.y, window.__boat.z); });
await wait(600);
const rides = await ev((i) => { const m = window.__near[i], bt = window.__boat; return Math.hypot(m.x - bt.x, m.z - bt.z); }, cow);
check('the creature rides along with the boat', rides < 1.5, { rides });
await ev(() => window.__bf.game.boatSeatTap(window.__boat));
const out = await ev((i) => ({ n: window.__boat.passengers.length, cart: window.__near[i].cartSeat }), cow);
check('a second tap lets it out', out.n === 0 && out.cart === null, out);

// nothing close: the boat stays empty and says why
await spawnNear('chicken', -20, 0);
await ev(() => window.__bf.game.boatSeatTap(window.__boat));
const none = await ev(() => window.__boat.passengers.length);
check('with no creature close by, the boat stays empty', none === 0, none);

// ---- 2. the minecart: two creature seats
const cartInfo = await ev(async () => {
  const g = window.__bf.game; const p = g.player;
  const M = await import('/src/entities/Minecart.ts');
  const x = Math.floor(p.x) + 6, z = Math.floor(p.z);
  const y = g.world.highestSolid(x, z) + 1;
  const c = new M.Minecart();
  g.entities.add(c);
  c.setPos(x + 0.5, y, z + 0.5);
  window.__cart = c;
  return { seats: M.CART_SEATS };
});
check('the cart has two creature seats', cartInfo.seats === 2, cartInfo);
// three calm creatures just beside the cart (the pickup reaches 0.9 blocks)
await ev(() => {
  const g = window.__bf.game; const c = window.__cart;
  for (const [dx, dz] of [[0.4, 0.2], [-0.4, 0.2], [0, -0.5]]) {
    const m = g.entities.spawnMob('chicken', c.x + dx, c.y, c.z + dz, g);
    window.__near.push(m);
  }
});
await wait(900);
const carried = await ev(() => {
  const c = window.__cart;
  return { n: c.passengers.length, all: c.passengers.every((m) => m.cartSeat === c), total: c.passengers.length };
});
check('a cart carries two calm creatures and no more', carried.n === 2 && carried.all, carried);
const spots = await ev(() => { const [a, b2] = window.__cart.passengers; return Math.hypot(a.x - b2.x, a.z - b2.z); });
check('the two passengers sit apart', spots > 0.2, { spots });
// move the spare creature away first: a creature standing next to the cart would take the freed seat
await ev(() => { const c = window.__cart; for (const m of window.__near) if (m.cartSeat !== c && !m.removed) m.setPos(c.x + 6, c.y, c.z + 6); });
await ev(() => window.__cart.eject(window.__bf.game, true));
const lastOut = await ev(() => window.__cart.passengers.length);
check('a sneak-use lets only the last passenger out', lastOut === 1, { lastOut });
await ev(() => window.__cart.eject(window.__bf.game));
const allOut = await ev(() => window.__cart.passengers.length);
check('eject lets all passengers out', allOut === 0, { allOut });
check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
