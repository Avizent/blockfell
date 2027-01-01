import * as B from './BlockRegistry';
import { hashFloat } from '../core/rng';
import { WORLD_HEIGHT } from './constants';

/**
 * THE CHAPEL (2.30, terrain version 16)
 * =====================================
 * An ORIGINAL small stone chapel on flat ground: a 7x7 room with walls of stone bricks,
 * glass windows, a planked roof, two torches and a Chapel Altar on the north side.
 * Built in one chunk in about one chunk in 24 (a pure function of the seed and chunk), on
 * flat, dry, non-mountain ground outside villages.
 *
 * Visiting: stand inside the room. Each visit earns one credit (up to three), once per
 * chapel every ten minutes. A credit is spent on the next blow you would take: that blow
 * is turned aside, you cannot be hurt for a few seconds, and you are Swift for a minute.
 *
 * The altar is the marker. A chapel is found by looking for its altar in a candidate
 * chunk, so no extra saved data is needed.
 */

/** About one chunk in 24 may hold a chapel. */
export const CHAPEL_CHANCE = 1 / 24;
const CHAPEL_SALT = 0xc4a;

/** Credits kept at most, and the minimum ticks between two visits to the same chapel (20 ticks = 1 second). */
export const CHAPEL_MAX_CREDITS = 3;
export const CHAPEL_COOLDOWN = 12000;
/** A turned-aside blow leaves you unhurt for this long (5 seconds), and Swiftness lasts a minute. */
export const CHAPEL_HALO_TICKS = 100;
export const CHAPEL_SWIFT_TICKS = 1200;

/** Is this chunk a candidate for a chapel? (Cheap: the real test is the altar in the world.) */
export function chapelCandidate(seed: number, cx: number, cz: number): boolean {
  return hashFloat(seed, cx, cz, CHAPEL_SALT) < CHAPEL_CHANCE;
}

/** The altar's world position, if a chapel stands in this chunk. */
export function findChapelAltar(world: { getBlock(x: number, y: number, z: number): number }, seed: number,
  cx: number, cz: number): { x: number; y: number; z: number } | null {
  if (!chapelCandidate(seed, cx, cz)) return null;
  const x = cx * 16 + 7, z = cz * 16 + 5;
  for (let y = WORLD_HEIGHT - 1; y > 0; y--) {
    if (world.getBlock(x, y, z) === B.CHAPEL_ALTAR) return { x, y, z };
  }
  return null;
}

/** Is the player standing inside the chapel room? The room is x and z in altar.x-2..+2 and altar.z..+4. */
export function insideChapel(altar: { x: number; y: number; z: number }, px: number, py: number, pz: number): boolean {
  const fx = Math.floor(px), fy = Math.floor(py), fz = Math.floor(pz);
  return fx >= altar.x - 2 && fx <= altar.x + 2 && fz >= altar.z && fz <= altar.z + 4 && fy >= altar.y && fy <= altar.y + 3;
}

/**
 * 2.44: a church the player built. Any shape will do, so long as the Church Altar and the player are under the same
 * sort of roof and there are enough building stones about it. One wait is shared by every church built, so more
 * altars do not mean more blessings.
 */
export const CHURCH_STONES = 60;
const STONES = new Set<number>([B.STONE_BRICKS, B.BRICKS, B.COBBLESTONE, B.MOSSY_COBBLESTONE, B.SANDSTONE, B.CINDERSTONE_BRICKS, B.STARSTONE_BRICKS]);
type Blocks = { getBlock(x: number, y: number, z: number): number };
const roofed = (w: Blocks, x: number, y: number, z: number): boolean => {
  for (let i = 1; i <= 16; i++) if (B.IS_SOLID[w.getBlock(x, y + i, z)]) return true;
  return false;
};

/** What the church round this altar still lacks: null = nothing. */
export function churchLacks(w: Blocks, x: number, y: number, z: number): { roof: boolean; stones: number } | null {
  let n = 0;
  for (let dy = -1; dy <= 10; dy++) for (let dz = -9; dz <= 9; dz++) for (let dx = -9; dx <= 9; dx++) if (STONES.has(w.getBlock(x + dx, y + dy, z + dz)) && ++n >= CHURCH_STONES) { dy = 99; dz = 99; break; }
  const roof = !roofed(w, x, y, z);
  return roof || n < CHURCH_STONES ? { roof, stones: Math.max(0, CHURCH_STONES - n) } : null;
}

/** The Church Altar the player is standing by (within 5 blocks), if they are under a roof. */
export function churchAltarNear(w: Blocks, px: number, py: number, pz: number): { x: number; y: number; z: number } | null {
  const fx = Math.floor(px), fy = Math.floor(py + 0.01), fz = Math.floor(pz);
  for (let dy = -1; dy <= 3; dy++) for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
    if (w.getBlock(fx + dx, fy + dy, fz + dz) === B.CHURCH_ALTAR) return roofed(w, fx, fy + 1, fz) ? { x: fx + dx, y: fy + dy, z: fz + dz } : null;
  }
  return null;
}
