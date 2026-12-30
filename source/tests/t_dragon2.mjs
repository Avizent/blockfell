// 2.36 stage 1: Air, training, armour, the whistle, breathing on command, and Sneak on a touch screen.
import { start } from './dragonkit.mjs';
const T = await start(); const { ev, check, wait, use, rclick, aim, page } = T;
const chart = await ev(async () => { const m = await import('/src/entities/Elements.ts'); return [m.effectiveness('air', 'grass'), m.effectiveness('air', 'ice'), m.effectiveness('electric', 'air'), m.effectiveness('air', 'stone'), m.effectiveness('fire', 'grass'), m.ELEMENTS.filter((a) => m.ELEMENTS.some((b) => m.effectiveness(a, b) === 2 && m.effectiveness(b, a) !== 0.5))]; });
check('air beats grass and ice, loses to electric and stone, and the chart is consistent', JSON.stringify(chart) === '[2,2,2,0.5,2,[]]', chart);
await ev(() => { window.clearMobs(); window.hold('dragon_egg_air'); window.__bf.aimAt(window.X + 0.5, window.Y, window.Z - 2.5); }); await wait(250); await rclick();
check('an air egg hatches an air dragon', await ev(() => window.dragons()[0]?.element === 'air' && window.dragons()[0].tamed));

// training by hand
await ev(() => window.mine('air')); await wait(600);
await use('training_treat', 5);
let s = await ev(() => { const d = window.dragons()[0]; return { l: d.trainLevel, x: d.trainXp, h: d.maxHealth, dmg: d.breathDamage, left: window.__bf.game.inventory.selectedStack?.count }; });
check('one Training Treat: level 1, tougher and stronger', s.l === 1 && s.h === 68 && s.dmg === 7 && s.left === 4, s);
await rclick(); await wait(700);
check('the card shows level and progress', (await page.textContent('[data-testid=vc-title]')) === 'Level 1 Air (20/30)', await page.textContent('[data-testid=villager-card]').catch(() => 'no card'));
s = await ev(() => { const d = window.dragons()[0]; d.gainXp(200); return { l: d.trainLevel, h: d.maxHealth }; }); await wait(700);
check('level 5 is the top', s.l === 5 && s.h === 100 && (await ev(() => !window.dragons()[0].gainXp(500) && window.dragons()[0].trainLevel === 5)), s);
await ev(() => window.hold('training_treat', 3)); await rclick();
check('a master is not fed treats for nothing', await ev(() => window.__bf.game.inventory.selectedStack.count === 3));

// armour
await use('dragon_armour_iron'); const hurt = () => ev(() => { const d = window.dragons()[0], g = window.__bf.game; d.health = 80; d.invulnerable = 0; d.hurt(20, g, 1, 0, false); return 80 - d.health; });
check('iron armour goes on: 25% less damage', await ev(() => window.dragons()[0].armour === 'iron' && !window.__bf.game.inventory.selectedStack) && await hurt() === 15);
await ev(() => { window.dragons()[0].sitting = true; }); await wait(300);
await use('dragon_armour_diamond'); await wait(300);
check('diamond swaps with it and the iron comes back', await ev(() => window.dragons()[0].armour === 'diamond' && window.items('dragon_armour_iron') === 1) && await hurt() === 10);
await ev(() => { window.dragons()[0].saddled = true; window.dragons()[0].sitting = true; }); await wait(200);
await page.screenshot({ path: '/tmp/shots/armour.png' });
await use('shears'); await wait(100); const a1 = await ev(() => { const d = window.dragons()[0]; return [d.saddled, d.armour]; });
await aim(); await rclick(); await wait(200); const a2 = await ev(() => { const d = window.dragons()[0]; return [d.saddled, d.armour, window.items('dragon_saddle'), window.items('dragon_armour_diamond')]; });
check('shears: first the saddle, then the armour', JSON.stringify([a1, a2]) === '[[false,"diamond"],[false,null,1,1]]', [a1, a2]);
const sv = await ev(() => { const g = window.__bf.game, d = window.dragons()[0]; d.armour = 'gold'; d.trainXp = 171; const data = JSON.parse(JSON.stringify(g.entities.serialize().filter((e) => e.m === 'dragon'))); window.clearMobs(); g.entities.load(data, g); const e = window.dragons()[0]; return [e.armour, e.trainLevel, e.trainXp, e.element]; });
check('armour and training are saved', JSON.stringify(sv) === '["gold",5,171,"air"]', sv);
const dr = await ev(() => { const g = window.__bf.game, d = window.dragons()[0]; d.saddled = true; for (const id of ['dragon_saddle', 'dragon_armour_gold']) for (let i = 0; i < 40; i++) if (g.inventory.get(i)?.id === id) g.inventory.set(i, null); const b = [window.items('dragon_saddle'), window.items('dragon_armour_gold')]; d.hurt(9999, g, 1, 0, false); return [window.items('dragon_saddle') - b[0], window.items('dragon_armour_gold') - b[1]]; });
check('a lost dragon leaves its saddle and armour', dr[0] === 1 && dr[1] === 1, dr);

