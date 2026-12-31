import * as B from '../world/BlockRegistry';
import type { World } from '../world/World';

/**
 * SIGNALS (2.37)
 * --------------
 * Redstone dust laid on the ground carries a signal from a Lever, Stone Button or Pressure Plate for up to
 * REACH blocks, level or up and down one-block steps. A Launcher touching a live lever, button, plate or line
 * goes off once each time the signal arrives.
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
export const isSignalPart = (id: number): boolean => isWire(id) || isSwitch(id) || isLauncher(id);

type P = [number, number, number];
const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;

export class Signals {
  private busy = false;
  constructor(private world: World, private onLauncher: (x: number, y: number, z: number, live: boolean) => void) {}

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

  private touchesLive(x: number, y: number, z: number): boolean {
    return N6.some(([dx, dy, dz]) => isLive(this.world.getBlock(x + dx, y + dy, z + dz)));
  }

  /** Something at (x, y, z) changed: works out every line and Launcher that could be affected. */
  update(x: number, y: number, z: number): void {
    if (this.busy) return;
    this.busy = true;
    const w = this.world, seen = new Set<string>(), launchers = new Map<string, P>();
    const nearLaunchers = (a: number, b: number, c: number) => {
      for (const [dx, dy, dz] of N6) if (isLauncher(w.getBlock(a + dx, b + dy, c + dz))) launchers.set(key(a + dx, b + dy, c + dz), [a + dx, b + dy, c + dz]);
    };
    if (isLauncher(w.getBlock(x, y, z))) launchers.set(key(x, y, z), [x, y, z]);
    nearLaunchers(x, y, z);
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
        nearLaunchers(...p);
      }
    }
    this.busy = false;
    for (const p of launchers.values()) {
      const on = this.touchesLive(...p) || N6.some(([dx, dy, dz]) => w.getBlock(p[0] + dx, p[1] + dy, p[2] + dz) === B.REDSTONE_WIRE_ON);
      this.onLauncher(p[0], p[1], p[2], on);
    }
  }
}
