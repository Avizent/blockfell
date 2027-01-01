import * as B from '../world/BlockRegistry';
import { posKey, UNLOADED, type ChestEntity, type FurnaceEntity } from '../world/World';
import { AABB, boxCollides } from '../player/PlayerPhysics';
import { needsSupport } from '../interaction/BlockPlacement';
import { getItem, maxStackOf } from '../inventory/ItemRegistry';
import { stacksMatch, type ItemStack, type Slot } from '../inventory/ItemStack';
import { ItemEntity } from '../entities/Drops';
import { Mob } from '../entities/Mob';
import { pushChat } from '../ui/uiStore';
import type { Game } from './Game';

/** The moving parts of signals (2.39): doors, lamps, Delay Blocks, Pushers and Collectors. */
/** Most blocks a Pusher can shift. */
export const PUSH_MAX = 8;
/** Blocks that never move, besides anything that holds things, opens a screen or can't be broken. */
const FIXED = new Set<number>([B.SPAWNER, B.DEEPGATE, B.STARGATE, B.CHAPEL_ALTAR, B.CHURCH_ALTAR, B.DRAGON_NEST, B.CINDERSTONE, B.LIGHTNING_ROD, ...B.GATE_RING]);

/** Puts as much of `st` as fits into `items`; returns how many went in. */
export function addTo(items: Slot[], st: ItemStack, from = 0, to = items.length): number {
  const max = maxStackOf(st.id), same = (a: ItemStack) => stacksMatch(a, st);
  let left = st.count;
  for (let i = from; i < to && left; i++) { const s = items[i]; if (s && same(s) && s.count < max) { const n = Math.min(left, max - s.count); s.count += n; left -= n; } }
  for (let i = from; i < to && left; i++) if (!items[i]) { const n = Math.min(left, max); items[i] = { ...st, count: n }; left -= n; }
  return st.count - left;
}

export class Machines {
  private delays: { t: number; x: number; y: number; z: number; on: boolean }[] = [];
  private pushes = new Map<string, [number, number, number]>();
  private checks = new Map<string, [number, number, number]>();
  constructor(private g: Game) {}

  onSignal(x: number, y: number, z: number, live: boolean, self: boolean): void {
    const g = this.g, w = g.world, id = w.getBlock(x, y, z), d = B.getBlock(id);
    if (id === B.SIGNAL_LAMP || id === B.SIGNAL_LAMP_ON) {
      const want = live ? B.SIGNAL_LAMP_ON : B.SIGNAL_LAMP;
      if (want !== id) w.setBlock(x, y, z, want, 'physics');
    } else if (d.shape === 'door') {
      const ly = d.half === 'lower' ? y : y - 1;
      if (B.getBlock(w.getBlock(x, ly + 1, z)).shape !== 'door') return;   // half built
      const on = g.signals.live(x, ly, z) || g.signals.live(x, ly + 1, z);
      if (self && d.variantOf !== 'iron_door') return;   // just opened or shut by hand
      if (d.open !== on) { g.toggleDoor(x, ly, z, true); if (on && d.variantOf === 'iron_door') g.progress.grant('iron_door'); }
    } else if (d.shape === 'gate') { if (!self && d.open !== live) g.toggleGate(x, y, z); }
    else if (d.shape === 'trapdoor') { if (!self && d.open !== live) g.toggleTrapdoor(x, y, z); }
    else if (B.DELAY_INFO.has(id)) this.askDelay(x, y, z, live);
    else if (B.PUSHER_INFO.has(id)) this.pushes.set(posKey(x, y, z), [x, y, z]);
  }

  // ---- Delay Blocks
  /** The signal behind a Delay Block changed: pass it on after the pause (short pulses come through as they were). */
  private askDelay(x: number, y: number, z: number, live: boolean): void {
    const i = B.DELAY_INFO.get(this.g.world.getBlock(x, y, z))!;
    let last = i.on;
    for (const q of this.delays) if (q.x === x && q.y === y && q.z === z) last = q.on;
    if (last !== live) this.delays.push({ t: this.g.tickCount + B.DELAY_TICKS[i.s], x, y, z, on: live });
  }
  /** Right-click: 0.2, 0.5, 1 or 2 seconds. */
  setDelay(x: number, y: number, z: number): void {
    const i = B.DELAY_INFO.get(this.g.world.getBlock(x, y, z));
    if (!i) return;
    const s = (i.s + 1) % 4;
    this.g.world.setBlock(x, y, z, B.delayId(i.f, s, i.on), 'player');
    this.g.sound('click', x + 0.5, y + 0.2, z + 0.5, 0.5, 0.9 + s * 0.12);
    pushChat(`Delay: ${['0.2 seconds', 'half a second', '1 second', '2 seconds'][s]}`);
  }
  recheck(x: number, y: number, z: number): void { this.checks.set(posKey(x, y, z), [x, y, z]); }

