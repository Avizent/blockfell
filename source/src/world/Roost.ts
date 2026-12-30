import * as B from './BlockRegistry';
import { hashFloat } from '../core/rng';
import { WORLD_HEIGHT, SEA_LEVEL, localIndex } from './constants';
import type { GeneratedContainer } from './TerrainGenerator';

/**
 * THE DRAGON ROOST (2.36, terrain version 17)
 * ===========================================
 * An ORIGINAL round stone terrace built into a mountainside, inside one chunk: a low broken wall, four
 * lantern pillars, a great nest of hay with a Dragon Nest block at its heart, and a chest. The Dragon
 * Trader keeps it, and wild dragons come to rest there.
 *
 * As with the chapel, its own block is the marker: a Roost is found by looking for the nest in a
 * candidate chunk, so nothing extra is saved. Break the nest and the trader has no reason to come back.
 */
export const ROOST_CHANCE = 1 / 14;
const ROOST_SALT = 0xd7a6;
const R = 6;

/** One chunk in 14, but never two within SPACING chunks of each other: the lower draw wins. */
const SPACING = 3;
export function roostCandidate(seed: number, cx: number, cz: number): boolean {
  const mine = hashFloat(seed, cx, cz, ROOST_SALT);
  if (mine >= ROOST_CHANCE) return false;
  for (let dz = -SPACING; dz <= SPACING; dz++) for (let dx = -SPACING; dx <= SPACING; dx++) {
    if ((dx || dz) && hashFloat(seed, cx + dx, cz + dz, ROOST_SALT) < mine) return false;
  }
  return true;
}

/** The nest's world position, if a Roost stands in this chunk. */
export function findRoost(world: { getBlock(x: number, y: number, z: number): number }, seed: number, cx: number, cz: number): { x: number; y: number; z: number } | null {
  if (!roostCandidate(seed, cx, cz)) return null;
  const x = cx * 16 + 8, z = cz * 16 + 6;
  for (let y = WORLD_HEIGHT - 1; y > SEA_LEVEL; y--) if (world.getBlock(x, y, z) === B.DRAGON_NEST) return { x, y, z };
  return null;
}

/** Builds the Roost if this chunk is a candidate and the slope allows it; `heightAt` gives the ground height at local x, z. */
export function placeRoost(seed: number, cx: number, cz: number, blocks: Uint16Array, heightAt: (lx: number, lz: number) => number,
  containers: GeneratedContainer[]): boolean {
  if (!roostCandidate(seed, cx, cz)) return false;
  let lo = 999, hi = -1, sum = 0, n = 0;
  for (let z = 8 - R; z <= 8 + R; z++) for (let x = 8 - R; x <= 8 + R; x++) {
    if (Math.hypot(x - 8, z - 8) > R + 0.4) continue;
    const h = heightAt(x, z);
    lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; n++;
  }
  const floor = Math.round(sum / n);
  if (lo <= SEA_LEVEL + 6 || hi - lo > 14 || floor + 12 >= WORLD_HEIGHT) return false;
  const at = localIndex;
  const rough = (x: number, z: number, k: number) => hashFloat(seed ^ k, cx * 16 + x, cz * 16 + z, ROOST_SALT);
  for (let z = 8 - R; z <= 8 + R; z++) for (let x = 8 - R; x <= 8 + R; x++) {
    const d = Math.hypot(x - 8, z - 8);
    if (d > R + 0.4) continue;
    blocks[at(x, floor, z)] = rough(x, z, 1) < 0.25 ? B.COBBLESTONE : B.STONE_BRICKS;
    for (let y = floor - 1; y > floor - 16 && y > 1; y--) {      // stand it on the slope
      const i = at(x, y, z);
      if (B.IS_SOLID[blocks[i]]) break;
      blocks[i] = B.COBBLESTONE;
    }
    for (let y = floor + 1; y <= Math.min(WORLD_HEIGHT - 1, Math.max(hi + 7, floor + 9)); y++) blocks[at(x, y, z)] = B.AIR;
    if (d > R - 0.6 && rough(x, z, 2) < 0.55) blocks[at(x, floor + 1, z)] = B.COBBLESTONE;   // the broken wall
  }
  for (const [x, z] of [[4, 4], [12, 4], [4, 12], [12, 12]]) {
    for (let y = floor + 1; y <= floor + 4; y++) blocks[at(x, y, z)] = B.STONE_BRICKS;
    blocks[at(x, floor + 5, z)] = B.LANTERN_STANDING;
  }
  for (let z = 5; z <= 7; z++) for (let x = 7; x <= 9; x++) blocks[at(x, floor + 1, z)] = B.HAY_BALE;
  blocks[at(8, floor + 1, 6)] = B.DRAGON_NEST;
  blocks[at(11, floor + 1, 7)] = B.CHEST[2];
  containers.push({ x: cx * 16 + 11, y: floor + 1, z: cz * 16 + 7, loot: 'roost' });
  return true;
}