// breathing on command, xp for foes, and for the miles
await ev(() => { const d = window.mine('fire', 0, -2); d.saddled = true; window.hold(null); }); await wait(500); await aim(); await wait(150); await rclick();
await ev(() => { const g = window.__bf.game; window.foe = g.entities.spawnMob('cow', window.X + 0.5, window.Y, window.Z - 10, g); });
await ev(() => window.__bf.aimAt(window.foe.x, window.foe.y + 0.8, window.foe.z)); await wait(700); await ev(() => window.__bf.aimAt(window.foe.x, window.foe.y + 0.8, window.foe.z)); await rclick();
check('an untrained dragon does not breathe on command', await ev(() => window.foe.health === 10 && !!window.__bf.game.riding));
await ev(() => { window.dragons()[0].gainXp(30); window.__bf.aimAt(window.foe.x, window.foe.y + 0.8, window.foe.z); }); await wait(200); await rclick();
check('from level 2 it does (fire, 8 damage), and you stay on', await ev(() => window.foe.health <= 2 && !!window.__bf.game.riding), await ev(() => window.foe.health));
const xp = await ev(() => { const g = window.__bf.game, d = window.dragons()[0]; const x0 = d.trainXp; window.foe.removed = true; const m = g.entities.spawnMob('shambler', d.x, d.y, d.z - 6, g); m.health = 1; d.breathCooldown = 0; d.breatheAhead(g, m, 0, 0, 0); const x1 = d.trainXp; d.setPos(d.x, d.y + 5, d.z); d.onGround = false; d.flown = 99.9; d.vy = 0.5; g.tick(); g.tick(); return [x1 - x0, d.trainXp - x1]; });
check('5 for a foe, 1 for every 100 blocks flown', xp[0] === 5 && xp[1] === 1, xp);
await ev(() => window.__bf.game.dismount());

// whistle
await ev(() => { const g = window.__bf.game; const d = window.mine('water'); d.setPos(d.x + 300, 90, d.z); g.teleport(window.X + 0.5, window.Y, window.Z + 0.5); window.hold('dragon_whistle'); window.__bf.look(0, 0.6); }); await wait(300); await rclick(); await wait(300);
const wh = await ev(() => { const d = window.dragons()[0], p = window.__bf.game.player; return [Math.hypot(d.x - p.x, d.z - p.z), d.sitting]; });
check('the whistle brings a dragon from 300 blocks away', wh[0] < 8 && !wh[1], wh);
await page.keyboard.down('ShiftLeft'); await wait(150); await rclick(); await page.keyboard.up('ShiftLeft');
check('sneak and whistle: it sits', await ev(() => window.dragons()[0].sitting));
const rc = await ev(() => { const M = (m) => [m, null, m, m, 'leather', m, m, null, m]; const c = window.__bf.craft; return [c(['capture_orb', 'feather']), c(['dragon_treat', 'rune_shard']), c([null, 'gold_ingot', 'bone', null], 2), c(M('iron_ingot')), c(M('gold_ingot')), c(M('diamond'))].map((r) => r?.id); });
check('recipes', rc.join() === 'air_orb,training_treat,dragon_whistle,dragon_armour_iron,dragon_armour_gold,dragon_armour_diamond', rc);
let ok = await T.end();

// ---- touch: the Sneak button lands before it lets you off
const U = await start({ touch: true });
await U.ev(() => { const d = window.mine('ice', 0, -2); d.saddled = true; d.sitting = false; const g = window.__bf.game; g.mount(d); d.setPos(d.x, window.Y + 9, d.z); });
await U.wait(300); await U.page.dispatchEvent('[data-testid=touch-sneak]', 'pointerdown', { pointerId: 7, pointerType: 'touch', bubbles: true }); await U.page.dispatchEvent('[data-testid=touch-sneak]', 'pointerup', { pointerId: 7, pointerType: 'touch', bubbles: true }); await U.wait(250);
U.check('touch Sneak in the air: still on, coming down', await U.ev(() => !!window.__bf.game.riding && window.dragons()[0].landing));
await U.waitFor(() => !window.__bf.game.riding); await U.wait(300);
U.check('then off on the ground, unhurt', await U.ev(() => !window.__bf.game.riding && window.__bf.game.player.health === 20 && Math.abs(window.__bf.game.player.y - window.Y) < 0.6));
await U.page.screenshot({ path: '/tmp/shots/touch.png' });
ok = await U.end() && ok; process.exit(ok ? 0 : 1);
