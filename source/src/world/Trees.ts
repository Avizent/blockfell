import * as B from './BlockRegistry';
import { WORLD_HEIGHT } from './constants';
import type { World } from './World';

/** 2.38: a sapling grown into a tree of its own kind, block by block in a live world (the generator stamps whole chunks). */
export type TreeKind = 'oak' | 'birch' | 'spruce';
export const SAPLING_KIND = new Map<number, TreeKind>([[B.SAPLING_OAK, 'oak'], [B.SAPLING_BIRCH, 'birch'], [B.SAPLING_SPRUCE, 'spruce']]);

/** The cells of a tree standing at (0, 0, 0): its trunk, then its leaves. */
export function treeShape(kind: TreeKind, rnd: () => number): { h: number; leaves: [number, number, number][] } {
  const leaves: [number, number, number][] = [];
  const h = kind === 'spruce' ? 6 + Math.floor(rnd() * 4) : kind === 'birch' ? 5 + Math.floor(rnd() * 3) : 4 + Math.floor(rnd() * 3);
  const ring = (y: number, r: number, corners: boolean) => {
    for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
      if (r > 0 && Math.abs(dx) === r && Math.abs(dz) === r && !(corners && rnd() < 0.5)) continue;
      if (dx || dz || y >= h) leaves.push([dx, y, dz]);
    }
  };
  if (kind === 'spruce') {
    ring(h, 0, false);
    for (let y = h - 1, k = 0; y >= 2; y--, k++) ring(y, [1, 2, 1, 2, 1, 2, 1][k] ?? 1, false);
  } else for (let y = h - 3; y <= h; y++) ring(y, y <= h - 2 ? 2 : 1, y < h);
  return { h, leaves };
}

/** Grows the tree if its trunk has room. Leaves only fill empty air, so nothing built nearby is harmed. */
export function growTree(world: World, x: number, y: number, z: number, kind: TreeKind, rnd: () => number = Math.random): boolean {
  const { h, leaves } = treeShape(kind, rnd);
  if (y + h + 1 >= WORLD_HEIGHT) return false;
  const LOG = { oak: B.LOG, birch: B.BIRCH_LOG, spruce: B.SPRUCE_LOG }[kind], LEAF = { oak: B.LEAVES, birch: B.BIRCH_LEAVES, spruce: B.SPRUCE_LEAVES }[kind];
  const soft = (id: number) => id === B.AIR || id === B.LEAVES || id === B.BIRCH_LEAVES || id === B.SPRUCE_LEAVES;
  for (let k = 1; k <= h; k++) if (!soft(world.getBlock(x, y + k, z))) return false;
  for (let k = 0; k < h; k++) world.setBlock(x, y + k, z, LOG, 'growth');
  for (const [dx, dy, dz] of leaves) if (world.getBlock(x + dx, y + dy, z + dz) === B.AIR) world.setBlock(x + dx, y + dy, z + dz, LEAF, 'growth');
  if (world.getBlock(x, y - 1, z) === B.GRASS) world.setBlock(x, y - 1, z, B.DIRT, 'growth');
  return true;
}
