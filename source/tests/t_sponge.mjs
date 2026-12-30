// 2.36 stage 3: Sponges, placed by hand, reached by flowing water, and dried in a furnace.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, waitFor, rclick, page } = T;
await ev(() => {
  const X = window.X, Y = window.Y, Z = window.Z;
  // a walled pool 5 x 5, 2 deep, on the platform: 50 water blocks
  window.pool = (w = 5, h = 2) => { for (let x = 0; x < w + 2; x++) for (let z = 0; z < w + 2; z++) for (let y = 0; y < h; y++) window.__bf.setBlock(X - 4 + x, Y + y, Z - 10 + z, x === 0 || z === 0 || x === w + 1 || z === w + 1 ? 'glass' : 'water'); };
  window.count = () => { const g = window.__bf.game, B = window.__bf.B; let n = 0; for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) for (let y = 0; y < 6; y++) if (B.IS_WATER[g.world.getBlock(X + x, Y + y, Z + z)]) n++; return n; };
  window.at = (key) => { const g = window.__bf.game, id = window.__bf.B.blockByKey(key).id, out = []; for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) for (let y = 0; y < 6; y++) if (g.world.getBlock(X + x, Y + y, Z + z) === id) out.push([x, y, z]); return out; };
  window.pool();
});
await wait(500);
check('the pool holds 50', await ev(() => window.count()) === 50, await ev(() => window.count()));
// standing on the pool's wall, a real click on its floor puts the Sponge under the water
await ev(() => { const g = window.__bf.game; g.teleport(window.X - 0.5, window.Y + 2, window.Z - 3.5); window.hold('sponge', 2); window.__bf.aimAt(window.X - 0.5, window.Y, window.Z - 5.5); });
await wait(250); await rclick(); await wait(200);
let r = await ev(() => ({ water: window.count(), wet: window.at('wet_sponge').length, dry: window.at('sponge').length, left: window.__bf.game.inventory.selectedStack?.count }));
check('a Sponge put down by hand drinks the whole pool and is wet', r.water === 0 && r.wet === 1 && r.dry === 0 && r.left === 1, r);
await ev(() => { const X = window.X, Y = window.Y, Z = window.Z; window.__bf.setBlock(X + 1, Y + 2, Z - 4, 'sponge'); window.__bf.look(-0.1, -0.6); });
await wait(500); await page.screenshot({ path: '/tmp/shots/sponge.png' }); await ev(() => window.__bf.setBlock(window.X + 1, window.Y + 2, window.Z - 4, 'air'));
// limits: a big pool loses 65 at most
r = await ev(() => { const g = window.__bf.game, X = window.X, Y = window.Y, Z = window.Z; for (const [x, y, z] of window.at('wet_sponge')) window.__bf.setBlock(X + x, Y + y, Z + z, 'glass'); window.pool(9, 3); const a = window.count(); window.__bf.setBlock(X + 1, Y + 1, Z - 5, 'sponge'); return { a, drunk: a - 1 - window.count(), wet: window.at('wet_sponge').length }; });
check('one Sponge holds 65 blocks and no more', r.a === 243 && r.drunk === 65 && r.wet === 1, r);
// a wet one does nothing; a dry one stops flowing water that reaches it
r = await ev(() => { const X = window.X, Y = window.Y, Z = window.Z; for (let x = -13; x <= 13; x++) for (let z = -13; z <= 13; z++) for (let y = 0; y < 6; y++) window.__bf.setBlock(X + x, Y + y, Z + z, 'air'); window.__bf.setBlock(X + 3, Y, Z + 5, 'water'); window.__bf.setBlock(X + 4, Y, Z + 5, 'wet_sponge'); const a = window.count(); window.__bf.setBlock(X + 3, Y, Z + 5, 'air'); window.__bf.setBlock(X + 4, Y, Z + 5, 'air'); window.__bf.setBlock(X, Y, Z + 8, 'sponge'); window.__bf.setBlock(X + 3, Y, Z + 8, 'water'); return a; });
check('a wet Sponge drinks nothing', r === 1, r);
await waitFor(() => window.at('wet_sponge').length === 1, 10000);
r = await ev(() => ({ wet: window.at('wet_sponge'), water: window.count() }));
await wait(1500);
check('water that flows up to a dry Sponge is drunk, source and all, and stays gone', r.wet.length === 1 && await ev(() => window.count()) === 0, r);
r = await ev(async () => { const { ITEMS } = await import('/src/inventory/ItemRegistry.ts'); const { dragonTrades } = await import('/src/entities/Trades.ts'); return [ITEMS.find((i) => i.id === 'wet_sponge').smelt?.result, dragonTrades(() => 0.5, 2).some((t) => t.result[0] === 'sponge')]; });
check('a furnace dries it, and the Dragon Trader sells them', r[0] === 'sponge' && r[1], r);
r = await ev(() => {
  const g = window.__bf.game, X = window.X, Y = window.Y, Z = window.Z; window.__bf.setBlock(X + 5, Y, Z, 'furnace'); g.interactWith(X + 5, Y, Z, 'furnace'); const be = g.world.blockEntities.get(`${X + 5},${Y},${Z}`); if (!be) return 'no furnace';
  be.items[0] = { id: 'wet_sponge', count: 1 }; be.items[1] = { id: 'coal', count: 1 }; g.furnaces.add(`${X + 5},${Y},${Z}`); for (let i = 0; i < 260; i++) g.tick(); window.__bf.engine.closeOverlay(); return be.items.map((s) => s?.id ?? null);
});
check('a real furnace: wet in, dry out', r[2] === 'sponge' && !r[0], r);
r = await ev(() => { const g = window.__bf.game; let n = 0; for (let i = 0; i < 200; i++) { const m = g.entities.spawnMob('guardian', window.X, window.Y, window.Z, g); m.die(g, true); m.removed = true; } n = g.entities.list.filter((e) => e.type === 'item' && e.stack.id === 'wet_sponge').length; window.clearMobs(); return n; });
check('about one Guardian in three drops a wet one', r > 40 && r < 105, r);
const ok = await T.end(); process.exit(ok ? 0 : 1);
