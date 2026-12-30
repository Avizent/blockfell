// 2.36 stage 2: the Dragon Trader (visitor and keeper) and the Dragon Roost.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, waitFor, rclick, page } = T;
// ---- the visitor
let r = await ev(() => { const g = window.__bf.game; window.clearMobs(); g.teleport(window.X + 0.5, window.Y, window.Z + 0.5); g.dragonTraderWait = 1; g.weather.rain = 0; g.tickDragonTrader(); const t = g.entities.list.find((e) => e.mobType === 'dragontrader' && !e.removed); return t && { n: t.name, post: t.post, tr: t.trades.map((x) => x.result[0]), wait: g.dragonTraderWait }; });
check('a visitor arrives with two different eggs, treats and a saddle', r && !r.post && r.wait > 20000 && new Set(r.tr.filter((i) => i.startsWith('dragon_egg_'))).size === 2 && ['dragon_treat', 'training_treat', 'dragon_saddle'].every((i) => r.tr.includes(i)), r);
r = await ev(() => { const g = window.__bf.game; g.traderWait = 1; g.tickTrader(); return g.entities.list.filter((e) => e.mobType === 'trader' && !e.removed).length; });
check('the Wandering Trader still comes while he is about', r === 1, r);
await ev(() => { const g = window.__bf.game; window.clearMobs(); const t = g.entities.spawnMob('dragontrader', window.X + 0.5, window.Y, window.Z - 2, g); window.tr = t; t.speed = 0; window.hold('amber', 64); g.inventory.set(1, { id: 'gold_ingot', count: 8 }); });
await ev(() => window.__bf.aimAt(window.tr.x, window.tr.y + 1.4, window.tr.z)); await wait(150); await ev(() => { window.__bf.aimAt(window.tr.x, window.tr.y + 1.4, window.tr.z); }); await wait(200); await rclick();
check('right-click opens his stall', await ev(() => window.__bf.ui.get().overlay === 'trade'), await ev(() => { const g = window.__bf.game; return [window.__bf.ui.get().overlay, g.targetMob?.mobType, g.useDelay, g.dayNight.time, window.tr.x - g.player.x, window.tr.z - g.player.z, window.__bf.ui.get().chat?.slice(-2)]; }));
await page.screenshot({ path: '/tmp/shots/stall.png' });
r = await ev(() => { const g = window.__bf.game; const id = window.tr.trades[0].result[0]; const c = g.trade(window.tr, 0, false); const again = g.trade(window.tr, 0, false); return { c, again, egg: g.inventory.slots.some((s) => s?.id === id), amber: g.inventory.get(g.inventory.selected)?.count, gold: g.inventory.get(1)?.count }; });
check('an egg costs 20 amber and 4 gold, one of each only', r.c === 1 && r.again === 0 && r.egg && r.amber === 44 && r.gold === 4, r);
await page.keyboard.press('Escape'); await wait(200); await ev(() => window.__bf.engine.closeOverlay());
r = await ev(async () => {
  const { dragonTrades } = await import('/src/entities/Trades.ts'), { ITEMS } = await import('/src/inventory/ItemRegistry.ts'), { mulberry32 } = await import('/src/core/rng.ts');
  const bad = new Set(); let cheap = 0; for (let s = 0; s < 300; s++) for (const t of dragonTrades(mulberry32(s), 3)) for (const o of [t.cost, t.cost2, t.result]) if (o && !ITEMS.some((i) => i.id === o[0])) bad.add(o[0]);
  return [...bad];
});
check('everything he deals in exists', r.length === 0, r);
r = await ev(() => { const g = window.__bf.game; window.tr.stay = 1; for (let i = 0; i < 3; i++) g.tick(); return window.tr.removed; });
check('a visitor leaves in the end', r);

