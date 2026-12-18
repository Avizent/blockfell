// Tests for 2.31: the Fellhound and the Fox have a thigh and a calf on each back leg, and when they sit
// the calf hangs down to the ground while the thigh runs forward (so both show).
// node tests/t_v2231.mjs   (dev server running on :5173)
import { chromium } from 'playwright-core';
const URL = process.env.URL || 'http://localhost:5173/';
const results = [];
const check = (name, ok, info = '') => { results.push(ok ? 'PASS' : 'FAIL'); console.log(ok ? 'PASS' : 'FAIL', name, ok ? '' : JSON.stringify(info).slice(0, 400)); };
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const ev = (fn, arg) => page.evaluate(fn, arg);

await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await page.waitForTimeout(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
await ev(() => { const g = window.__bf.game; g.rules.doMobSpawning = false; });

// Spawn a hound and a fox on open ground in front of the player, and measure their legs in the world.
const measure = (kind) => ev(async (k) => {
  const g = window.__bf.game;
  const p = g.player;
  const mob = g.entities.spawnMob(k, p.x + 3.5, p.y, p.z, g);
  const out = { hasParts: ['legBL', 'legBR', 'calfBL', 'calfBR'].every((n) => !!mob.parts.get(n)) };
  const V = mob.parts.get('legBL').position.constructor;
  const at = (o) => { const v = new V(); o.getWorldPosition(v); return v; };
  const run = (sit) => {
    mob.sitting = sit;
    mob.render(0, g);
    mob.object.updateMatrixWorld(true);
    const hip = at(mob.parts.get('legBL'));
    const knee = at(mob.parts.get('calfBL'));
    const calfMesh = at(mob.parts.get('calfBL').children[0]);
    const head = at(mob.parts.get('head'));
    // which way is forward for this mob in the world? (its head is forward of its hip)
    const fwd = Math.sign(head.z - hip.z) || 1;
    return {
      thighFwd: (knee.z - hip.z) * fwd, thighDy: knee.y - hip.y,
      calfDy: calfMesh.y - knee.y, calfDz: Math.abs(calfMesh.z - knee.z),
    };
  };
  out.standing = run(false);
  out.sitting = run(true);
  g.entities.list = g.entities.list.filter((e) => e !== mob);
  return out;
}, kind);

const hound = await measure('hound');
const fox = await measure('fox');

check('the hound has a thigh and a calf on each back leg', hound.hasParts, hound);
check('the fox has a thigh and a calf on each back leg', fox.hasParts, fox);

// Standing: the calf sits straight below the thigh, so the leg reads as one line.
check('standing hound: the calf hangs straight below the knee', hound.standing.calfDz < 0.02 && hound.standing.calfDy < -0.1, hound.standing);
check('standing fox: the calf hangs straight below the knee', fox.standing.calfDz < 0.02 && fox.standing.calfDy < -0.05, fox.standing);

// Sitting: the thigh runs forward (horizontal) and the calf drops back down.
check('sitting hound: the thigh runs forward from the hip', hound.sitting.thighFwd > 0.15 && Math.abs(hound.sitting.thighDy) < 0.06, hound.sitting);
check('sitting hound: the calf hangs down from the knee', hound.sitting.calfDz < 0.03 && hound.sitting.calfDy < -0.08, hound.sitting);
check('sitting fox: the thigh runs forward from the hip', fox.sitting.thighFwd > 0.08 && Math.abs(fox.sitting.thighDy) < 0.06, fox.sitting);
check('sitting fox: the calf hangs down from the knee', fox.sitting.calfDz < 0.03 && fox.sitting.calfDy < -0.04, fox.sitting);

check('no page errors during the checks', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((r) => r === 'PASS').length;
console.log(`${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
