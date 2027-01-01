import * as B from '../world/BlockRegistry';
import type { World } from '../world/World';

/**
 * SIGNALS (2.37, more parts in 2.39)
 * ----------------------------------
 * Redstone dust laid on the ground carries a signal from a Lever, Stone Button or Pressure Plate for up to
 * REACH blocks, level or up and down one-block steps. Anything in `isTaker` (Launchers, doors, gates, trapdoors,
 * lamps, Pushers, Collectors, Delay Blocks) is told whenever the signal touching it may have changed.
 * A Delay Block listens only behind it and sends only in front of it, as strong as new.
 *
 * There is no stored strength: whenever a part changes, every line that touches it is walked again from its
 * live switches, and each piece of dust is swapped between its dark and glowing block.
 */
export const REACH = 15;
/** Longest line looked at in one go. */
const MAX = 800;
const N6: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];

export const isWire = (id: number): boolean => id === B.REDSTONE_WIRE || id === B.REDSTONE_WIRE_ON;
export const isLive = (id: number): boolean => id === B.LEVER_ON || id === B.STONE_BUTTON_ON || id === B.PRESSURE_PLATE_ON;
const isSwitch = (id: number): boolean => isLive(id) || id === B.LEVER || id === B.STONE_BUTTON || id === B.PRESSURE_PLATE;
export const isLauncher = (id: number): boolean => B.LAUNCHER.includes(id);
export const isLamp = (id: number): boolean => id === B.SIGNAL_LAMP || id === B.SIGNAL_LAMP_ON;
const TAKER = new Uint8Array(B.IS_SOLID.length);
for (let id = 0; id < TAKER.length; id++) {
  const d = B.getBlock(id), p = B.PUSHER_INFO.get(id);
  if (isLauncher(id) || isLamp(id) || B.DELAY_INFO.has(id) || B.COLLECTOR_DIR.has(id) || (p && p.part !== 'head') || (d && (d.shape === 'door' || d.shape === 'gate' || d.shape === 'trapdoor'))) TAKER[id] = 1;
}
/** Things that do something when a signal comes or goes. */
export const isTaker = (id: number): boolean => TAKER[id] === 1;
/** Blocks that send or carry a signal. */
export const isSender = (id: number): boolean => isWire(id) || isSwitch(id) || B.DELAY_INFO.has(id);
export const isSignalPart = (id: number): boolean => isWire(id) || isSwitch(id) || isTaker(id);

type P = [number, number, number];
const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;

export class Signals {
  private busy = false;
  constructor(private world: World, private onTaker: (x: number, y: number, z: number, live: boolean, self: boolean) => void) {}

  /** The dust joined to a piece of dust: beside it, or one step up or down. */
  private links([x, y, z]: P): P[] {
    const out: P[] = [];
    for (const [dx, , dz] of N6.slice(0, 4)) {
      if (isWire(this.world.getBlock(x + dx, y, z + dz))) out.push([x + dx, y, z + dz]);
      // up a step only if nothing solid sits over this piece; down only if nothing solid stands beside it
      else if (isWire(this.world.getBlock(x + dx, y + 1, z + dz)) && !B.IS_OPAQUE[this.world.getBlock(x, y + 1, z)]) out.push([x + dx, y + 1, z + dz]);
      else if (isWire(this.world.getBlock(x + dx, y - 1, z + dz)) && !B.IS_OPAQUE[this.world.getBlock(x + dx, y, z + dz)]) out.push([x + dx, y - 1, z + dz]);
    }
    return out;
  }

  /** Does the cell at (x+dx, ...) send a signal into (x, y, z)? A Delay Block does so only straight ahead. */
  private sends(x: number, y: number, z: number, dx: number, dy: number, dz: number): boolean {
    const id = this.world.getBlock(x + dx, y + dy, z + dz);
    if (isLive(id)) return true;
    const d = B.DELAY_INFO.get(id);
    if (!d?.on || dy) return false;
    const [fx, fz] = B.FACING_VEC[d.f];
    return fx === -dx && fz === -dz;
  }
  private touchesLive(x: number, y: number, z: number): boolean {
    return N6.some(([dx, dy, dz]) => this.sends(x, y, z, dx, dy, dz));
  }

  /** Is the thing at (x, y, z) getting a signal now? (A door counts both of its halves.) */
  live(x: number, y: number, z: number): boolean {
    const w = this.world, id = w.getBlock(x, y, z), d = B.DELAY_INFO.get(id);
    const from = (dx: number, dy: number, dz: number) => this.sends(x, y, z, dx, dy, dz) || w.getBlock(x + dx, y + dy, z + dz) === B.REDSTONE_WIRE_ON;
    if (d) { const [fx, fz] = B.FACING_VEC[d.f]; return from(-fx, 0, -fz); }
    const p = B.PUSHER_INFO.get(id);
    return N6.some(([dx, dy, dz]) => !(p && B.DIR6[p.d][0] === dx && B.DIR6[p.d][1] === dy && B.DIR6[p.d][2] === dz) && from(dx, dy, dz));
  }

  /**
   * Something at (x, y, z) changed. If it sends or carries signals, works out every line and every taker that could be
   * affected; if it only takes them (a door just opened by hand, a lamp just placed), only it is told.
   */
  update(x: number, y: number, z: number, sender = true): void {
    if (this.busy) return;
    if (!sender) { if (isTaker(this.world.getBlock(x, y, z))) this.onTaker(x, y, z, this.live(x, y, z), true); return; }
    this.busy = true;
    const w = this.world, seen = new Set<string>(), takers = new Map<string, P>();
    const near = (a: number, b: number, c: number) => {
      for (const [dx, dy, dz] of N6) if (isTaker(w.getBlock(a + dx, b + dy, c + dz))) takers.set(key(a + dx, b + dy, c + dz), [a + dx, b + dy, c + dz]);
    };
    if (isTaker(w.getBlock(x, y, z))) takers.set(key(x, y, z), [x, y, z]);
    near(x, y, z);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const s: P = [x + dx, y + dy, z + dz];
      if (seen.has(key(...s)) || !isWire(w.getBlock(...s))) continue;
      // the whole line
      const line: P[] = [s];
      seen.add(key(...s));
      for (let i = 0; i < line.length && line.length < MAX; i++) for (const n of this.links(line[i])) if (!seen.has(key(...n))) { seen.add(key(...n)); line.push(n); }
      // from the live switches outwards
      let edge = line.filter((p) => this.touchesLive(...p));
      const live = new Set(edge.map((p) => key(...p)));
      for (let d = 1; d < REACH && edge.length; d++) {
        const next: P[] = [];
        for (const p of edge) for (const n of this.links(p)) if (!live.has(key(...n))) { live.add(key(...n)); next.push(n); }
        edge = next;
      }
      for (const p of line) {
        const want = live.has(key(...p)) ? B.REDSTONE_WIRE_ON : B.REDSTONE_WIRE;
        if (w.getBlock(...p) !== want) w.setBlock(p[0], p[1], p[2], want, 'physics');
        near(...p);
      }
    }
    this.busy = false;
    for (const p of takers.values()) if (isTaker(w.getBlock(...p))) this.onTaker(p[0], p[1], p[2], this.live(...p), p[0] === x && p[1] === y && p[2] === z);
  }
}
