// 2.37: redstone dust, the lever, button and plate, and the Launcher - placed and used with real clicks.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, rclick, page, waitFor } = T;
await ev(() => {
  window.K = (x, y, z) => window.__bf.B.getBlock(window.__bf.game.world.getBlock(window.X + x, window.Y + y, window.Z + z)).key;
  window.put = (x, y, z, k) => window.__bf.setBlock(window.X + x, window.Y + y, window.Z + z, k);
  window.be = (x, y, z) => window.__bf.game.world.blockEntities.get(`${window.X + x},${window.Y + y},${window.Z + z}`);
  window.load = (x, y, z, items) => { const e = window.__bf.game.launcherAt(window.X + x, window.Y + y, window.Z + z); e.items.fill(null); items.forEach((s, i) => { e.items[i] = s; }); };
  window.look = (x, y, z) => window.__bf.aimAt(window.X + x + 0.5, window.Y + y, window.Z + z + 0.5);
  window.wipe = () => { for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) for (let y = 0; y < 5; y++) window.put(x, y, z, 'air'); };
  const f = window.__bf.game.fireworks; window.ups = []; const real = f.launchSky.bind(f); f.launchSky = (...a) => { window.ups.push(a); real(...a); };
});
const place = async (id, x, z) => { await ev(([i, a, c]) => { window.hold(i, 5); window.look(a, 0, c); }, [id, x, z]); await wait(150); await rclick(); };
// ---- built by hand: launcher, two dust, lever
await place('launcher', -1, -3); await place('redstone', 0, -3); await place('redstone', 1, -3); await place('lever', 2, -3);
let r = await ev(() => [window.K(-1, 0, -3), window.K(0, 0, -3), window.K(1, 0, -3), window.K(2, 0, -3)]);
check('all four go down by hand; the Launcher faces you', r.join() === 'launcher:s,redstone_wire,redstone_wire,lever', r);
// fill it through its own screen
await ev(() => { const g = window.__bf.game; window.hold('sky_rocket_2', 3); g.inventory.set(1, { id: 'charge_star_trail', count: 3 }); window.look(-1, 0.5, -3); }); await wait(200); await rclick();
r = await ev(() => ({ o: window.__bf.ui.get().overlay, n: window.__bf.game.screen?.group('chest').length })); check('its screen opens with nine slots', r.o === 'launcher' && r.n === 9, r);
check('and is titled Launcher', (await page.textContent('[data-testid=inventory-screen]')).includes('Launcher'));
await ev(() => { const h = window.__bf.game.screen; for (const id of ['sky_rocket_2', 'charge_star_trail']) h.click(['hotbar', 'main'].flatMap((g) => h.group(g)).find((q) => h.get(q)?.id === id), 0, true); }); await wait(150); await page.screenshot({ path: '/tmp/shots/launcher_ui.png' });
await page.keyboard.press('Escape'); await wait(300);
r = await ev(() => ({ it: window.be(-1, 0, -3).items.filter(Boolean).map((s) => s.id + s.count), scr: !!window.__bf.game.screen, o: window.__bf.ui.get().overlay })); check('shift-click fills it, and it closes cleanly', r.it.join() === 'sky_rocket_23,charge_star_trail3' && !r.scr && !r.o, r);
// lever by hand
await ev(() => { window.hold(null); window.look(2, 0.2, -3); }); await wait(200); await rclick();
r = await ev(() => ({ k: [window.K(0, 0, -3), window.K(1, 0, -3), window.K(2, 0, -3)], ups: window.ups.length, a: window.ups[0]?.slice(4), left: window.be(-1, 0, -3).items.filter(Boolean).map((s) => s.count) }));
check('the lever lights the dust and one rocket goes up with its charge', r.k.join() === 'redstone_wire_on,redstone_wire_on,lever_on' && r.ups === 1 && r.a[0].shape === 'star' && r.a[0].trail && r.a[1] === 2 && r.left.join() === '2,2', r);
await wait(600); await page.screenshot({ path: '/tmp/shots/launcher.png' });
check('and only one while it stays on', await ev(() => window.ups.length) === 1);
await ev(() => window.look(2, 0.2, -3)); await wait(100); await rclick(); check('off again: dark dust, nothing fired', await ev(() => window.K(0, 0, -3) === 'redstone_wire' && window.K(2, 0, -3) === 'lever' && window.ups.length === 1));
// button by hand
await ev(() => { window.put(2, 0, -3, 'stone_button'); window.look(2, 0.1, -3); }); await wait(200); await rclick();
r = await ev(() => [window.K(2, 0, -3), window.ups.length]); await wait(1500); const r2 = await ev(() => [window.K(2, 0, -3), window.K(1, 0, -3), window.ups.length]);
check('a button fires it once and pops up after a second', r.join() === 'stone_button_on,2' && r2.join() === 'stone_button,redstone_wire,2', [r, r2]);
// plate: walked onto
await ev(() => { window.put(2, 0, -3, 'pressure_plate'); const g = window.__bf.game; g.teleport(window.X + 2.5, window.Y, window.Z - 2.5); }); await wait(400);
const p1 = await ev(() => [window.K(2, 0, -3), window.ups.length]); await wait(1300); const p2 = await ev(() => [window.K(2, 0, -3), window.ups.length]); await ev(() => window.__bf.game.teleport(window.X + 5.5, window.Y, window.Z + 5.5)); await wait(1500); const p3 = await ev(() => [window.K(2, 0, -3), window.ups.length]);
check('a plate works while you stand on it', p1.join() === 'pressure_plate_on,3' && p2.join() === 'pressure_plate_on,3' && p3.join() === 'pressure_plate,3', [p1, p2, p3]);
await ev(() => { const g = window.__bf.game; window.load(-1, 0, -3, [{ id: 'sky_rocket', count: 9 }]); const c = g.entities.spawnMob('cow', window.X + 2.5, window.Y, window.Z - 2.5, g); c.speed = 0; window.cow = c; }); check('a cow sets it off too', await waitFor(() => window.ups.length === 4, 3000)); await ev(() => window.clearMobs());
// reach, steps, several at once, cutting the line
r = await ev(() => { window.wipe(); window.ups.length = 0; for (let x = -10; x <= 9; x++) window.put(x, 0, 0, 'redstone_wire'); window.put(-11, 0, 0, 'lever_on'); let n = 0; for (let x = -10; x <= 9; x++) if (window.K(x, 0, 0) === 'redstone_wire_on') n++; window.put(-5, 0, 0, 'air'); let m = 0; for (let x = -10; x <= 9; x++) if (window.K(x, 0, 0) === 'redstone_wire_on') m++; return [n, m]; });
check('a signal reaches 15 blocks, and stops where the line is cut', r.join() === '15,5', r);
r = await ev(() => { window.wipe(); window.ups.length = 0; const g = window.__bf.game; window.put(1, 0, 0, 'stone'); window.put(2, 0, 0, 'stone'); window.put(2, 1, 0, 'stone'); window.put(0, 0, 0, 'redstone_wire'); window.put(1, 1, 0, 'redstone_wire'); window.put(2, 2, 0, 'redstone_wire'); for (const [x, y, z] of [[3, 2, 0], [2, 2, 1], [2, 2, -1]]) { window.put(x, y, z, 'launcher'); window.load(x, y, z, [{ id: 'sky_rocket', count: 1 }, { id: 'charge_ball', count: 1 }]); } window.put(-1, 0, 0, 'lever'); const before = window.ups.length; window.put(-1, 0, 0, 'lever_on'); return { before, after: window.ups.length, top: window.K(2, 2, 0), empty: window.be(3, 2, 0).items.every((s) => !s) }; });
check('it climbs steps and sets off three Launchers together', r.before === 0 && r.after === 3 && r.top === 'redstone_wire_on' && r.empty, r);
// other ammunition, and a blocked top
r = await ev(() => { window.wipe(); window.clearMobs(); window.ups.length = 0; const g = window.__bf.game, go = () => { window.put(1, 0, 0, 'lever'); window.put(1, 0, 0, 'lever_on'); }; window.put(0, 0, 0, 'launcher'); const n = (t) => g.entities.list.filter((e) => e.type === t && !e.removed).length;
  window.load(0, 0, 0, [{ id: 'arrow', count: 2 }]); go(); const arrows = n('arrow'); window.load(0, 0, 0, [{ id: 'apple', count: 2 }]); go(); const apples = g.entities.list.filter((e) => e.type === 'item' && e.stack.id === 'apple').map((e) => e.stack.count); window.load(0, 0, 0, [{ id: 'charge_ball', count: 2 }]); go(); const ch = window.be(0, 0, 0).items[0].count; window.put(0, 1, 0, 'stone'); window.load(0, 0, 0, [{ id: 'sky_rocket', count: 2 }]); go(); return { arrows, apples, ch, ups: window.ups.length, kept: window.be(0, 0, 0).items[0].count }; });
