// 2.37: rocket tiers, trails and twinkle, and rockets from a crossbow - driven with real clicks.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, rclick, page, waitFor } = T;
const rc = await ev(() => { const c = window.__bf.craft, ids = window.__bf.items().map((i) => i.id), out = []; const P = 'blast_powder';
  out.push(c([P, 'stick', 'string', 'feather'])?.id, c([P, P, 'stick', 'string', 'feather', null, null, null, null])?.id, c([P, P, P, 'stick', 'string', 'feather', null, null, null])?.id);
  for (const k of ['ball', 'star', 'burst', 'ring', 'willow']) out.push(c([`charge_${k}`, 'coal'])?.id === `charge_${k}_trail`, c([`charge_${k}`, 'amber'])?.id === `charge_${k}_twinkle`, c([`charge_${k}_trail`, 'amber'])?.id === `charge_${k}_trail_twinkle`, c([`charge_${k}_twinkle`, 'coal'])?.id === `charge_${k}_trail_twinkle`, c([`charge_${k}`, 'coal', 'amber'])?.id === `charge_${k}_trail_twinkle`);
  return { r: out.slice(0, 3).join(), ok: out.slice(3).every(Boolean), exist: ['blast_powder', 'stick', 'string', 'coal', 'amber', 'feather'].every((i) => ids.includes(i)) }; });
