// 2.35: dragons, driven with real clicks and keys where a player would use them.
// node tests/t_dragon.mjs   (dev server running on :5173). Screenshots go to /tmp/shots.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
fs.mkdirSync('/tmp/shots', { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push(!!ok); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info)?.slice(0, 400)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ev = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => page.waitForTimeout(ms);
const waitFor = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(fn)) return true; await wait(100); } return false; };
const ticks = (n) => ev((k) => { const g = window.__bf.game; for (let i = 0; i < k; i++) g.tick(); }, n);
await page.goto(process.env.URL || 'http://localhost:5173/');
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await wait(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
// a clear stone platform high up, at midday, nothing else about
await ev(() => {
  window.__bf.allowUnlocked(true);
  const g = window.__bf.game; g.rules.doMobSpawning = false; g.rules.doDaylightCycle = false; g.dayNight.time = 6000;
  g.player.gameMode = 'survival';
  for (const e of g.entities.list) if (e.type === 'mob') e.removed = true;
  const X = Math.floor(g.player.x), Z = Math.floor(g.player.z), Y = 100;
  for (let x = -14; x <= 14; x++) for (let z = -14; z <= 14; z++) window.__bf.setBlock(X + x, Y, Z + z, 'stone');
  window.X = X; window.Y = Y + 1; window.Z = Z;
  g.teleport(X + 0.5, Y + 1, Z + 0.5);
  window.dragons = () => g.entities.list.filter((e) => e.mobType === 'dragon' && !e.removed && e.alive);
  window.hold = (id, n = 1) => { g.inventory.set(g.inventory.selected, id ? { id, count: n } : null); g.inventory.changed(); };
  window.clear = () => { for (const e of g.entities.list) if (e.type === 'mob') e.removed = true; };
});
await wait(1500);
const rclick = async () => { await page.mouse.click(500, 350, { button: 'right' }); await wait(350); };
const aimDragon = () => ev(() => { const d = window.dragons()[0]; window.__bf.aimAt(d.x, d.y + 0.9, d.z); });

// ---- eggs
for (const el of ['fire', 'water', 'grass', 'electric', 'ice', 'stone']) {
  await ev((e) => { window.clear(); window.hold('dragon_egg_' + e); window.__bf.aimAt(window.X + 0.5, window.Y, window.Z - 2.5); }, el);
  await wait(300); await rclick();
  const r = await ev(() => { const d = window.dragons(); return { n: d.length, el: d[0]?.element, tamed: d[0]?.tamed, left: window.__bf.game.inventory.selectedStack?.count ?? 0 }; });
  check(`a ${el} egg hatches a tamed ${el} dragon and is used up`, r.n === 1 && r.el === el && r.tamed && r.left === 0, r);
}
// ---- sit, saddle, ride
await aimDragon(); await wait(250); await ev(() => window.hold(null)); await rclick();
check('right-click makes it sit', await ev(() => window.dragons()[0].sitting));
await wait(400); await page.screenshot({ path: '/tmp/shots/dragon_sit.png' });
await rclick();
check('and again makes it follow', await ev(() => !window.dragons()[0].sitting));
await ev(() => window.hold('saddle')); await aimDragon(); await wait(200); await rclick();
check('a horse Saddle does not fit', await ev(() => !window.dragons()[0].saddled && window.__bf.game.inventory.selectedStack?.id === 'saddle'));
await ev(() => { window.hold('dragon_saddle'); window.dragons()[0].sitting = true; }); await aimDragon(); await wait(250); await rclick();
check('a Dragon Saddle goes on', await ev(() => window.dragons()[0].saddled && !window.__bf.game.inventory.selectedStack));
await aimDragon(); await wait(200); await rclick();
check('right-click climbs on', await ev(() => window.__bf.game.riding === window.dragons()[0]));
await page.keyboard.down('Space'); await wait(1500); await page.keyboard.up('Space');
const up = await ev(() => window.dragons()[0].y - window.Y);
check('Space climbs', up > 3, up);
await ev(() => window.__bf.look(0, 0));
await wait(700);
const a = await ev(() => { const d = window.dragons()[0]; return { x: d.x, y: d.y, z: d.z }; });
await wait(1000);
const h = await ev(() => { const d = window.dragons()[0]; return { y: d.y, z: d.z }; });
check('it hovers when you let go', Math.abs(h.y - a.y) < 0.6, [a, h]);
await page.keyboard.down('KeyW'); await wait(1500);
const f = await ev(() => { const d = window.dragons()[0], p = window.__bf.game.player; return { z: d.z, onIt: Math.hypot(p.x - d.x, p.z - d.z) < 0.01, hp: p.health }; });
await page.keyboard.up('KeyW');
check('W flies forward with the rider', a.z - f.z > 6 && f.onIt, [a, f]);
await ev(() => window.__bf.look(Math.PI, 0)); await page.keyboard.down('KeyW');
await waitFor(() => window.dragons()[0].z > window.Z - 3, 15000); await page.keyboard.up('KeyW'); await wait(600);
await page.keyboard.press('ShiftLeft'); await wait(250);
check('Sneak in the air does not drop you off', await ev(() => !!window.__bf.game.riding));
await waitFor(() => !window.__bf.game.riding, 15000); await wait(400);
const l = await ev(() => { const g = window.__bf.game, d = window.dragons()[0]; return { riding: !!g.riding, hp: g.player.health, dy: d.y - window.Y, py: g.player.y - window.Y }; });
check('it lands, you get off unhurt', !l.riding && l.hp === 20 && Math.abs(l.dy) < 0.1 && Math.abs(l.py) < 0.1, l);

// ---- follows
await ev(() => { const g = window.__bf.game; g.teleport(window.X + 11.5, window.Y, window.Z + 11.5); const d = window.dragons()[0]; d.setPos(window.X - 10.5, window.Y, window.Z - 10.5); });
await waitFor(() => { const d = window.dragons()[0], p = window.__bf.game.player; return d.onGround && Math.hypot(d.x - p.x, d.z - p.z) < 8.5; }, 15000);
const fo = await ev(() => { const d = window.dragons()[0], p = window.__bf.game.player; return { d: Math.hypot(d.x - p.x, d.z - p.z), g: d.onGround }; });
check('it flies after you and lands beside you', fo.d < 8.5 && fo.g, fo);

// ---- fights for you, x2 with the right element
const fight = async (el, mob) => ev(([e, m]) => {
  const g = window.__bf.game; window.clear(); g.tick();
  const d = g.entities.spawnMob('dragon', window.X + 8.5, window.Y, window.Z + 8.5, g); d.setElement(e); d.tame();
  const t = g.entities.spawnMob(m, window.X + 3.5, window.Y, window.Z + 8.5, g); const h0 = t.health;
  g.lastAttacked = { mob: t, tick: g.tickCount };
  let first = 0;
  for (let i = 0; i < 200 && !first; i++) { t.vx = t.vz = 0; g.tick(); if (t.health < h0) first = h0 - t.health; }
  return first;
}, [el, mob]);
const n = await fight('ice', 'cow'), s = await fight('water', 'dustwalker');
check('its breath hits what you fight (6)', n === 6, n);
check('water beats stone (12)', s >= 12, s);

// ---- wild
const w = await ev(() => {
  const g = window.__bf.game; window.clear(); g.tick();
  const d = g.entities.spawnMob('dragon', window.X + 0.5, window.Y, window.Z + 0.5, g); d.phaseTicks = 0;
  g.teleport(window.X + 5.5, window.Y, window.Z + 0.5);
  let top = 0, away = 0; const hp = g.player.health;
  for (let i = 0; i < 1400; i++) { g.tick(); top = Math.max(top, d.y - window.Y); away = Math.max(away, Math.hypot(d.x - window.X, d.z - window.Z)); }
  return { tamed: d.tamed, pet: d.petOfPlayer, top, away, ground: d.onGround, y: d.y - window.Y, hurt: hp - g.player.health };
});
check('a wild dragon circles, comes back to rest and leaves you alone', !w.tamed && !w.pet && w.top > 6 && w.away < 20 && w.ground && Math.abs(w.y) < 0.1 && w.hurt === 0, w);
const an = await ev(() => {
  const g = window.__bf.game, d = window.dragons()[0]; g.player.health = 20;
  d.hurt(1, g, 1, 0, true); let low = 20;
  for (let i = 0; i < 160; i++) { g.tick(); low = Math.min(low, g.player.health); }
  const out = { low, anger: d.anger, feed: d.feed(g, 'dragon_treat') }; d.anger = 0; g.player.health = 20; return out;
});
check('hit one and it breathes at you, and will not be fed', an.low < 20 && an.feed === 'angry', an);
await ev(() => { const g = window.__bf.game; window.clear(); g.tick(); const d = g.entities.spawnMob('dragon', window.X + 0.5, window.Y, window.Z + 0.5, g); d.phaseTicks = 0; g.teleport(window.X + 0.5, window.Y, window.Z + 3.5); window.hold('dragon_treat', 16); });
let used = 0;
for (let i = 0; i < 40 && !(await ev(() => window.dragons()[0].tamed)); i++) { await ev(() => { const c = window.__bf.game.inventory.selectedStack; if (!c || c.count < 3) window.hold('dragon_treat', 16); }); await aimDragon(); await wait(80); await rclick(); used++; }
check('Dragon Treats tame a wild one', await ev(() => window.dragons()[0].tamed), used);

// ---- save and load, and death
const sv = await ev(() => {
  const g = window.__bf.game, d = window.dragons()[0];
  d.setElement('electric'); d.saddled = true; d.sitting = true; d.trainLevel = 2; d.health = 31; d.nameTag = 'Zap';
  const data = JSON.parse(JSON.stringify(g.entities.serialize().filter((e) => e.m === 'dragon')));
  window.clear(); g.tick(); g.entities.load(data, g);
  const e = window.dragons()[0]; return { n: window.dragons().length, el: e.element, t: e.tamed, sd: e.saddled, s: e.sitting, l: e.trainLevel, h: e.health, nm: e.nameTag };
});
check('saved and loaded whole', sv.n === 1 && sv.el === 'electric' && sv.t && sv.sd && sv.s && sv.l === 2 && sv.h === 31 && sv.nm === 'Zap', sv);
check('a dead dragon goes away', await ev(() => { const g = window.__bf.game, d = window.dragons()[0]; d.hurt(999, g, 1, 0, false); for (let i = 0; i < 25; i++) g.tick(); return d.removed && !g.entities.list.includes(d); }));
// ---- recipes and icons
const rc = await ev(() => { const L = 'leather', S = 'saddle'; return [window.__bf.craft(['apple', 'gold_ingot', 'raw_beef', 'amber']), window.__bf.craft([L, L, L, L, S, L, L, null, L])]; });
check('both recipes work, from items that exist', await ev(() => ['apple', 'gold_ingot', 'raw_beef', 'amber', 'leather', 'saddle'].every((i) => window.__bf.items().some((d) => d.id === i))) && rc[0]?.id === 'dragon_treat' && rc[0].count === 2 && rc[1]?.id === 'dragon_saddle', rc);
const ic = await page.evaluate(async () => {
  const m = await import('/src/render/itemSprites.ts'), { ITEMS } = await import('/src/inventory/ItemRegistry.ts'), { DRAGON_FOOD } = await import('/src/entities/Dragon.ts');
  const none = m.spritePixels('no such picture').join();   // the checkerboard
  return { pink: ITEMS.filter((i) => i.icon.kind === 'sprite' && m.spritePixels(i.icon.name).join() === none).map((i) => i.id), food: Object.keys(DRAGON_FOOD).filter((f) => !ITEMS.some((i) => i.id === f)) };
});
check('every item in the game has a picture', ic.pink.length === 0, ic.pink);
check('all dragon food exists', ic.food.length === 0, ic.food);

// ---- pictures: all six, on the ground and in the air
await ev(() => {
  const g = window.__bf.game; window.clear(); g.tick(); window.hold(null);
  ['fire', 'water', 'grass', 'electric', 'ice', 'stone'].forEach((e, i) => {
    const d = g.entities.spawnMob('dragon', window.X - 6 + (i % 3) * 6, window.Y, window.Z - 9 + Math.floor(i / 3) * 6, g); d.setElement(e); d.tame(); d.saddled = i % 2 === 0; d.sitting = i > 0; d.yaw = d.prevYaw = Math.PI + 0.7;
  });
  g.player.gameMode = 'creative'; g.player.flying = true; g.teleport(window.X + 0.5, window.Y + 4, window.Z + 5.5); window.__bf.look(0, -0.4);
});
await wait(1200); await page.screenshot({ path: '/tmp/shots/dragons.png' });
await ev(() => { const g = window.__bf.game; window.clear(); g.tick(); const d = g.entities.spawnMob('dragon', window.X + 0.5, window.Y + 3, window.Z - 5, g); d.setElement('fire'); d.phase = 'circle'; d.yaw = Math.PI + 0.6; g.teleport(window.X + 0.5, window.Y + 3, window.Z + 1.5); window.__bf.look(0, 0.1); });
await wait(900); await aimDragon(); await wait(60); await page.screenshot({ path: '/tmp/shots/dragon_air.png' });
check('no page errors', errors.length === 0, errors.slice(0, 3));
await b.close();
console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
