// 2.38: a game controller, played through the browser's own gamepad call (a pretend pad).
import { start } from './dragonkit.mjs';
const touch = process.env.TOUCH === '1';
const T = await start({ touch }); const { ev, check, wait, page } = T;
await ev(() => {
  window.pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.padOn === false ? null : window.pad];
  window.btn = (i, on) => { window.pad.buttons[i] = { pressed: on, value: on ? 1 : 0 }; };
  window.__bf.allowUnlocked(false);
  const g = window.__bf.game; g.player.pitch = 0; g.player.yaw = 0;
});
const tap = async (i, ms = 120) => { await ev((i) => window.btn(i, true), i); await wait(ms); await ev((i) => window.btn(i, false), i); await wait(120); };
const axes = (a) => ev((a) => { window.pad.axes = a; }, a);
const st = () => ev(() => { const g = window.__bf.game, p = g.player, s = window.__bf.ui.get(); return { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, sel: g.inventory.selected, o: s.overlay, pad: s.pad, sneak: p.sneaking, screen: s.screen, touch: !!document.querySelector('.touch-joy, .touch-controls, [class*=touch-b]') }; });
if (touch) check('on-screen buttons show before the controller is used', (await st()).touch, await st());
let a = await st(); await axes([0, -1, 0, 0]); await wait(900); await axes([0, 0, 0, 0]); await wait(200); let b = await st();
check('left stick walks, and the controller takes over', b.pad && a.z - b.z > 2 && Math.abs(b.x - a.x) < 0.3 && b.o === null, [a, b]);
if (touch) check('and the on-screen buttons go away', !b.touch, b);
a = await st(); await axes([0.3, 0, 0, 0]); await wait(600); await axes([0, 0, 0, 0]); await wait(200); b = await st(); check('a gentle push walks slowly', b.x - a.x > 0.05 && b.x - a.x < 1.5, [a.x, b.x]);
a = await st(); await axes([0, 0, 1, 0]); await wait(400); await axes([0, 0, 0, 0]); await wait(150); b = await st(); check('right stick turns the view', a.yaw - b.yaw > 0.5 && a.yaw - b.yaw < 3.5, [a.yaw, b.yaw]);
a = await st(); await axes([0, 0, 0, 0.9]); await wait(300); await axes([0, 0, 0, 0]); await wait(150); b = await st(); check('and looks down', b.pitch < a.pitch - 0.1, [a.pitch, b.pitch]);
await axes([0.1, 0.1, 0.1, -0.1]); a = await st(); await wait(400); b = await st(); check('a worn stick does not drift', Math.hypot(b.x - a.x, b.z - a.z) < 0.02 && a.yaw === b.yaw, [a, b]); await axes([0, 0, 0, 0]);
await ev(() => window.btn(0, true)); let top = 0; for (let i = 0; i < 8; i++) { await wait(60); top = Math.max(top, (await st()).y); } await ev(() => window.btn(0, false)); await wait(500); check('bottom button jumps', top - b.y > 0.8, [b.y, top]);
await tap(5); await tap(5); await tap(4); b = await st(); check('bumpers change hotbar slot', b.sel === 1, b); await tap(4);
await tap(1); a = await st(); await tap(1); b = await st(); check('right button switches sneaking on and off', a.sneak && !b.sneak, [a.sneak, b.sneak]);
// triggers
let r = await ev(() => { const g = window.__bf.game; g.teleport(window.X + 0.5, window.Y, window.Z + 0.5); window.__bf.setBlock(window.X, window.Y, window.Z - 3, 'dirt'); window.__bf.aimAt(window.X + 0.5, window.Y + 0.5, window.Z - 2.5); g.inventory.set(0, { id: 'iron_shovel', count: 1 }); g.inventory.set(1, { id: 'planks', count: 4 }); g.inventory.changed(); });
await wait(200); await ev(() => window.btn(7, true)); await wait(1200); await ev(() => window.btn(7, false)); await wait(200);
check('right trigger mines', await ev(() => window.__bf.B.getBlock(window.__bf.game.world.getBlock(window.X, window.Y, window.Z - 3)).key === 'air'));
await tap(5); await ev(() => window.__bf.aimAt(window.X + 0.5, window.Y, window.Z - 2.5)); await wait(150); await tap(6); check('left trigger places', await ev(() => window.__bf.B.getBlock(window.__bf.game.world.getBlock(window.X, window.Y, window.Z - 3)).key === 'planks'));
// inventory with the pointer
await tap(3); b = await st(); check('top button opens the inventory, with a pointer', b.o === 'inventory' && await ev(() => document.getElementById('pad-pointer')?.style.display === 'block'), b);
const goTo = async (sel) => { for (let i = 0; i < 400; i++) { const d = await ev((sel) => { const e = document.querySelector(sel); const q = e.getBoundingClientRect(), p = new DOMMatrix(document.getElementById('pad-pointer').style.transform); const dx = q.x + q.width / 2 - p.e, dy = q.y + q.height / 2 - p.f, m = Math.hypot(dx, dy); window.pad.axes = m < 6 ? [0, 0, 0, 0] : [dx / m * Math.min(1, 0.24 + m / 250), dy / m * Math.min(1, 0.24 + m / 250), 0, 0]; return m; }, sel); if (d < 6) return true; await wait(16); } return false; };
await ev(() => { const s = [...document.querySelectorAll('.slot')]; s.forEach((e, i) => { e.dataset.n = i; }); window.slotN = s.length; });
await page.screenshot({ path: '/tmp/shots/pad_inv.png' });
r = await ev(() => { const h = window.__bf.game.screen; return { hot: h.group('hotbar'), main: h.group('main'), n: window.slotN }; });
// find the on-screen slot holding planks by its picture title, then move it
const from = await ev(() => { const s = [...document.querySelectorAll('.slot')]; const q = s.slice(-9); q[1].id = 'src-slot'; s[s.length - 20].id = 'dst-slot'; return s.length; });
const ok1 = await goTo('#src-slot'); await tap(0); const cur = await ev(() => window.__bf.game.screen.cursor.stack?.id ?? null); const ok2 = await goTo('#dst-slot'); await tap(0); r = await ev(() => ({ cur: window.__bf.game.screen.cursor.stack, at: window.__bf.game.inventory.slots.findIndex((s) => s?.id === 'planks') }));
check('pick a stack up and put it down with the pointer', ok1 && ok2 && cur === 'planks' && !r.cur && r.at > 8, { ok1, ok2, cur, r, from });
await tap(1); b = await st(); check('right button goes back', b.o === null, b);
await tap(9); b = await st(); check('start pauses', b.o === 'pause', b);
await ev(() => { const e = [...document.querySelectorAll('button, .btn')].find((q) => /options/i.test(q.textContent)); e.id = 'opt'; }); await goTo('#opt'); await tap(0); b = await st(); check('a menu button is clicked', b.o === 'options', b); await page.screenshot({ path: '/tmp/shots/pad_opt.png' });
await tap(1); await tap(1); b = await st(); check('back, back: playing again', b.o === null && b.pad, b);
await axes([0, -1, 0, 0]); await wait(400); await ev(() => { window.padOn = false; window.dispatchEvent(new Event('gamepaddisconnected')); }); await wait(400); a = await st(); await wait(400); b = await st(); check('unplugged: paused, not walking away', a.o === 'pause' && !a.pad && Math.hypot(a.x - b.x, a.z - b.z) < 0.01, [a, b]);
if (!touch) { await ev(() => { window.padOn = true; window.pad.axes = [0, 0, 0, 0]; }); await tap(0); await ev(() => window.__bf.engine ? 0 : 0); await page.mouse.move(300, 300); await page.mouse.down(); await page.mouse.up(); await wait(200); b = await st(); check('using the mouse hands control back', !b.pad, b); }
const ok = await T.end(); process.exit(ok ? 0 : 1);