check('three rockets and fifteen new charge recipes, from real items', rc.r === 'sky_rocket,sky_rocket_2,sky_rocket_3' && rc.ok && rc.exist, rc);
// every recipe in the game: made of real items, and gives what it says (not some other recipe with the same things)
const bad = await ev(async () => {
  const { recipes } = await import('/src/crafting/recipes.ts'), ids = new Set(window.__bf.items().map((i) => i.id)), list = Object.values(recipes).find(Array.isArray), out = [];
  if (!(list?.length > 100)) return ['no recipes found'];
  for (const r of list) {
    let grid = new Array(9).fill(null);
    if (r.type === 'shaped') r.pattern.forEach((row, y) => [...row].forEach((c, x) => { if (c !== ' ') grid[y * 3 + x] = r.key[c]; })); else r.ingredients.forEach((g, i) => { grid[i] = g; });
    for (const g of [...grid, r.result.id]) if (g && !ids.has(g)) out.push(`${r.result.id}: no such item ${g}`);
    const got = window.__bf.craft(grid)?.id; if (got !== r.result.id) out.push(`${r.result.id}: gives ${got}`);
  }
  return out;
});
check('every recipe in the game works', bad.length === 0, bad);
// heights
await ev(() => { window.off = (id, n = 1) => { const g = window.__bf.game; g.inventory.set(40, id ? { id, count: n } : null); g.inventory.changed(); }; const f = window.__bf.game.fireworks; window.bursts = []; const real = f.burst.bind(f); f.burst = (x, y, z, s, c) => { window.bursts.push({ x, y, z, s, c }); real(x, y, z, s, c); }; window.__bf.look(0, 0); });
const h = [];
for (const id of ['sky_rocket', 'sky_rocket_2', 'sky_rocket_3']) { await ev((i) => { window.bursts.length = 0; window.off('charge_star_trail_twinkle', 2); window.hold(i, 5); }, id); await wait(150); await rclick(); await waitFor(() => window.bursts.length > 0, 8000); h.push(await ev(() => ({ y: window.bursts[0].y - window.Y, s: window.bursts[0].s, c: window.bursts[0].c, left: window.__bf.game.inventory.selectedStack.count, off: window.__bf.game.inventory.get(40)?.count }))); if (id === 'sky_rocket_3') { await ev(() => window.__bf.look(0, 1.05)); await wait(250); await page.screenshot({ path: '/tmp/shots/trail.png' }); } }
check('each tier bursts higher', h[1].y > h[0].y + 4 && h[2].y > h[1].y + 4, h);
check('the charge sets star, trails and twinkle, and both are used up', h.every((x) => x.s === 'star' && x.c.trail && x.c.twinkle && x.left === 4 && x.off === 1), h);
check('twinkling goes on after the burst', await waitFor(() => window.__bf.game.fireworks.twinkles.some((t) => t.wait === 0), 3000));
// crossbow
await ev(() => { window.clearMobs(); window.bursts.length = 0; const g = window.__bf.game; g.inventory.set(2, { id: 'charge_ring', count: 3 }); g.inventory.set(3, { id: 'arrow', count: 5 }); window.off('sky_rocket_2', 3); window.hold('crossbow'); window.__bf.look(0, 0.1); });
await page.mouse.move(500, 350); await page.mouse.down({ button: 'right' }); await waitFor(() => window.__bf.game.inventory.selectedStack.id !== 'crossbow', 6000); await page.mouse.up({ button: 'right' });
let s = await ev(() => { const i = window.__bf.game.inventory; return { st: i.selectedStack, off: i.get(40)?.count, ch: i.get(2)?.count, ar: i.get(3)?.count }; });
check('a rocket in the off hand is wound in first, with a charge from the hotbar', s.st.id === 'crossbow_loaded_rocket' && s.st.rocket.tier === 2 && s.st.rocket.charge === 'charge_ring' && s.off === 2 && s.ch === 2 && s.ar === 5, s);
check('a loaded crossbow is saved with its rocket', await ev(() => JSON.stringify(JSON.parse(JSON.stringify(window.__bf.game.inventory.selectedStack)).rocket) === '{"tier":2,"charge":"charge_ring"}'));
await ev(() => { const g = window.__bf.game; window.foe = g.entities.spawnMob('cow', window.X + 0.5, window.Y, window.Z - 9.5, g); window.pet = g.entities.spawnMob('dragon', window.X + 3, window.Y, window.Z - 9.5, g); window.pet.tame(); window.pet.sitting = true; window.pet.health = 40; window.foe.speed = 0; }); await wait(300);
await ev(() => { window.__bf.aimAt(window.foe.x, window.foe.y + 0.8, window.foe.z); }); await wait(100); await rclick(); await waitFor(() => window.bursts.length > 0, 5000); await wait(100);
s = await ev(() => { const b = window.bursts[0]; return { b, foe: window.foe.health, pet: window.pet.health, me: window.__bf.game.player.health, st: window.__bf.game.inventory.selectedStack }; });
check('it flies where you aim, bursts on the target and hurts it, not your pet or you', s.b?.s === 'ring' && s.foe < 5 && s.pet === 40 && s.me === 20, s);
check('the crossbow is empty again and a little worn', s.st.id === 'crossbow' && !s.st.rocket && s.st.damage === 1, s.st);
await ev(() => { window.clearMobs(); window.bursts.length = 0; const g = window.__bf.game; for (let y = 0; y < 5; y++) for (let x = -4; x <= 4; x++) window.__bf.setBlock(window.X + x, window.Y + y, window.Z - 6, 'stone'); g.fireworks.shoot(window.X + 0.5, window.Y + 1.6, window.Z, 0, 0, -1, null, 3); }); await waitFor(() => window.bursts.length > 0, 5000);
check('it stops at a wall', await ev(() => window.bursts[0].z > window.Z - 5.1 && window.bursts[0].z < window.Z - 4));
await ev(() => { window.off(null); window.hold('crossbow'); }); await page.mouse.down({ button: 'right' }); await waitFor(() => window.__bf.game.inventory.selectedStack.id !== 'crossbow', 6000); await page.mouse.up({ button: 'right' });
check('without a rocket it still takes arrows', await ev(() => window.__bf.game.inventory.selectedStack.id === 'crossbow_loaded' && window.__bf.game.inventory.get(3).count === 4));
const ok = await T.end(); process.exit(ok ? 0 : 1);