// ---- a real Roost
const spot = await ev(async () => {
  const { roostCandidate } = await import('/src/world/Roost.ts'); const { TerrainGenerator } = await import('/src/world/TerrainGenerator.ts');
  const g = window.__bf.game, gen = g.world.generator, seed = g.world.seed, px = g.player.x >> 4, pz = g.player.z >> 4;
  let best = null, checks = 0, same = true;
  for (let rad = 0; rad < 140 && !best; rad++) for (let dx = -rad; dx <= rad && !best; dx++) for (const dz of Math.abs(dx) === rad ? Array.from({ length: 2 * rad + 1 }, (_, i) => i - rad) : [-rad, rad]) {
    const cx = px + dx, cz = pz + dz; if (!roostCandidate(seed, cx, cz) || gen.column(cx * 16 + 8, cz * 16 + 8).biome !== 5) continue;
    const c = gen.generateChunk(cx, cz), k = c.containers.find((q) => q.loot === 'roost'); if (!k) continue;
    best = { cx, cz, chest: k };
    const again = gen.generateChunk(cx, cz); same = again.blocks.every((b, i) => b === c.blocks[i]);
    const old = new TerrainGenerator(seed, { structures: true, version: 16 }).generateChunk(cx, cz); checks = old.containers.filter((q) => q.loot === 'roost').length;
    break;
  }
  return { ...best, same, oldHas: checks };
});
check('a Roost can be found, always builds the same, and older worlds do not get one', spot.chest && spot.same && spot.oldHas === 0, spot);
await ev((s) => { const g = window.__bf.game; window.clearMobs(); g.rules.doMobSpawning = true; g.player.gameMode = 'creative'; g.player.flying = true; g.teleport(s.chest.x - 2.5, s.chest.y + 6, s.chest.z + 14); window.__bf.look(0, -0.35); }, spot);
await waitFor(() => window.__bf.game.entities.list.some((e) => e.mobType === 'dragontrader' && e.post), 60000); await wait(3500);
r = await ev((s) => { const g = window.__bf.game; const k = g.entities.list.filter((e) => e.mobType === 'dragontrader' && !e.removed), d = g.entities.list.filter((e) => e.mobType === 'dragon' && !e.removed && !e.tamed); return { keepers: k.length, eggs: k[0]?.trades.filter((t) => t.result[0].startsWith('dragon_egg')).length, y: k[0] && k[0].y - s.chest.y, wild: d.length, title: k[0]?.title }; }, spot);
check('its keeper is there with three eggs, and a wild dragon', r.keepers === 1 && r.eggs === 3 && Math.abs(r.y) < 1 && r.wild === 1 && r.title === 'keeper of the Roost', r);
await page.screenshot({ path: '/tmp/shots/roost.png' });
await ev((s) => { const g = window.__bf.game; g.teleport(s.chest.x - 2.5, s.chest.y + 1.5, s.chest.z + 5.5); window.__bf.look(0.2, -0.3); }, spot); await wait(1500); await page.screenshot({ path: '/tmp/shots/roost2.png' });
r = await ev((s) => {
  const g = window.__bf.game; g.rules.doMobSpawning = false; const t = g.entities.list.find((e) => e.mobType === 'dragontrader'); const first = JSON.stringify(t.trades);
  t.setPos(t.x + 30, t.y, t.z); g.tick(); const back = Math.hypot(t.x - t.post.x, t.z - t.post.z) < 7;
  t.restockIn = 1; t.trades[0].uses = 1; g.tick(); const fresh = t.trades.every((x) => x.uses === 0) && JSON.stringify(t.trades) !== first;
  for (let i = 0; i < 12000; i += 1) t.tick(g); const stays = !t.removed;
  const d = JSON.parse(JSON.stringify(g.entities.serialize().filter((e) => e.m === 'dragontrader'))); t.removed = true; g.tick(); g.entities.load(d, g); const n = g.entities.list.find((e) => e.mobType === 'dragontrader' && !e.removed);
  return { back, fresh, stays, post: JSON.stringify(n.post) === JSON.stringify(t.post), same: JSON.stringify(n.trades) === JSON.stringify(t.trades), dy: n.y - s.chest.y };
}, spot);
check('he keeps to the terrace, restocks daily, never leaves, and is saved', r.back && r.fresh && r.stays && r.post && r.same, r);
r = await ev((s) => { const g = window.__bf.game; for (let i = 0; i < 5; i++) { g.tickCount = Math.ceil(g.tickCount / 100) * 100 + 50; g.tickRoost(); } return g.entities.list.filter((e) => e.mobType === 'dragontrader' && !e.removed).length; });
check('there is only ever one keeper', r === 1, r);
r = await ev((s) => { const g = window.__bf.game; const be = g.world.blockEntities.get(`${s.chest.x},${s.chest.y},${s.chest.z}`); if (be.loot) g.fillLoot(be, s.chest.x, s.chest.y, s.chest.z); return be.items.filter(Boolean).map((i) => i.id); }, spot);
check('the chest has amber and dragon treats', r.includes('amber') && r.includes('dragon_treat'), r);
const ok = await T.end(); process.exit(ok ? 0 : 1);
