// 2.44: a church the player builds, with a crafted Church Altar.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, rclick, page } = T;
await ev(() => { const g = window.__bf.game; window.put = (x, y, z, k) => window.__bf.setBlock(window.X + x, window.Y + y, window.Z + z, k); window.clearMobs();
  window.church = (roof, walls) => { for (let x = -3; x <= 3; x++) for (let z = -6; z <= 0; z++) for (let y = -1; y <= 5; y++) { const e = Math.abs(x) === 3 || z === -6 || z === 0; window.put(x, y, z, y === 5 ? (roof ? 'planks' : 'air') : y === -1 ? 'stone_bricks' : walls && e && !(x === 0 && z === 0 && y < 2) ? 'stone_bricks' : 'air'); } window.put(0, 0, -5, 'church_altar'); };
  window.go = (x, z) => g.teleport(window.X + 0.5 + x, window.Y, window.Z + 0.5 + z); window.t = (n) => { for (let i = 0; i < n; i++) g.tick(); }; window.C = () => g.churchCredits; window.reset = () => { g.churchCredits = 0; g.churchWait = 0; }; });
let r;
r = await ev(async () => { const { recipes } = await import('/src/crafting/recipes.ts'); const g = 'gold_ingot', d = 'diamond', s = 'sandstone'; return recipes.match([g, d, g, g, s, g, s, s, s].map((id) => ({ id, count: 1 })), 3, 3)?.result ?? null; }); check('the altar can be crafted', r?.id === 'church_altar', r);
r = await ev(() => { window.church(false, true); window.reset(); window.go(0, -3); window.t(30); return window.C(); }); check('no blessing without a roof', r === 0, r);
r = await ev(() => { window.church(true, false); window.reset(); window.t(30); return window.C(); }); check('nor without enough stone', r === 0, r);
await page.mouse.move(500, 350); await wait(300); await ev(() => { window.__bf.game.inventory.slots.fill(null); window.__bf.aimAt(window.X + 0.5, window.Y + 0.5, window.Z - 4.1); }); await wait(300); await rclick(); await wait(300); await ev(() => window.__bf.aimAt(window.X + 0.5, window.Y + 0.5, window.Z - 4.1)); await rclick(); await wait(400);
r = await ev(() => document.body.innerText); check('using the altar says what is missing', /still needs \d+ more bricks/.test(r), r.slice(-300));
r = await ev(() => { window.church(true, true); window.reset(); window.go(0, 3); window.t(30); const out = window.C(); window.go(0, -3); window.t(30); return [out, window.C(), window.__bf.game.progress.done.has('church')]; }); check('inside a finished church you are blessed, outside not', r[0] === 0 && r[1] === 1 && r[2], r);
await ev(() => window.go(0, -2)); await ev(() => window.__bf.aimAt(window.X + 0.5, window.Y + 0.6, window.Z - 4.5)); await wait(700); await page.screenshot({ path: '/tmp/shots/church.png' });
r = await ev(() => { window.put(1, 0, -5, 'church_altar'); window.t(2000); const a = window.C(); window.__bf.game.churchWait = 15; window.t(40); return [a, window.C()]; }); check('a second altar gives nothing extra; ten minutes later, another blessing', r[0] === 1 && r[1] === 2, r);
r = await ev(() => { const g = window.__bf.game, p = g.player; p.gameMode = 'survival'; p.health = 20; p.invulnerable = 0; g.damagePlayer(5, { x: 0, y: 0, z: 0, kind: 'fall' }); return [p.health, window.C(), g.churchHalo > 0]; }); check('the next blow is turned aside', r[0] === 20 && r[1] === 1 && r[2], r);
r = await ev(() => { const g = window.__bf.game; g.churchCredits = 3; g.churchWait = 0; window.t(30); return [window.C(), g.churchWait]; }); check('never more than three', r[0] === 3 && r[1] === 0, r);
r = await ev(() => { const g = window.__bf.game; g.churchWait = 777; return g.snapshot().record.player.churchWait; }); check('the wait is saved', r === 777, r);
const ok = await T.end(); process.exit(ok ? 0 : 1);