  // ---- Pushers
  private movable(x: number, y: number, z: number): boolean {
    const id = this.g.world.getBlock(x, y, z), d = B.getBlock(id);
    if (id === UNLOADED || !B.IS_SOLID[id] || d.hardness < 0 || FIXED.has(id) || needsSupport(id) || this.g.world.blockEntities.has(posKey(x, y, z))) return false;
    if (d.interact && d.shape !== 'gate' && d.shape !== 'trapdoor') return false;
    const p = B.PUSHER_INFO.get(id);
    return !p || p.part === 'in';
  }

  private work(x: number, y: number, z: number): void {
    const g = this.g, w = g.world, p = B.PUSHER_INFO.get(w.getBlock(x, y, z));
    if (!p || p.part === 'head') return;
    const on = g.signals.live(x, y, z);
    if (on === (p.part === 'out')) return;
    const [dx, dy, dz] = B.DIR6[p.d], hx = x + dx, hy = y + dy, hz = z + dz;
    if (on) {
      const line: [number, number, number, number][] = [];
      let cx = hx, cy = hy, cz = hz;
      for (;;) {
        const id = w.getBlock(cx, cy, cz);
        if (cy < 0 || cy >= 128 || id === UNLOADED) return;
        if (!B.IS_SOLID[id] && !B.PUSHER_INFO.has(id)) { if (id !== B.AIR && !B.IS_FLUID[id]) g.breakBlockAt(cx, cy, cz, true, false); break; }
        if (line.length >= PUSH_MAX || !this.movable(cx, cy, cz)) { g.sound('click', x + 0.5, y + 0.5, z + 0.5, 0.5, 0.6); return; }
        line.push([cx, cy, cz, id]);
        cx += dx; cy += dy; cz += dz;
      }
      this.shove(hx, hy, hz, p.d, line.length + 1);
      for (const [a, b, c, id] of line.reverse()) w.setBlock(a + dx, b + dy, c + dz, id, 'push');
      w.setBlock(x, y, z, B.pusherId(p.sticky, 'out', p.d), 'push');
      w.setBlock(hx, hy, hz, B.pusherId(p.sticky, 'head', p.d), 'push');
      if (line.length) g.progress.grant('pusher');
      g.sound('place:wood', x + 0.5, y + 0.5, z + 0.5, 0.8, 0.7);
    } else {
      const h = B.PUSHER_INFO.get(w.getBlock(hx, hy, hz));
      w.setBlock(x, y, z, B.pusherId(p.sticky, 'in', p.d), 'push');
      if (h?.part === 'head') {
        const fx = hx + dx, fy = hy + dy, fz = hz + dz, pull = p.sticky && this.movable(fx, fy, fz) ? w.getBlock(fx, fy, fz) : B.AIR;
        w.setBlock(hx, hy, hz, pull, 'push');
        if (pull !== B.AIR) w.setBlock(fx, fy, fz, B.AIR, 'push');
      }
      g.sound('place:wood', x + 0.5, y + 0.5, z + 0.5, 0.7, 0.55);
    }
  }

  /** Moves whoever stands in the cells a push is about to fill one block along, if there is room for them. */
  private shove(x: number, y: number, z: number, dir: number, n: number): void {
    const [dx, dy, dz] = B.DIR6[dir], g = this.g, ex = x + dx * (n - 1), ey = y + dy * (n - 1), ez = z + dz * (n - 1);
    // only the far end is empty: everything before it is already solid
    const far = new AABB(ex, ey, ez, ex + 1, ey + 1, ez + 1);
    const moved = (b: AABB) => new AABB(b.minX + dx, b.minY + dy, b.minZ + dz, b.maxX + dx, b.maxY + dy, b.maxZ + dz);
    const p = g.player;
    if (!p.dead && p.box.intersects(far) && !boxCollides(g.world, moved(p.box))) { p.x += dx; p.y += dy; p.z += dz; if (dy > 0) p.vy = Math.max(p.vy, 0); }
    for (const e of g.entities.list) if (!e.removed && (e instanceof Mob || e instanceof ItemEntity) && e.box.intersects(far) && !boxCollides(g.world, moved(e.box))) { e.x += dx; e.y += dy; e.z += dz; e.syncBox(); }
  }

  // ---- Collectors
  collectorAt(x: number, y: number, z: number): ChestEntity {
    const k = posKey(x, y, z), m = this.g.world.blockEntities;
    let be = m.get(k) as ChestEntity | undefined;
    if (!be || be.type !== 'chest' || !be.collector) { be = { type: 'chest', items: new Array(5).fill(null), collector: true }; m.set(k, be); }
    return be;
  }