check('arrows shoot, other things drop out, a charge alone stays put, and a covered Launcher keeps its rocket', r.arrows === 1 && r.apples.join() === '1' && r.ch === 2 && r.ups === 0 && r.kept === 2, r);
// saving, breaking, and support
r = await ev(() => { const g = window.__bf.game; const k = `${window.X},${window.Y},${window.Z}`; const saved = JSON.parse(JSON.stringify([...g.world.blockEntities])).find((e) => e[0] === k)[1]; window.clearMobs(); window.hold('iron_pickaxe'); g.breakBlockAt(window.X, window.Y, window.Z, true, true); const it = g.entities.list.filter((e) => e.type === 'item' && !e.removed).map((e) => e.stack.id).sort(); return { live: saved.live, n: saved.items[0].count, it }; });
check('a Launcher is saved with its things, and spills them when broken', r.live === true && r.n === 2 && r.it.includes('launcher') && r.it.includes('sky_rocket'), r);
await ev(() => { window.wipe(); window.clearMobs(); window.put(0, 0, 0, 'stone'); window.put(0, 1, 0, 'redstone_wire'); window.put(1, 0, 0, 'stone'); window.put(1, 1, 0, 'lever'); window.put(0, 0, 0, 'air'); window.put(1, 0, 0, 'air'); });
check('dust and levers drop when the ground goes', await waitFor(() => window.K(0, 1, 0) === 'air' && window.K(1, 1, 0) === 'air' && window.items('redstone') === 1 && window.items('lever') === 1, 4000));
r = await ev(async () => { const { TEXTURE_NAMES } = await import('/src/meshing/textureNames.ts'); return TEXTURE_NAMES.length; }); check('the texture list still fits (11 bits since 2.38)', r < 2048, r);
const ok = await T.end(); process.exit(ok ? 0 : 1);
