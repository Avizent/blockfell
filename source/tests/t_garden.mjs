// 2.38: saplings, pumpkins, melons and berry bushes; more than 256 textures.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, rclick, page } = T;
await ev(() => {
  const g = window.__bf.game;
  window.K = (x, y, z) => window.__bf.B.getBlock(g.world.getBlock(window.X + x, window.Y + y, window.Z + z)).key;
  window.put = (x, y, z, k) => window.__bf.setBlock(window.X + x, window.Y + y, window.Z + z, k);
  window.look = (x, y, z) => window.__bf.aimAt(window.X + x + 0.5, window.Y + y, window.Z + z + 0.5);
  window.wipe = () => { for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) for (let y = 0; y < 14; y++) window.put(x, y, z, 'air'); };
  window.rt = (x, y, z, n) => { for (let i = 0; i < n; i++) g.randomTick(window.X + x, window.Y + y, window.Z + z, g.world.getBlock(window.X + x, window.Y + y, window.Z + z)); };
  for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) window.put(x, -1, z, 'grass');
});
let r;
// every texture is drawn, and the numbers past 255 survive the trip to the graphics card
r = await ev(async () => { const { TEXTURE_NAMES } = await import('/src/meshing/textureNames.ts'); const a = window.__bf.engine?.renderer?.atlas ?? null; const B = window.__bf.B; return { n: TEXTURE_NAMES.length, hi: B.FACE_LAYER[B.PUMPKIN * 6], name: TEXTURE_NAMES[B.FACE_LAYER[B.PUMPKIN * 6]], a: !!a }; });
check('more than 256 textures, and a block can use a high one', r.n > 256 && r.name === 'pumpkin_side', r);
// plant by hand, one of each
await wait(800); await rclick();
for (const [id, x] of [['sapling_oak', -6], ['sapling_birch', -2], ['sapling_spruce', 2]]) { await ev(([i, a]) => { window.hold(i, 1); window.__bf.game.teleport(window.X + a + 0.5, window.Y, window.Z - 2.5); window.look(a, 0, -5); }, [id, x]); await wait(200); await rclick(); }
r = await ev(() => [window.K(-6, 0, -5), window.K(-2, 0, -5), window.K(2, 0, -5)]); check('saplings are planted by hand on grass', r.join() === 'sapling_oak,sapling_birch,sapling_spruce', r);
await ev(() => window.__bf.game.teleport(window.X + 0.5, window.Y, window.Z + 6.5)); await wait(900);
r = await ev(() => { for (const x of [-6, -2, 2]) window.rt(x, 0, -5, 200); const n = (k) => { let c = 0; for (let x = -12; x < 9; x++) for (let z = -11; z < 1; z++) for (let y = 0; y < 13; y++) if (window.K(x, y, z) === k) c++; return c; }; return { t: [-6, -2, 2].map((x) => window.K(x, 0, -5)), logs: [n('log'), n('birch_log'), n('spruce_log')], leaves: [n('leaves'), n('birch_leaves'), n('spruce_leaves')], adv: window.__bf.game.progress.done.has('replant') }; });
check('each grows into a whole tree of its own kind', r.t.join() === 'log,birch_log,spruce_log' && r.logs[0] >= 4 && r.logs[1] >= 5 && r.logs[2] >= 6 && r.leaves.every((n) => n > 20) && r.adv, r);
await ev(() => window.look(-2, 2, -5)); await wait(1500); await page.screenshot({ path: '/tmp/shots/garden_trees.png' });
r = await ev(() => { window.wipe(); window.put(0, 0, -5, 'sapling_oak'); window.put(0, 3, -5, 'stone'); window.rt(0, 0, -5, 300); const a = window.K(0, 0, -5); window.put(0, 3, -5, 'air'); window.put(2, 3, -5, 'planks'); window.rt(0, 0, -5, 300); return [a, window.K(0, 0, -5), window.K(2, 3, -5)]; });
check('not under a roof, and it leaves your building alone', r.join() === 'sapling_oak,log,planks', r);
r = await ev(() => { window.wipe(); const g = window.__bf.game; window.put(0, 0, 4, 'sapling_oak'); g.teleport(window.X + 0.5, window.Y, window.Z + 4.5); window.rt(0, 0, 4, 200); return window.K(0, 0, 4); }); check('never grows on top of you', r === 'sapling_oak', r);
r = await ev(() => { window.wipe(); const g = window.__bf.game; g.teleport(window.X + 0.5, window.Y, window.Z + 6.5); let n = 0; for (let i = 0; i < 40; i++) { window.put(0, 0, -5, 'sapling_birch'); g.useBoneMeal(window.X, window.Y, window.Z - 5); if (window.K(0, 0, -5) === 'birch_log') n++; window.wipe(); } return n; }); check('bone meal works some of the time', r > 6 && r < 34, r);
r = await ev(() => { window.wipe(); window.clearMobs(); const g = window.__bf.game; let n = 0; for (let i = 0; i < 300; i++) { window.put(0, 1, -5, 'leaves'); g.breakBlockAt(window.X, window.Y + 1, window.Z - 5, true, false); } n = g.entities.list.filter((e) => e.type === 'item' && e.stack.id === 'sapling_oak').reduce((a, e) => a + e.stack.count, 0); window.clearMobs(); return n; }); check('leaves drop saplings now and then', r > 8 && r < 50, r);
// pumpkins and melons
for (const k of ['pumpkin', 'melon']) {
  await ev((k) => { window.wipe(); const g = window.__bf.game; g.teleport(window.X + 0.5, window.Y, window.Z - 1.5); window.put(0, -1, -4, 'farmland_moist'); window.hold(`${k}_seeds`, 2); window.look(0, -0.1, -4); }, k); await wait(250); await rclick();
  r = await ev((k) => { const a = window.K(0, 0, -4); window.__bf.game.teleport(window.X + 0.5, window.Y, window.Z + 6.5); window.rt(0, 0, -4, 60); const b = window.K(0, 0, -4); const f = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => window.K(x, 0, -4 + z)).filter((q) => q === k).length; window.rt(0, 0, -4, 100); const f2 = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, z]) => window.K(x, 0, -4 + z)).filter((q) => q === k).length; return { a, b, f, f2 }; }, k);
  check(`${k}: seeds go in farmland, the stem grows and sets one fruit at a time`, r.a === `${k}_stem:0` && r.b === `${k}_stem:3` && r.f === 1 && r.f2 === 1, r);
}
r = await ev(() => { window.clearMobs(); window.hold('iron_axe'); const g = window.__bf.game; const [x, z] = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([a, b]) => window.K(a, 0, -4 + b) === 'melon'); g.breakBlockAt(window.X + x, window.Y, window.Z - 4 + z, true, true); return { n: g.entities.list.filter((e) => e.type === 'item' && e.stack.id === 'melon_slice').reduce((a, e) => a + e.stack.count, 0), adv: g.progress.done.has('patch') }; }); check('a melon breaks into slices', r.n >= 3 && r.n <= 6 && r.adv, r);
// berries
await ev(() => { window.wipe(); window.clearMobs(); window.put(0, -1, -4, 'grass'); window.__bf.game.teleport(window.X + 0.5, window.Y, window.Z - 1.5); window.hold('berry_bush', 1); window.look(0, 0, -4); }); await wait(250); await rclick();
r = await ev(() => { const a = window.K(0, 0, -4); window.rt(0, 0, -4, 60); return [a, window.K(0, 0, -4)]; }); check('a berry bush is planted and ripens', r.join() === 'berry_bush:0,berry_bush:3', r);
await ev(() => { window.hold(null); window.look(0, 0.4, -4); }); await wait(250); await rclick(); r = await ev(() => [window.K(0, 0, -4), window.__bf.game.inventory.slots.reduce((a, s) => a + (s?.id === 'berries' ? s.count : 0), 0), window.__bf.game.progress.done.has('berries')]); check('picked by hand; the bush stays', r[0] === 'berry_bush:1' && r[1] >= 2 && r[1] <= 3 && r[2], r);
// crafting
r = await ev(async () => { const { recipes } = await import('/src/crafting/recipes.ts'); const m = (w, rows) => recipes.match(rows.map((i) => (i ? { id: i, count: 1 } : null)), w, rows.length / w)?.result ?? null; return [m(1, ['pumpkin']), m(1, ['pumpkin', 'torch']), m(2, ['pumpkin', 'wheat', 'apple', null]), m(2, ['berries', 'berries', 'berries', 'wheat']), m(1, ['melon_slice'])].map((q) => q && q.id + q.count); }).catch((e) => String(e)); console.log('recipes', r);
// a garden for the picture
await ev(() => { window.wipe(); const g = window.__bf.game; g.teleport(window.X + 0.5, window.Y, window.Z + 0.5); for (let x = -4; x <= 4; x++) { window.put(x, -1, -5, 'farmland_moist'); } [0, 1, 2, 3].forEach((s) => { window.put(-4 + s, 0, -5, `pumpkin_stem:${s}`); window.put(1 + s, 0, -4, `berry_bush:${s}`); }); window.put(-1, 0, -4, 'pumpkin'); window.put(-3, 0, -4, 'melon'); window.put(0, 0, -6, 'pumpkin_lantern:s'); window.put(3, 0, -7, 'sapling_oak'); window.put(4, 0, -7, 'sapling_birch'); window.put(5, 0, -7, 'sapling_spruce'); window.look(0, 0, -5); ['sapling_oak', 'pumpkin', 'melon', 'pumpkin_lantern', 'pumpkin_seeds', 'berries', 'melon_slice', 'pumpkin_pie', 'berry_bush'].forEach((id, i) => g.inventory.set(i, { id, count: 1 })); g.inventory.changed(); }); await wait(1500); await page.screenshot({ path: '/tmp/shots/garden.png' });
// wild patches in new worlds only
r = await ev(async () => { const { TerrainGenerator } = await import('/src/world/TerrainGenerator.ts'); const B = window.__bf.B; const count = (v) => { const g = new TerrainGenerator(4242, { structures: true, version: v }); const n = { p: 0, m: 0, b: 0 }; for (let x = -14; x < 14; x++) for (let z = -14; z < 14; z++) for (const id of g.generateChunk(x, z).blocks) { if (id === B.PUMPKIN) n.p++; else if (id === B.MELON) n.m++; else if (id === B.BERRY_BUSH[3]) n.b++; } return n; }; return { now: count(18), old: count(17) }; }); check('wild patches grow in new worlds and never in older ones', r.now.p + r.now.b + r.now.m > 20 && r.old.p + r.old.m + r.old.b === 0, r); console.log(r);
const ok = await T.end(); process.exit(ok ? 0 : 1);
