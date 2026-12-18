// 2.32: screenshot of a raid with the extra Sentinel, and its footing against the ground.
// node tests/shot_raidguard.mjs   (dev server running on :5173). Writes /tmp/shots/raidguard.png
import { chromium } from 'playwright-core';
import fs from 'node:fs';
fs.mkdirSync('/tmp/shots', { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
});
const page = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
const ev = (fn, arg) => page.evaluate(fn, arg);
const wait = (ms) => page.waitForTimeout(ms);
const waitFor = async (fn, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await wait(200); } return false; };
await page.goto(process.env.URL || 'http://localhost:5173/');
await page.waitForSelector('[data-testid=btn-singleplayer]', { timeout: 60000 });
await page.click('[data-testid=btn-singleplayer]'); await wait(300);
await page.click('[data-testid=btn-create-new]');
await page.click('[data-testid=btn-create-world]');
await page.waitForFunction(() => window.__bf.game && window.__bf.game.tickCount > 5, null, { timeout: 90000 });
const V = await ev(() => {
  const vp = window.__bf.game.world.generator.villages;
  for (let r = 0; r <= 4; r++) for (let rx = -r; rx <= r; rx++) for (let rz = -r; rz <= r; rz++) {
    if (Math.max(Math.abs(rx), Math.abs(rz)) !== r) continue;
    const p = vp.planForRegion(rx, rz); if (p) return { id: p.id, x: p.x, z: p.z, y: p.y };
  }
  return null;
});
await ev(([x, y, z]) => { const g = window.__bf.game; g.player.gameMode = 'creative'; g.player.flying = true; g.teleport(x + 0.5, y + 12, z + 0.5); }, [V.x, V.y, V.z]);
await waitFor(() => ev((v) => { const g = window.__bf.game; return !!g.villages.states.get(v.id)?.populated && g.world.isLoaded(v.x + 8, v.z) && g.world.isLoaded(v.x - 8, v.z); }, V), 60000);
await wait(800);
await ev((id) => { const g = window.__bf.game; if (g.villages.raid) g.villages.endRaid('reset', false); g.villages.state(id).rep = 30; g.dayNight.time = 1000; g.villages.startRaid(id); }, V.id);
// let the raid spawn its first wave, then stand the camera a few blocks off the extra guard
await ev(() => { const g = window.__bf.game; for (let i = 0; i < 80; i++) g.tick(); });
const info = await ev((id) => {
  const g = window.__bf.game;
  const s = g.entities.list.find((e) => e.mobType === 'sentinel' && e.villageId === id && e.raidOnly && e.alive && !e.removed);
  if (!s) return null;
  const gy = g.world.highestSolid(Math.floor(s.x), Math.floor(s.z));
  g.player.gameMode = 'creative'; g.player.flying = true;
  g.teleport(s.x + 9, s.y + 8, s.z + 9);
  return { x: s.x, y: s.y, z: s.z, groundTop: gy + 1 };
}, V.id);
await ev(([x, y, z]) => { const p = window.__bf.game.player; const dx = x - p.x, dz = z - p.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = -0.25; }, [info.x, info.y + 1.2, info.z]);
await wait(1500);
await page.screenshot({ path: '/tmp/shots/raidguard.png' });
console.log(JSON.stringify({ village: V.id, guard: info, footingGap: info.y - info.groundTop }));
await b.close();
