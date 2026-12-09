// Tests for the swamp life (2.22 work): the Bogfrog wildling and the Bog Eel fish of the swamp.
// node tests/t_v2213.mjs   (dev server running on :5173)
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
await page.goto(URL);
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
const r = await page.evaluate(async () => {
  const F = await import('/src/entities/Fishing.ts');
  const FI = await import('/src/inventory/fish.ts');
  const IR = await import('/src/inventory/ItemRegistry.ts');
  const W = await import('/src/entities/Wildling.ts');
  const M = await import('/src/entities/Mob.ts');
  const MM = await import('/src/entities/mobModels.ts');
  const AM = await import('/src/systems/AudioManager.ts');
  const out = {};
  // fish: the Bog Eel is a swamp-only catch, and it has its own raw item
  const roll = (ctx, n = 6000) => { let eels = 0, other = 0; for (let i = 0; i < n; i++) { const c = F.rollCatch(Math.random(), ctx); if (c.stack.id === 'raw_bogeel') eels++; } return eels; };
  out.eelsSwamp = roll({ night: false, cold: false, spore: false, swamp: true });
  out.eelsElsewhere = roll({ night: false, cold: false, spore: false, swamp: false });
  out.eelDef = FI.FISH.find((f) => f.key === 'bogeel')?.where;
  out.rawItem = (() => { try { return IR.getItem('raw_bogeel')?.id ?? null; } catch { return null; } })();
  out.cookedItem = (() => { try { return IR.getItem('cooked_bogeel')?.id ?? null; } catch { return null; } })();
  // the Bogfrog: a wildling you can catch, with its own power, spec, sound and model
  out.kindListed = W.WILD_KINDS.includes('bogfrog');
  out.isWild = W.isWildKind('bogfrog');
  out.info = W.WILD_INFO.bogfrog?.power ?? null;
  out.spec = M.MOB_SPECS.bogfrog ? { name: M.MOB_SPECS.bogfrog.name, hostile: M.MOB_SPECS.bogfrog.hostile, sound: M.MOB_SPECS.bogfrog.sound } : null;
  out.model = (() => { try { const m = MM.mobModel('bogfrog'); return !!m && !!m.texture; } catch (e) { return String(e); } })();
  out.ledgerTotal = W.WILD_KINDS.length;
  return out;
});
check('a swamp line brings up Bog Eels', r.eelsSwamp > 0, r);
check('Bog Eels never come up outside the swamp', r.eelsElsewhere === 0, r);
check('the Bog Eel fish is a swamp catch', r.eelDef === 'swamp', r);
check('the Bog Eel has a raw item', r.rawItem === 'raw_bogeel', r);
check('the Bogfrog is a wildling in the Ledger', r.kindListed && r.isWild && r.ledgerTotal === 7, r);
check('the Bogfrog lends Deep Breath while close', typeof r.info === 'string' && r.info.includes('Deep Breath'), r);
check('the Bogfrog has a passive spec with its own sound', r.spec && r.spec.hostile === false && r.spec.sound === 'bogfrog', r);
check('the Bogfrog model builds', r.model === true, r);
check('no page errors', errors.length === 0, errors.slice(0, 3));
const passed = results.filter((x) => x === 'PASS').length;
console.log(`\n${passed}/${results.length} passed`);
await b.close();
process.exit(passed === results.length ? 0 : 1);
