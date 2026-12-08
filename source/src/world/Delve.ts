import * as B from './BlockRegistry';
import { hash4, mulberry32, randInt } from '../core/rng';
import { BLOCK_LIMIT, WORLD_HEIGHT, localIndex } from './constants';
import type { GeneratedContainer, GeneratedSpawner } from './TerrainGenerator';

/**
 * THE SUNKEN DELVE (2.20, terrain version 12)
 * ===========================================
 * An ORIGINAL underground ruin: a sealed hall of dark slate bricks, lit by teal rune-lamps,
 * with two chests of Delve loot and Deepwatchers in Monster Cages. Stamped into one chunk's
 * block array, entirely inside the chunk, from a random stream seeded by (world seed, chunk):
 * every chunk is still a pure function of the seed.
 *
 * About one chunk in twelve tries for a hall at height 16-48. Like a dungeon, it is buried in
 * rock but a cave must run past it (1 to 10 wall cells open into the cave), so you find it by
 * exploring the caves. Its walls are the only way in.
 */

const ROCK = new Uint8Array(BLOCK_LIMIT);
for (const id of [B.STONE, B.DIRT, B.GRAVEL, B.COAL_ORE, B.IRON_ORE, B.RUNE_ORE, B.SANDSTONE, B.COBBLESTONE, B.MOSSY_COBBLESTONE]) ROCK[id] = 1;

const get = (b: Uint16Array, x: number, y: number, z: number) => b[localIndex(x, y, z)];

/** Can this chunk hold a Delve hall at all? (The cheap first test: 1 chunk in 12.) */
export function delveCandidate(seed: number, cx: number, cz: number): boolean {
  return mulberry32(hash4(seed, cx, cz, 0xde1e))() < 1 / 12;
}

/**
 * Stamp a Sunken Delve hall into the chunk (maybe). Returns true if one was placed.
 * The hall is 7x7 inside, 3 high, with its walls, floor and ceiling in Delve Bricks.
 */
export function placeDelve(seed: number, cx: number, cz: number, blocks: Uint16Array, minSurface: number,
  containers: GeneratedContainer[], spawners: GeneratedSpawner[]): boolean {
  const rng = mulberry32(hash4(seed, cx, cz, 0xde1e));
  if (rng() >= 1 / 12) return false;
  const hx = 3, hz = 3;                                       // interior half size: 7 wide
  const lx = randInt(rng, hx + 2, 13 - hx), lz = randInt(rng, hz + 2, 13 - hz);
  const fy = randInt(rng, 16, 48);                            // floor level
  if (fy + 6 > minSurface - 2) return false;
  if (!fits(blocks, lx, fy, lz, hx, hz)) return false;
  stamp(blocks, rng, lx, fy, lz, hx, hz);

  const X = cx * 16, Z = cz * 16;
  // Deepwatchers in a cage at the centre and one near the far wall
  spawners.push({ x: X + lx, y: fy + 1, z: Z + lz, mob: 'deepwatcher' });
  spawners.push({ x: X + lx + 2, y: fy + 1, z: Z + lz - 2, mob: 'deepwatcher' });
  blocks[localIndex(lx, fy + 1, lz)] = B.SPAWNER;
  blocks[localIndex(lx + 2, fy + 1, lz - 2)] = B.SPAWNER;

  // two chests against the walls, facing into the hall
  let placed = 0;
  for (let t = 0; t < 24 && placed < 2; t++) {
    const side = Math.floor(rng() * 4);
    let x = lx, z = lz;
    let facing: 'n' | 'e' | 's' | 'w';
    if (side === 0) { z = lz - hz; x = lx + randInt(rng, -hx + 1, hx - 1); facing = 's'; }
    else if (side === 1) { z = lz + hz; x = lx + randInt(rng, -hx + 1, hx - 1); facing = 'n'; }
    else if (side === 2) { x = lx - hx; z = lz + randInt(rng, -hz + 1, hz - 1); facing = 'e'; }
    else { x = lx + hx; z = lz + randInt(rng, -hz + 1, hz - 1); facing = 'w'; }
    if (x === lx && z === lz) continue;
    const i = localIndex(x, fy + 1, z);
    if (blocks[i] !== B.AIR) continue;
    const bx = side === 2 ? x - 1 : side === 3 ? x + 1 : x, bz = side === 0 ? z - 1 : side === 1 ? z + 1 : z;
    if (!B.IS_SOLID[get(blocks, bx, fy + 1, bz)]) continue;
    blocks[i] = B.facingVariant('chest', facing);
    containers.push({ x: X + x, y: fy + 1, z: Z + z, loot: 'delve' });
    placed++;
  }
  return true;
}

/** Rock all round (at least 3/4 of the shell), no fluids in the hall, and 1-10 open cells in the walls. */
function fits(b: Uint16Array, lx: number, fy: number, lz: number, hx: number, hz: number): boolean {
  if (fy < 6 || fy + 5 >= WORLD_HEIGHT) return false;
  let rock = 0, cells = 0;
  for (let x = lx - hx - 1; x <= lx + hx + 1; x++) for (let z = lz - hz - 1; z <= lz + hz + 1; z++) {
    cells += 2;
    rock += ROCK[get(b, x, fy, z)] + ROCK[get(b, x, fy + 4, z)];
    for (let y = fy; y <= fy + 4; y++) if (B.IS_FLUID[get(b, x, y, z)]) return false;
  }
  if (rock < cells * 0.75) return false;
  let openings = 0;
  for (let x = lx - hx - 1; x <= lx + hx + 1; x++) for (let z = lz - hz - 1; z <= lz + hz + 1; z++) {
    const wall = x === lx - hx - 1 || x === lx + hx + 1 || z === lz - hz - 1 || z === lz + hz + 1;
    if (!wall) continue;
    if (get(b, x, fy + 1, z) === B.AIR || get(b, x, fy + 2, z) === B.AIR) openings++;
  }
  return openings >= 1 && openings <= 10;
}

function stamp(b: Uint16Array, rng: () => number, lx: number, fy: number, lz: number, hx: number, hz: number): void {
  for (let x = lx - hx - 1; x <= lx + hx + 1; x++) for (let z = lz - hz - 1; z <= lz + hz + 1; z++) {
    const wall = x === lx - hx - 1 || x === lx + hx + 1 || z === lz - hz - 1 || z === lz + hz + 1;
    for (let y = fy; y <= fy + 4; y++) {
      const i = localIndex(x, y, z);
      if (y === fy || y === fy + 4) b[i] = B.DELVE_BRICKS;             // floor and ceiling
      else if (wall) { if (B.IS_SOLID[b[i]]) b[i] = B.DELVE_BRICKS; }  // openings stay open
      else b[i] = B.AIR;
    }
  }
  // teal lamps in the ceiling corners
  for (const [dx, dz] of [[-hx + 1, -hz + 1], [hx - 1, -hz + 1], [-hx + 1, hz - 1], [hx - 1, hz - 1]] as const) {
    if (rng() < 0.9) b[localIndex(lx + dx, fy + 4, lz + dz)] = B.DELVE_LAMP;
  }
}
