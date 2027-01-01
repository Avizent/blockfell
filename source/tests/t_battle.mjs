// 2.40: Wildling battles: the rules by themselves, then a wild one and a villager fought through the real screen.
import { start } from './dragonkit.mjs';
const touch = process.env.TOUCH === '1';
const T = await start({ touch }); const { ev, check, wait, page, waitFor } = T;
let r = await ev(async () => {
  const B = await import('/src/game/Battle.ts'); const { mulberry32 } = await import('/src/core/rng.ts'); const rnd = mulberry32(7);
  const fight = (ka, la, kb, lb, smart = true) => { const a = B.fighter(ka, 'a', la), b = B.fighter(kb, 'b', lb); let n = 0; while (a.hp > 0 && b.hp > 0 && n++ < 200) { B.act(a, b, smart ? B.choose(a, b, rnd) : 'knock', rnd); if (b.hp > 0) B.act(b, a, B.choose(b, a, rnd), rnd); } return { w: a.hp > 0, n }; };
  const rate = (...q) => { let w = 0, n = 0; for (let i = 0; i < 1500; i++) { const f = fight(...q); w += f.w; n += f.n; } return [w / 1500, n / 1500]; };
  const w = { level: 1, xp: 0 }; let wins = 0; while (w.level < 10 && wins < 200) { B.gain(w, B.xpWon(w.level)); wins++; }
  const x = B.fighter('emberling', 'x', 3), y = B.fighter('mossback', 'y', 3), z = B.fighter('shellsnap', 'z', 3);
  return { even: rate('bogfrog', 3, 'shellsnap', 3), strong: rate('emberling', 3, 'mossback', 3), weak: rate('mossback', 3, 'emberling', 3), up2: rate('bogfrog', 5, 'shellsnap', 3), ten: rate('bogfrog', 10, 'shellsnap', 10), wins, xy: B.act(x, y, 'element', () => 0.5), xz: B.act(x, z, 'element', () => 0.5), miss: B.act(x, y, 'element', () => 0.95).hit, knock: B.act(x, y, 'knock', () => 0.99).hit };
});
console.log(r);
check('an even match is close to even, and lasts a sensible time', r.even[0] > 0.45 && r.even[0] < 0.7 && r.even[1] > 3 && r.even[1] < 12 && r.ten[1] < 14, r);
check('the right element usually wins, the wrong one usually loses, two levels help', r.strong[0] > 0.8 && r.strong[0] < 0.99 && r.weak[0] < 0.25 && r.up2[0] > 0.75 && r.up2[0] < 0.98, r);
check('strong, weak, miss and sure hits follow the chart', r.xy.strength === 2 && r.xz.strength === 0.5 && r.xy.damage > r.xz.damage * 2 && !r.miss && r.knock, r);
check('level 10 takes a good while, not for ever', r.wins > 10 && r.wins < 40, r.wins);
// ---- a wild one
await ev(() => {
  const g = window.__bf.game; window.clearMobs();
  window.wild = (k, x, z, lv) => { const w = g.entities.spawnMob(k, window.X + 0.5 + x, window.Y, window.Z + 0.5 + z, g); w.level = lv; return w; };
  window.pet = (k, x, z, lv) => { const w = window.wild(k, x, z, lv); w.catchNow(g); return w; };
  window.S = () => window.__bf.ui.get().battle; window.O = () => window.__bf.ui.get().overlay;
  window.hold('battle_flag'); window.foe = window.wild('mossback', 0, -3, 2);
});
await wait(900); r = await ev(() => ({ d: window.foe.distanceTo(window.X + 0.5, window.Y, window.Z + 0.5) })); check('a wild Wildling stands its ground when you hold the flag', r.d < 5, r);
const use = async () => { if (!touch) { await page.mouse.move(500, 350); await wait(100); } /* (a captured mouse turns the view) */ await ev(() => { const f = window.foe; const at = [f.x, f.y, f.z], t0 = performance.now(); const pin = () => { if (window.O()) return; f.setPos(...at); window.__bf.aimAt(at[0], at[1] + f.height / 2, at[2]); if (performance.now() - t0 < 420 && !window.O()) requestAnimationFrame(pin); }; pin(); /* (frogs hop) */ }); await wait(250); if (touch) await page.touchscreen.tap(540, 405); else await page.mouse.click(500, 350, { button: 'right' }); await wait(500); };
const rclick0 = async () => { await wait(600); if (!touch) { await page.mouse.click(500, 350, { button: 'right' }); await wait(300); } };
const chats = () => ev(() => (window.__bf.ui.get().chat ?? []).map((c) => c.text ?? String(c)).slice(-3).join('|'));
await rclick0(); await use(); check('no battle without a Wildling of your own', await ev(() => window.O()) === null && /of your own/.test(await chats()), await chats());
await ev(() => { window.me = window.pet('emberling', 1, -0.5, 3); window.me2 = window.pet('stormkit', -3, -1, 2); window.me.sitting = window.me2.sitting = true; const z = window.__bf.game.entities.spawnMob('zombie', window.X + 5.5, window.Y, window.Z + 5.5, window.__bf.game); window.z = z; }).catch(() => 0);
await ev(() => { const g = window.__bf.game; if (!window.z?.spec?.hostile) window.z = g.entities.spawnMob('shambler', window.X + 5.5, window.Y, window.Z + 5.5, g); window.z.speed = 0; }).catch(() => 0);
await ev(() => { window.foe.setPos(window.X + 0.5, window.Y, window.Z - 2); }); await use(); check('not with monsters about', await ev(() => window.O()) === null, await chats());
await ev(() => { window.z.removed = true; window.foe.setPos(window.X + 0.5, window.Y, window.Z - 2); }); await wait(200); await use();
r = await ev(() => ({ o: window.O(), s: window.S(), my: window.me.battling, d: window.me.distanceTo(window.foe.x, window.foe.y, window.foe.z) })); check('the flag starts a battle: two creatures face to face, your turn', r.o === 'battle' && r.s?.turn && r.s.foe.level === 2 && r.my && r.d > 1.5 && r.d < 5 && r.s.team.length === 2, r);
await wait(500); await page.screenshot({ path: `/tmp/shots/battle${touch ? '_touch' : ''}.png` });
const press = async (id) => { const q = page.locator(`[data-testid=${id}]`); if (touch) await q.tap(); else await q.click(); };
const turn = () => page.waitForFunction(() => window.S()?.turn || window.S()?.over, null, { timeout: 20000 });
check('the moves say what they are worth', /Cinder Puff: strong/.test(await page.textContent('[data-testid=battle-element]')) && await page.isDisabled('[data-testid=battle-orb]'));
await press('battle-brace'); r = await ev(() => window.S()); check('bracing uses the turn', !r.turn && r.mine.braced, r); await turn();
const swapId = await ev(() => `battle-swap-${window.S().team.find((t) => !t.out).i}`); const was = await ev(() => window.S().mine.kind); await press(swapId); await turn(); r = await ev(() => window.S()); check('swapping brings the other one out', r.mine.kind !== was, r.mine); await press(await ev(() => `battle-swap-${window.S().team.find((t) => !t.out).i}`)); await turn();
if ((await ev(() => window.S().mine.kind)) !== 'emberling') { await press(await ev(() => `battle-swap-${window.S().team.find((t) => t.element === 'fire').i}`)); await turn(); }
for (let i = 0; i < 25 && !(await ev(() => window.S().over)); i++) { await press(await ev(() => window.S().mine.kind === 'emberling') ? 'battle-element' : 'battle-knock'); await turn(); }
r = await ev(() => ({ s: window.S(), me: [window.me.level, window.me.xp], foe: [window.foe.alive, window.foe.health, window.foe.daze], adv: window.__bf.game.progress.done.has('battle_win') }));
check('the better match wins; the other is tired, not hurt for good; both of yours learn', /You win/.test(r.s.over) && r.adv && r.foe[0] && r.foe[2] > 0 && (r.me[0] > 3 || r.me[1] > 0), r); await page.screenshot({ path: `/tmp/shots/battle_won${touch ? '_touch' : ''}.png` });
await press('battle-done'); await wait(1600); r = await ev(() => ({ o: window.O(), b: window.me.battling, h: window.me.health / window.me.maxHealth, c: window.foe.catchChance() })); check('back in the world, with its bruises, and easy to catch now', r.o === null && !r.b && r.h > 0 && r.c > 0.7, r);
// ---- catching in battle
await ev(() => { const g = window.__bf.game; window.foe.removed = true; window.me.health = window.me.maxHealth; window.me2.health = window.me2.maxHealth; window.me.sitting = window.me2.sitting = false; g.inventory.set(4, { id: 'capture_orb', count: 30 }); g.inventory.set(5, { id: 'fire_orb', count: 30 }); g.inventory.changed(); window.foe = window.wild('pinecub', 0, -2.5, 4); window.hold('battle_flag'); }); await wait(300); await use();
check('it offers the best orb you carry', /Fire Orb/.test(await page.textContent('[data-testid=battle-orb]')));
for (let i = 0; i < 20 && !(await ev(() => window.S()?.over)); i++) { await press(await page.isEnabled('[data-testid=battle-orb]') ? 'battle-orb' : 'battle-knock'); await turn(); }
r = await ev(() => ({ over: window.S().over, c: window.foe.caught, lv: window.foe.level, left: window.__bf.game.inventory.get(5)?.count })); check('an orb can catch it mid-battle, level and all', (/^Caught!/.test(r.over) && r.c && r.lv === 4 && r.left < 30) || /wins this time/.test(r.over), r); await press('battle-done'); await wait(1600);
// ---- a villager
await ev(() => { const g = window.__bf.game; window.foe.removed = true; for (const m of [window.me, window.me2]) { m.health = m.maxHealth; m.sitting = false; m.level = 9; } window.me.health = window.me.maxHealth; window.foe = g.entities.spawnMob('villager', window.X + 0.5, window.Y, window.Z - 2.2, g); window.foe.speed = 0; window.hold('battle_flag'); window.am = g.inventory.slots.reduce((a, s) => a + (s?.id === 'amber' ? s.count : 0), 0); }); await wait(400); await use();
r = await ev(() => ({ o: window.O(), s: window.S(), n: window.__bf.game.entities.list.filter((e) => e.trainer && !e.removed).length, save: window.__bf.game.entities.list.filter((e) => e.trainer).every((e) => e.serialize() === null) })); check('a villager sends out Wildlings of their own', r.o === 'battle' && !r.s.wild && r.n >= 2 && r.save && r.s.foe.level >= 7, r); await page.screenshot({ path: `/tmp/shots/battle_villager${touch ? '_touch' : ''}.png` });
await ev(() => { const q = window.__bf.game.battles; for (const f of q.foe.team) f.hp = 5; }); let guard = 0; while (!(await ev(() => window.S().over)) && guard++ < 40) { await press('battle-knock'); await turn(); }
r = await ev(() => ({ over: window.S().over, n: window.__bf.game.inventory.slots.reduce((a, s) => a + (s?.id === 'amber' ? s.count : 0), 0) - window.am })); check('beat them all and win amber', /gives you \d+ amber/.test(r.over) && r.n >= 5, r); await press('battle-done'); await wait(1600);
check('their Wildlings go home', await ev(() => window.__bf.game.entities.list.filter((e) => e.trainer && !e.removed).length) === 0); await ev(() => window.foe.setPos(window.X + 0.5, window.Y, window.Z - 1.8)); await use(); check('once a day each', await ev(() => window.O()) === null && /tomorrow/.test(await chats()), await chats());
// ---- broken off, and saved
await ev(() => { window.foe.removed = true; window.foe = window.wild('bogfrog', 0, -2.5, 1); }); await wait(300); await use(); await ev(() => { const g = window.__bf.game; g.player.invulnerable = 0; g.damagePlayer(1, { x: 0, y: 0, z: 0, kind: 'fall' }); }); await wait(1600); r = await ev(() => ({ o: window.O(), b: [window.me.battling, window.foe.battling], a: window.__bf.game.battles.active })); check('being hurt breaks it off cleanly', r.o === null && !r.b[0] && !r.b[1] && !r.a, r);
await ev(() => { for (const m of [window.me, window.me2]) { m.sitting = true; m.setPos(window.X + 0.5, window.Y, window.Z + 4); } for (const e of window.__bf.game.entities.list) if (e.type === 'mob' && ![window.me, window.me2, window.foe].includes(e)) e.removed = true; window.foe.setPos(window.X + 0.5, window.Y, window.Z - 2); }); await use(); check('and it can start again', await ev(() => window.O()) === 'battle'); if (!touch) { await page.keyboard.press('Escape'); await wait(300); check('Esc leaves it cleanly too', await ev(() => window.O() === null && !window.me.battling && !window.__bf.game.battles.active)); } else { await turn(); await press('battle-run'); await wait(300); check('Stop leaves it cleanly too', await ev(() => window.O() === null && !window.me.battling)); }
r = await ev(() => { const s = window.me.serialize(); const g = window.__bf.game, c = g.entities.spawnMob('emberling', window.X, window.Y, window.Z, g); c.restore({ c: 1, s: 0 }); const d = g.entities.spawnMob('emberling', window.X, window.Y, window.Z, g); d.restore(s.d); return [s.d.l, d.level, c.level, c.maxHealth]; }); check('levels are saved; ones caught before 2.40 start at 1 with the health they had', r[0] === r[1] && r[0] >= 9 && r[2] === 1, r);
const ok = await T.end(); process.exit(ok ? 0 : 1);