  /** What a container at a cell holds, as slots a Collector may fill ('in') or empty ('out'); null if it is not one. */
  private slotsAt(x: number, y: number, z: number, way: 'in' | 'out', side: boolean): { items: Slot[]; from: number; to: number; ok: (id: string) => boolean } | null {
    const g = this.g, m = g.world.blockEntities, k = posKey(x, y, z), d = B.getBlock(g.world.getBlock(x, y, z)), all = () => true;
    if (d.interact === 'chest') {
      let be = m.get(k) as ChestEntity | undefined;
      if (!be) { if (way === 'out') return null; be = { type: 'chest', items: new Array(27).fill(null) }; m.set(k, be); }
      return be.type !== 'chest' || be.loot ? null : { items: be.items, from: 0, to: be.items.length, ok: all };
    }
    if (d.interact === 'launcher') return { items: g.launcherAt(x, y, z).items, from: 0, to: 9, ok: all };
    if (d.interact === 'collector') return way === 'out' ? null : { items: this.collectorAt(x, y, z).items, from: 0, to: 5, ok: all };
    if (d.interact === 'furnace') {
      let be = m.get(k) as FurnaceEntity | undefined;
      if (!be) { if (way === 'out') return null; be = { type: 'furnace', items: [null, null, null], burnTime: 0, burnTotal: 0, cookTime: 0, xp: 0 }; m.set(k, be); }
      if (be.type !== 'furnace') return null;
      g.furnaces.add(k);
      if (way === 'out') return { items: be.items, from: 2, to: 3, ok: all };
      return side ? { items: be.items, from: 1, to: 2, ok: (id) => (getItem(id).fuel ?? 0) > 0 } : { items: be.items, from: 0, to: 1, ok: (id) => !!getItem(id).smelt };
    }
    return null;
  }

  private collect(x: number, y: number, z: number, be: ChestEntity, dir: number): boolean {
    const g = this.g;
    let did = false;
    // pass one thing on
    const [dx, dy, dz] = B.DIR6[dir], to = this.slotsAt(x + dx, y + dy, z + dz, 'in', dir !== 3);
    if (to) for (let i = 0; i < be.items.length; i++) {
      const s = be.items[i];
      if (!s || !to.ok(s.id) || !addTo(to.items, { ...s, count: 1 }, to.from, to.to)) continue;
      if (--s.count <= 0) be.items[i] = null;
      did = true;
      if (Math.hypot(g.player.x - x, g.player.z - z) < 24) g.progress.grant('collector');
      break;
    }
    // take one from the container above, or gather what has landed on top
    const up = this.slotsAt(x, y + 1, z, 'out', false);
    if (up) {
      for (let i = up.from; i < up.to; i++) { const s = up.items[i]; if (!s || !addTo(be.items, { ...s, count: 1 })) continue; if (--s.count <= 0) up.items[i] = null; did = true; break; }
    } else if (!B.IS_OPAQUE[g.world.getBlock(x, y + 1, z)]) {
      const zone = new AABB(x - 0.1, y + 0.6, z - 0.1, x + 1.1, y + 2, z + 1.1);
      for (const e of g.entities.list) {
        if (!(e instanceof ItemEntity) || e.removed || !e.box.intersects(zone)) continue;
        const n = addTo(be.items, e.stack);
        if (!n) continue;
        e.stack.count -= n;
        if (e.stack.count <= 0) e.removed = true;
        g.sound('pop', x + 0.5, y + 1, z + 0.5, 0.25, 1.3);
        did = true;
      }
    }
    return did;
  }

  tick(): void {
    const g = this.g, w = g.world, t = g.tickCount;
    if (this.delays.length) {
      const due = this.delays.filter((q) => q.t <= t);
      this.delays = this.delays.filter((q) => q.t > t);
      for (const q of due) {
        const i = B.DELAY_INFO.get(w.getBlock(q.x, q.y, q.z));
        if (i && i.on !== q.on) w.setBlock(q.x, q.y, q.z, B.delayId(i.f, i.s, q.on), 'physics');
      }
    }
    if (this.checks.size) { const c = [...this.checks.values()]; this.checks.clear(); for (const [x, y, z] of c) if (B.DELAY_INFO.has(w.getBlock(x, y, z))) this.askDelay(x, y, z, g.signals.live(x, y, z)); }
    if (this.pushes.size) { const p = [...this.pushes.values()]; this.pushes.clear(); for (const [x, y, z] of p) this.work(x, y, z); }
    if (t % 8 === 0) {
      let did = false;
      for (const [k, be] of [...w.blockEntities]) {
        if (be.type !== 'chest' || !be.collector) continue;
        const [x, y, z] = k.split(',').map(Number), dir = B.COLLECTOR_DIR.get(w.getBlock(x, y, z));
        if (dir !== undefined && !g.signals.live(x, y, z) && this.collect(x, y, z, be, dir)) did = true;
      }
      if (did && g.screen) g.refreshScreen();
    }
  }
}
