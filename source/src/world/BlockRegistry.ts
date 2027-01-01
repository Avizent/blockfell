import { textureLayer, WATER_LAYER } from '../meshing/textureNames';
import { DYE_COLORS, DYE_NAMES, DyeColor, woolKey } from './dyes';
import { BLOCK_LIMIT } from './constants';
import { FISH } from '../inventory/fish';

/**
 * Block registry. Block ids are small integers (stored in Uint16Array chunk data;
 * below BLOCK_LIMIT). Ids 0-248 are fixed by saved worlds; new blocks start at 256.
 * This module is imported by both the main thread and the worker, so it only
 * contains plain data.
 */
export const RENDER_NONE = 0;
export const RENDER_CUBE = 1;
export const RENDER_CROSS = 2;
export const RENDER_TORCH = 3;
export const RENDER_LIQUID = 4;
export const RENDER_MODEL = 5;      // one or more boxes (slabs, stairs, doors, beds, cactus...)
export const RENDER_WALL_TORCH = 6; // torch leaning out of a wall
export const RENDER_RAIL = 7;       // 2.4: flat track whose shape comes from the rails next to it

export type ToolType = 'pickaxe' | 'axe' | 'shovel' | 'sword' | null;
export type SoundType = 'stone' | 'wood' | 'grass' | 'gravel' | 'sand' | 'glass' | 'wool' | 'snow';
export type Facing = 'n' | 'e' | 's' | 'w';
export type Interaction = 'crafting' | 'furnace' | 'chest' | 'runes' | 'door' | 'bed' | 'gate' | 'trapdoor' | 'sign' | 'pot' | 'bell' | 'storm_bell' | 'cake' | 'brewing' | 'tunebox' | 'jukebox' | 'note' | 'tree' | 'lever' | 'button' | 'launcher' | 'bush' | 'delay' | 'collector' | 'race' | 'hive' | 'altar' | null;
export type Shape = 'slab' | 'stairs' | 'door' | 'bed' | 'wall_torch'
  | 'fence' | 'pane' | 'gate' | 'ladder' | 'trapdoor' | 'sign' | 'wall_sign' | 'lantern' | 'pot' | 'rail' | 'bunting' | 'cake' | 'carpet' | 'banner' | 'delay' | 'pusher' | 'collector' | null;

/** Face index (E, W, U, D, S, N) that points in a facing direction. */
export const FACE_OF: Record<Facing, number> = { e: 0, w: 1, s: 4, n: 5 };

export interface DropSpec {
  item: string;
  min: number;
  max: number;
  chance?: number;
}

export interface BlockDef {
  id: number;
  key: string;               // unique registry key
  name: string;              // display name
  render: number;            // RENDER_*
  opaque: boolean;           // full opaque cube: hides neighbour faces, blocks light, casts AO
  solid: boolean;            // has a collision box
  cutout: boolean;           // alpha-tested texture (leaves, glass, plants)
  liquid: boolean;
  cullSame: boolean;         // hide faces between two blocks of this type (glass)
  replaceable: boolean;      // placing a block into this cell replaces it (air, water, tall grass)
  lightOpacity: number;      // 0..15 light reduction when passing through
  lightEmission: number;     // 0..15
  hardness: number;          // < 0 = unbreakable
  tool: ToolType;            // preferred tool
  requiresTool: boolean;     // needs the right tool to drop anything
  minTier: number;           // 0 = wood, 1 = stone, 2 = iron
  faces: number[];           // texture layer for each face [E, W, U, D, S, N]
  drops: DropSpec[];
  item: string | null;       // item obtained via pick-block / creative
  sound: SoundType;
  selection: [number, number, number, number, number, number]; // AABB in block space
  interact: Interaction;
  facing: Facing | null;
  variantOf: string | null;  // orientation variants share a base key
  xp: [number, number];
  /** RENDER_MODEL boxes in 1/16 block units, flattened [x0,y0,z0,x1,y1,z1, ...]. */
  model: number[] | null;
  /** Collision boxes in 1/16 units; null = full cube (when solid). */
  collision: number[] | null;
  /** Quarter turns applied to the texture on the top/bottom faces of a model (beds). */
  topRot: number;
  /** Model faces touching a neighbour of the same group are hidden (slab rows, bed halves). */
  cullGroup: string | null;
  /** Blocks light but is lit by its neighbours when drawn (slabs, stairs). */
  neighborLight: boolean;
  /** -1 not a fluid; 0 source; 1..7 flowing (weaker); 8 falling. */
  fluidLevel: number;
  shape: Shape;
  /** Shape parameters: slab/stair half, door half/open/hinge, bed part. */
  half: 'bottom' | 'top' | 'lower' | 'upper' | 'foot' | 'head' | null;
  open: boolean;
  hinge: 'l' | 'r' | null;
  /** Block that two slabs of this kind combine into. */
  fullBlock: string | null;
  /** Per-box texture overrides for models, [E, W, U, D, S, N] names or null (lantern chain, potted cactus). */
  modelFaces: (string[] | null)[] | null;
  /** A small cross-shaped plant drawn inside the model (flower pots). */
  cross: { tex: string; lo: number; hi: number; y0: number; y1: number } | null;
}

const defs: BlockDef[] = [];
const byKey = new Map<string, BlockDef>();
/** Definitions by id (ids 249-255 have none). */
const byId: (BlockDef | undefined)[] = new Array(BLOCK_LIMIT);
let nextId = 0;
/** New blocks from here on get ids from `id` up (1.10: leaves 249-255 free, 255 = UNLOADED). */
function startIdsAt(id: number): void {
  if (id < nextId) throw new Error('block ids must only grow');
  nextId = id;
}
const FULL: BlockDef['selection'] = [0, 0, 0, 1, 1, 1];

type Opts = Partial<Omit<BlockDef, 'id' | 'key' | 'name' | 'faces'>> & {
  tex?: string;              // same texture on every face
  top?: string; bottom?: string; side?: string; front?: string;
};

function faceLayers(o: Opts, facing: Facing | null): number[] {
  const all = o.tex ?? o.side ?? 'missing';
  const side = o.side ?? all;
  const top = o.top ?? all;
  const bottom = o.bottom ?? top;
  const f = [side, side, top, bottom, side, side];
  if (o.front) {
    // front texture points in the facing direction
    const idx = facing === 'e' ? 0 : facing === 'w' ? 1 : facing === 's' ? 4 : 5;
    f[idx] = o.front;
  }
  return f.map(textureLayer);
}

function unionBox(m: number[]): BlockDef['selection'] {
  const b: BlockDef['selection'] = [1, 1, 1, 0, 0, 0];
  for (let i = 0; i < m.length; i += 6) {
    for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], m[i + k] / 16); b[k + 3] = Math.max(b[k + 3], m[i + k + 3] / 16); }
  }
  return b;
}

function reg(key: string, name: string, o: Opts): BlockDef {
  const id = nextId++;
  if (id >= BLOCK_LIMIT) throw new Error('too many blocks');
  if (id === 255) throw new Error('id 255 is UNLOADED');
  const def: BlockDef = {
    id, key, name,
    render: o.render ?? RENDER_CUBE,
    opaque: o.opaque ?? true,
    solid: o.solid ?? true,
    cutout: o.cutout ?? false,
    liquid: o.liquid ?? false,
    cullSame: o.cullSame ?? false,
    replaceable: o.replaceable ?? false,
    lightOpacity: o.lightOpacity ?? ((o.opaque ?? true) ? 15 : 0),
    lightEmission: o.lightEmission ?? 0,
    hardness: o.hardness ?? 1,
    tool: o.tool ?? null,
    requiresTool: o.requiresTool ?? false,
    minTier: o.minTier ?? 0,
    faces: faceLayers(o, o.facing ?? null),
    drops: o.drops ?? [{ item: key, min: 1, max: 1 }],
    item: o.item === undefined ? key : o.item,
    sound: o.sound ?? 'stone',
    selection: o.selection ?? FULL,
    interact: o.interact ?? null,
    facing: o.facing ?? null,
    variantOf: o.variantOf ?? null,
    xp: o.xp ?? [0, 0],
    model: o.model ?? null,
    collision: o.collision !== undefined ? o.collision : (o.model ?? null),
    topRot: o.topRot ?? 0,
    cullGroup: o.cullGroup ?? null,
    neighborLight: o.neighborLight ?? false,
    fluidLevel: o.fluidLevel ?? -1,
    shape: o.shape ?? null,
    half: o.half ?? null,
    open: o.open ?? false,
    hinge: o.hinge ?? null,
    fullBlock: o.fullBlock ?? null,
    modelFaces: o.modelFaces ?? null,
    cross: o.cross ?? null,
  };
  if (def.model && !o.selection) def.selection = unionBox(def.model);
  defs.push(def);
  byId[id] = def;
  byKey.set(key, def);
  return def;
}

// ---- registry (order defines numeric ids; never reorder once worlds are saved) ----
export const AIR = reg('air', 'Air', {
  render: RENDER_NONE, opaque: false, solid: false, replaceable: true, lightOpacity: 0,
  hardness: 0, drops: [], item: null,
}).id;
export const GRASS = reg('grass', 'Grass Block', {
  top: 'grass_top', side: 'grass_side', bottom: 'dirt', hardness: 0.6, tool: 'shovel',
  drops: [{ item: 'dirt', min: 1, max: 1 }], sound: 'grass',
}).id;
export const DIRT = reg('dirt', 'Dirt', { tex: 'dirt', hardness: 0.5, tool: 'shovel', sound: 'gravel' }).id;
export const STONE = reg('stone', 'Stone', {
  tex: 'stone', hardness: 1.5, tool: 'pickaxe', requiresTool: true,
  drops: [{ item: 'cobblestone', min: 1, max: 1 }],
}).id;
export const SAND = reg('sand', 'Sand', { tex: 'sand', hardness: 0.5, tool: 'shovel', sound: 'sand' }).id;
export const GRAVEL = reg('gravel', 'Gravel', {
  tex: 'gravel', hardness: 0.6, tool: 'shovel', sound: 'gravel',
  drops: [{ item: 'gravel', min: 1, max: 1, chance: 0.9 }, { item: 'flint', min: 1, max: 1, chance: 0.1 }],
}).id;
export const WATER = reg('water', 'Water', {
  render: RENDER_LIQUID, opaque: false, solid: false, liquid: true, replaceable: true, fluidLevel: 0,
  lightOpacity: 2, hardness: -1, drops: [], item: null, tex: 'water_0', selection: [0, 0, 0, 0, 0, 0],
}).id;
export const LOG = reg('log', 'Oak Log', {
  side: 'log_side', top: 'log_top', hardness: 2, tool: 'axe', sound: 'wood',
}).id;
export const LEAVES = reg('leaves', 'Oak Leaves', {
  tex: 'leaves', opaque: false, cutout: true, lightOpacity: 1, hardness: 0.2, tool: null,
  drops: [{ item: 'sapling_oak', min: 1, max: 1, chance: 0.08 }, { item: 'apple', min: 1, max: 1, chance: 0.05 }, { item: 'stick', min: 1, max: 2, chance: 0.04 }],
  sound: 'grass',
}).id;
export const COAL_ORE = reg('coal_ore', 'Coal Ore', {
  tex: 'coal_ore', hardness: 3, tool: 'pickaxe', requiresTool: true,
  drops: [{ item: 'coal', min: 1, max: 1 }], xp: [0, 2],
}).id;
export const IRON_ORE = reg('iron_ore', 'Iron Ore', {
  tex: 'iron_ore', hardness: 3, tool: 'pickaxe', requiresTool: true, minTier: 1,
  drops: [{ item: 'raw_iron', min: 1, max: 1 }], xp: [0, 1],
}).id;
export const PLANKS = reg('planks', 'Oak Planks', { tex: 'planks', hardness: 2, tool: 'axe', sound: 'wood' }).id;
export const COBBLESTONE = reg('cobblestone', 'Cobblestone', {
  tex: 'cobblestone', hardness: 2, tool: 'pickaxe', requiresTool: true,
}).id;
export const MOSSY_COBBLESTONE = reg('mossy_cobblestone', 'Mossy Cobblestone', {
  tex: 'mossy_cobblestone', hardness: 2, tool: 'pickaxe', requiresTool: true,
}).id;
export const BEDROCK = reg('bedrock', 'Bedrock', { tex: 'bedrock', hardness: -1, drops: [] }).id;
export const CRAFTING_TABLE = reg('crafting_table', 'Crafting Table', {
  top: 'crafting_table_top', bottom: 'planks', side: 'crafting_table_side', front: 'crafting_table_front',
  facing: 's', hardness: 2.5, tool: 'axe', sound: 'wood', interact: 'crafting',
}).id;
export const GLASS = reg('glass', 'Glass', {
  tex: 'glass', opaque: false, cutout: true, cullSame: true, lightOpacity: 0, hardness: 0.3,
  drops: [], sound: 'glass',
}).id;
export const TALL_GRASS = reg('tall_grass', 'Tall Grass', {
  render: RENDER_CROSS, tex: 'tall_grass', opaque: false, solid: false, cutout: true, replaceable: true,
  lightOpacity: 0, hardness: 0, drops: [{ item: 'wheat_seeds', min: 1, max: 1, chance: 0.125 }, { item: 'pumpkin_seeds', min: 1, max: 1, chance: 0.02 }, { item: 'melon_seeds', min: 1, max: 1, chance: 0.02 }, { item: 'berry_bush', min: 1, max: 1, chance: 0.02 }], sound: 'grass', item: 'tall_grass',
  selection: [0.1, 0, 0.1, 0.9, 0.8, 0.9],
}).id;
export const FLOWER_RED = reg('flower_red', 'Ember Poppy', {
  render: RENDER_CROSS, tex: 'flower_red', opaque: false, solid: false, cutout: true,
  lightOpacity: 0, hardness: 0, sound: 'grass', selection: [0.3, 0, 0.3, 0.7, 0.65, 0.7],
}).id;
export const FLOWER_YELLOW = reg('flower_yellow', 'Sunbell', {
  render: RENDER_CROSS, tex: 'flower_yellow', opaque: false, solid: false, cutout: true,
  lightOpacity: 0, hardness: 0, sound: 'grass', selection: [0.3, 0, 0.3, 0.7, 0.6, 0.7],
}).id;
export const BRICKS = reg('bricks', 'Bricks', { tex: 'bricks', hardness: 2, tool: 'pickaxe', requiresTool: true }).id;
export const STONE_BRICKS = reg('stone_bricks', 'Stone Bricks', {
  tex: 'stone_bricks', hardness: 1.5, tool: 'pickaxe', requiresTool: true,
}).id;
export const WOOL = reg('wool', 'White Wool', { tex: 'wool', hardness: 0.8, sound: 'wool' }).id;
export const TORCH = reg('torch', 'Torch', {
  render: RENDER_TORCH, tex: 'torch', opaque: false, solid: false, cutout: true, lightOpacity: 0,
  lightEmission: 14, hardness: 0, sound: 'wood', selection: [0.4, 0, 0.4, 0.6, 0.625, 0.6],
}).id;
export const SANDSTONE = reg('sandstone', 'Sandstone', {
  side: 'sandstone_side', top: 'sandstone_top', bottom: 'sandstone_bottom', hardness: 0.8,
  tool: 'pickaxe', requiresTool: true,
}).id;
export const SNOW = reg('snow', 'Snow Block', { tex: 'snow', hardness: 0.2, tool: 'shovel', sound: 'snow', drops: [{ item: 'snowball', min: 4, max: 4 }], item: 'snow' }).id;
export const SNOWY_GRASS = reg('snowy_grass', 'Snowy Grass Block', {
  top: 'snow', side: 'grass_side_snow', bottom: 'dirt', hardness: 0.6, tool: 'shovel',
  drops: [{ item: 'dirt', min: 1, max: 1 }], sound: 'snow', item: 'snowy_grass',
}).id;
export const LUMEN = reg('lumen', 'Lumen Block', {
  tex: 'lumen', lightEmission: 15, hardness: 0.3, sound: 'glass',
}).id;

// Orientable functional blocks: one id per facing so the voxel data stays a plain Uint8Array.
const FACINGS: Facing[] = ['n', 'e', 's', 'w'];
function orientable(key: string, name: string, o: Opts): number[] {
  return FACINGS.map((f) => reg(`${key}:${f}`, name, { ...o, facing: f, variantOf: key, item: o.item ?? key }).id);
}
export const FURNACE = orientable('furnace', 'Furnace', {
  front: 'furnace_front', side: 'furnace_side', top: 'furnace_top', hardness: 3.5, tool: 'pickaxe',
  requiresTool: true, interact: 'furnace', drops: [{ item: 'furnace', min: 1, max: 1 }],
});
export const FURNACE_LIT = orientable('furnace_lit', 'Furnace', {
  front: 'furnace_front_lit', side: 'furnace_side', top: 'furnace_top', hardness: 3.5, tool: 'pickaxe',
  requiresTool: true, interact: 'furnace', lightEmission: 13, drops: [{ item: 'furnace', min: 1, max: 1 }],
  item: 'furnace',
});
export const CHEST = orientable('chest', 'Chest', {
  front: 'chest_front', side: 'chest_side', top: 'chest_top', hardness: 2.5, tool: 'axe', sound: 'wood',
  interact: 'chest', drops: [{ item: 'chest', min: 1, max: 1 }],
});

// ======================================================================
// Version 1.1 blocks. Appended only (ids of existing blocks never change).
// ======================================================================

// ---- helpers for oriented box models (canonical models face north, -Z)
export const FACING_VEC: Record<Facing, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
export const OPPOSITE: Record<Facing, Facing> = { n: 's', s: 'n', e: 'w', w: 'e' };
export const LEFT_OF: Record<Facing, Facing> = { n: 'w', e: 'n', s: 'e', w: 's' };
export const RIGHT_OF: Record<Facing, Facing> = { n: 'e', e: 's', s: 'w', w: 'n' };
const TURNS: Record<Facing, number> = { n: 0, e: 1, s: 2, w: 3 };

/** Rotates a point (1/16 units) about the block centre by quarter turns (clockwise seen from above). */
function rotXZ(x: number, z: number, turns: number): [number, number] {
  switch (turns & 3) {
    case 1: return [16 - z, x];
    case 2: return [16 - x, 16 - z];
    case 3: return [z, 16 - x];
    default: return [x, z];
  }
}

export function rotateBoxes(m: number[], f: Facing): number[] {
  const t = TURNS[f];
  const out: number[] = [];
  for (let i = 0; i < m.length; i += 6) {
    const [ax, az] = rotXZ(m[i], m[i + 2], t);
    const [bx, bz] = rotXZ(m[i + 3], m[i + 5], t);
    out.push(Math.min(ax, bx), m[i + 1], Math.min(az, bz), Math.max(ax, bx), m[i + 4], Math.max(az, bz));
  }
  return out;
}

// ---- flowing water: levels 1..7 spread sideways, level 8 falls
export const WATER_FLOW: number[] = [WATER];
for (let l = 1; l <= 7; l++) {
  WATER_FLOW.push(reg(`water_flow_${l}`, 'Water', {
    render: RENDER_LIQUID, opaque: false, solid: false, liquid: true, replaceable: true, fluidLevel: l,
    lightOpacity: 2, hardness: -1, drops: [], item: null, tex: 'water_0', selection: [0, 0, 0, 0, 0, 0],
  }).id);
}
export const WATER_FALLING = reg('water_falling', 'Water', {
  render: RENDER_LIQUID, opaque: false, solid: false, liquid: true, replaceable: true, fluidLevel: 8,
  lightOpacity: 2, hardness: -1, drops: [], item: null, tex: 'water_0', selection: [0, 0, 0, 0, 0, 0],
}).id;

// ---- wall torches: facing = direction the flame leans (away from the wall)
const WALL_TORCH_SEL = [5.5, 3, 11, 10.5, 13.5, 16];
export const WALL_TORCH: Record<Facing, number> = { n: 0, e: 0, s: 0, w: 0 };
for (const f of FACINGS) {
  WALL_TORCH[f] = reg(`wall_torch:${f}`, 'Torch', {
    render: RENDER_WALL_TORCH, tex: 'torch', opaque: false, solid: false, cutout: true, lightOpacity: 0,
    lightEmission: 14, hardness: 0, sound: 'wood', facing: f, variantOf: 'wall_torch', item: 'torch', shape: 'wall_torch',
    drops: [{ item: 'torch', min: 1, max: 1 }],
    selection: unionBox(rotateBoxes(WALL_TORCH_SEL, f)),
  }).id;
}

// ---- slabs and stairs
interface Material { key: string; name: string; o: Opts }
const MATERIALS: Material[] = [
  { key: 'oak', name: 'Oak', o: { tex: 'planks', hardness: 2, tool: 'axe', sound: 'wood' } },
  { key: 'cobblestone', name: 'Cobblestone', o: { tex: 'cobblestone', hardness: 2, tool: 'pickaxe', requiresTool: true } },
  { key: 'stone', name: 'Stone', o: { tex: 'stone', hardness: 1.5, tool: 'pickaxe', requiresTool: true } },
  { key: 'stone_brick', name: 'Stone Brick', o: { tex: 'stone_bricks', hardness: 1.5, tool: 'pickaxe', requiresTool: true } },
  { key: 'sandstone', name: 'Sandstone', o: { side: 'sandstone_side', top: 'sandstone_top', bottom: 'sandstone_bottom', hardness: 0.8, tool: 'pickaxe', requiresTool: true } },
  { key: 'brick', name: 'Brick', o: { tex: 'bricks', hardness: 2, tool: 'pickaxe', requiresTool: true } },
];
const FULL_OF: Record<string, string> = { oak: 'planks', cobblestone: 'cobblestone', stone: 'stone', stone_brick: 'stone_bricks', sandstone: 'sandstone', brick: 'bricks' };
export const SLABS: Record<string, { bottom: number; top: number }> = {};
for (const m of MATERIALS) {
  const item = `${m.key}_slab`;
  const common: Opts = {
    ...m.o, render: RENDER_MODEL, opaque: false, lightOpacity: 15, neighborLight: true, shape: 'slab',
    variantOf: item, item, drops: [{ item, min: 1, max: 1 }], cullGroup: item, fullBlock: FULL_OF[m.key],
  };
  SLABS[item] = {
    bottom: reg(`${item}:bottom`, `${m.name} Slab`, { ...common, half: 'bottom', model: [0, 0, 0, 16, 8, 16] }).id,
    top: reg(`${item}:top`, `${m.name} Slab`, { ...common, half: 'top', model: [0, 8, 0, 16, 16, 16] }).id,
  };
}
export const STAIRS: Record<string, Record<string, number>> = {};
for (const m of MATERIALS) {
  if (m.key === 'stone') continue;
  const item = `${m.key}_stairs`;
  STAIRS[item] = {};
  for (const f of FACINGS) {
    for (const half of ['bottom', 'top'] as const) {
      // canonical (north): a full-width half slab plus the raised back half on the north side
      const canon = half === 'bottom' ? [0, 0, 0, 16, 8, 16, 0, 8, 0, 16, 16, 8] : [0, 8, 0, 16, 16, 16, 0, 0, 0, 16, 8, 8];
      STAIRS[item][`${f}:${half}`] = reg(`${item}:${f}:${half}`, `${m.name} Stairs`, {
        ...m.o, render: RENDER_MODEL, opaque: false, lightOpacity: 15, neighborLight: true, shape: 'stairs',
        facing: f, half, variantOf: item, item, drops: [{ item, min: 1, max: 1 }],
        model: rotateBoxes(canon, f), selection: [0, 0, 0, 1, 1, 1],
      }).id;
    }
  }
}

// ---- doors: facing = direction the player looked when placing; hinge on the player's left or right
const PANEL: Record<Facing, number[]> = {
  n: [0, 0, 0, 16, 16, 3], s: [0, 0, 13, 16, 16, 16], w: [0, 0, 0, 3, 16, 16], e: [13, 0, 0, 16, 16, 16],
};
export const DOORS: Record<string, number> = {};
for (const half of ['lower', 'upper'] as const) {
  for (const f of FACINGS) {
    for (const open of [false, true]) {
      for (const hinge of ['l', 'r'] as const) {
        const side: Facing = !open ? OPPOSITE[f] : hinge === 'l' ? LEFT_OF[f] : RIGHT_OF[f];
        const key = `oak_door:${half}:${f}:${open ? 'o' : 'c'}:${hinge}`;
        DOORS[key] = reg(key, 'Oak Door', {
          tex: half === 'lower' ? 'door_lower' : 'door_upper', render: RENDER_MODEL, opaque: false, cutout: true,
          lightOpacity: 0, hardness: 3, tool: 'axe', sound: 'wood', shape: 'door', facing: f, half, open, hinge,
          variantOf: 'oak_door', item: 'oak_door', interact: 'door',
          drops: half === 'lower' ? [{ item: 'oak_door', min: 1, max: 1 }] : [], model: PANEL[side],
        }).id;
      }
    }
  }
}
export function doorId(half: 'lower' | 'upper', f: Facing, open: boolean, hinge: 'l' | 'r', kind = 'oak_door'): number {
  return DOORS[`${kind}:${half}:${f}:${open ? 'o' : 'c'}:${hinge}`];
}

// ---- beds: facing = direction from the foot to the head
const BED_ROT: Record<Facing, number> = { n: 0, e: 1, s: 2, w: 3 };
export const BEDS: Record<string, number> = {};
for (const part of ['foot', 'head'] as const) {
  for (const f of FACINGS) {
    const legs = part === 'head' ? [0, 0, 0, 3, 3, 3, 13, 0, 0, 16, 3, 3] : [0, 0, 13, 3, 3, 16, 13, 0, 13, 16, 3, 16];
    const canon = [0, 3, 0, 16, 9, 16, ...legs];
    const o: Opts = {
      top: part === 'head' ? 'bed_top_head' : 'bed_top_foot', bottom: 'planks', side: part === 'head' ? 'bed_side_head' : 'bed_side_foot',
      render: RENDER_MODEL, opaque: false, lightOpacity: 0, hardness: 0.2, sound: 'wool', shape: 'bed', half: part, facing: f,
      variantOf: 'bed', item: 'bed', interact: 'bed', drops: part === 'foot' ? [{ item: 'bed', min: 1, max: 1 }] : [],
      model: rotateBoxes(canon, f), collision: [0, 0, 0, 16, 9, 16], topRot: BED_ROT[f], cullGroup: `bed:${f}`,
    };
    const key = `bed:${part}:${f}`;
    const def = reg(key, 'Bed', o);
    // the outer end of each half shows the headboard / footboard
    const endFace = FACE_OF[part === 'head' ? f : OPPOSITE[f]];
    def.faces[endFace] = textureLayer(part === 'head' ? 'bed_end_head' : 'bed_end_foot');
    BEDS[key] = def.id;
  }
}
export function bedId(part: 'foot' | 'head', f: Facing): number {
  return BEDS[`bed:${part}:${f}`];
}

// ---- natural blocks for the new biomes
export const BIRCH_LOG = reg('birch_log', 'Birch Log', { side: 'birch_log_side', top: 'birch_log_top', hardness: 2, tool: 'axe', sound: 'wood' }).id;
export const BIRCH_LEAVES = reg('birch_leaves', 'Birch Leaves', {
  tex: 'birch_leaves', opaque: false, cutout: true, lightOpacity: 1, hardness: 0.2, sound: 'grass',
  drops: [{ item: 'sapling_birch', min: 1, max: 1, chance: 0.08 }, { item: 'stick', min: 1, max: 2, chance: 0.04 }],
}).id;
export const SPRUCE_LOG = reg('spruce_log', 'Spruce Log', { side: 'spruce_log_side', top: 'spruce_log_top', hardness: 2, tool: 'axe', sound: 'wood' }).id;
export const SPRUCE_LEAVES = reg('spruce_leaves', 'Spruce Needles', {
  tex: 'spruce_leaves', opaque: false, cutout: true, lightOpacity: 1, hardness: 0.2, sound: 'grass',
  drops: [{ item: 'sapling_spruce', min: 1, max: 1, chance: 0.08 }, { item: 'stick', min: 1, max: 2, chance: 0.05 }],
}).id;
export const RED_SAND = reg('red_sand', 'Red Sand', { tex: 'red_sand', hardness: 0.5, tool: 'shovel', sound: 'sand' }).id;
export const TERRACOTTA = [
  reg('terracotta', 'Terracotta', { tex: 'terracotta', hardness: 1.25, tool: 'pickaxe', requiresTool: true }).id,
  reg('orange_terracotta', 'Orange Terracotta', { tex: 'terracotta_orange', hardness: 1.25, tool: 'pickaxe', requiresTool: true }).id,
  reg('yellow_terracotta', 'Yellow Terracotta', { tex: 'terracotta_yellow', hardness: 1.25, tool: 'pickaxe', requiresTool: true }).id,
  reg('brown_terracotta', 'Brown Terracotta', { tex: 'terracotta_brown', hardness: 1.25, tool: 'pickaxe', requiresTool: true }).id,
  reg('white_terracotta', 'Pale Terracotta', { tex: 'terracotta_white', hardness: 1.25, tool: 'pickaxe', requiresTool: true }).id,
];
export const CACTUS = reg('cactus', 'Cactus', {
  side: 'cactus_side', top: 'cactus_top', bottom: 'cactus_bottom', render: RENDER_MODEL, opaque: false, cutout: true,
  lightOpacity: 0, hardness: 0.4, sound: 'wool', model: [1, 0, 1, 15, 16, 15], collision: [1, 0, 1, 15, 15, 15],
}).id;
export const DEAD_BUSH = reg('dead_bush', 'Dry Shrub', {
  render: RENDER_CROSS, tex: 'dead_bush', opaque: false, solid: false, cutout: true, replaceable: true,
  lightOpacity: 0, hardness: 0, sound: 'grass', drops: [{ item: 'stick', min: 0, max: 2 }],
  selection: [0.15, 0, 0.15, 0.85, 0.8, 0.85],
}).id;

// ---- runes (enchanting)
export const RUNE_ORE = reg('rune_ore', 'Rune Ore', {
  tex: 'rune_ore', hardness: 3, tool: 'pickaxe', requiresTool: true, minTier: 1,
  drops: [{ item: 'rune_shard', min: 1, max: 3 }], xp: [2, 5], lightEmission: 3,
}).id;
export const RUNE_TABLE = reg('rune_table', 'Rune Table', {
  top: 'rune_table_top', side: 'rune_table_side', bottom: 'rune_table_bottom', render: RENDER_MODEL, opaque: false,
  lightOpacity: 0, lightEmission: 7, hardness: 5, tool: 'pickaxe', requiresTool: true, interact: 'runes',
  model: [0, 0, 0, 16, 12, 16],
}).id;

// ======================================================================
// Version 1.2 blocks: farming and villages. Appended only.
// ======================================================================
export type CropKind = 'wheat' | 'carrots';
export const FARMLAND = reg('farmland', 'Farmland', {
  top: 'farmland_dry', side: 'dirt', bottom: 'dirt', hardness: 0.6, tool: 'shovel', sound: 'gravel',
  drops: [{ item: 'dirt', min: 1, max: 1 }], item: 'dirt',
}).id;
export const FARMLAND_MOIST = reg('farmland_moist', 'Farmland', {
  top: 'farmland_moist', side: 'dirt', bottom: 'dirt', hardness: 0.6, tool: 'shovel', sound: 'gravel',
  drops: [{ item: 'dirt', min: 1, max: 1 }], item: 'dirt',
}).id;
/** Crop ids by stage. Wheat has 8 stages (0..7), carrots 4 (0..3). */
export const WHEAT: number[] = [];
for (let s = 0; s < 8; s++) {
  WHEAT.push(reg(`wheat:${s}`, 'Wheat Crops', {
    render: RENDER_CROSS, tex: `wheat_${s}`, opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0,
    sound: 'grass', item: 'wheat_seeds', variantOf: 'wheat',
    drops: s === 7 ? [{ item: 'wheat', min: 1, max: 1 }, { item: 'wheat_seeds', min: 1, max: 3 }] : [{ item: 'wheat_seeds', min: 1, max: 1 }],
    selection: [0, 0, 0, 1, Math.max(2, (s + 1) * 2) / 16, 1],
  }).id);
}
export const CARROTS: number[] = [];
for (let s = 0; s < 4; s++) {
  CARROTS.push(reg(`carrots:${s}`, 'Carrots', {
    render: RENDER_CROSS, tex: `carrots_${s}`, opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0,
    sound: 'grass', item: 'carrot', variantOf: 'carrots',
    drops: s === 3 ? [{ item: 'carrot', min: 2, max: 4 }] : [{ item: 'carrot', min: 1, max: 1 }],
    selection: [0, 0, 0, 1, (s + 1) * 3 / 16, 1],
  }).id);
}
export const PATH = reg('path', 'Village Path', {
  top: 'path_top', side: 'path_side', bottom: 'dirt', hardness: 0.65, tool: 'shovel', sound: 'gravel',
  drops: [{ item: 'dirt', min: 1, max: 1 }],
}).id;
export const HAY_BALE = reg('hay_bale', 'Hay Bale', { top: 'hay_top', side: 'hay_side', hardness: 0.5, sound: 'grass' }).id;

// ---- villager workstations (each one gives a villager its job)
export type Profession = 'farmer' | 'smith' | 'mason' | 'scribe' | 'fletcher' | 'mapmaker';
/** (The Mapmaker, 1.8, is added with its Map Table further down.) */
export const PROFESSIONS: Profession[] = ['farmer', 'smith', 'mason', 'scribe', 'fletcher'];
export const GRAIN_BIN = reg('grain_bin', 'Grain Bin', {
  top: 'grain_bin_top', side: 'grain_bin_side', bottom: 'planks', hardness: 2, tool: 'axe', sound: 'wood',
}).id;
export const FORGE = reg('forge', 'Forge', {
  top: 'forge_top', side: 'forge_side', bottom: 'cobblestone', hardness: 3.5, tool: 'pickaxe', requiresTool: true, lightEmission: 8,
}).id;
export const MASON_BENCH = reg('mason_bench', "Mason's Bench", {
  top: 'mason_top', side: 'mason_side', bottom: 'stone', hardness: 2.5, tool: 'pickaxe', requiresTool: true,
}).id;
export const SCRIBE_DESK = reg('scribe_desk', "Scribe's Desk", {
  top: 'scribe_top', side: 'scribe_side', bottom: 'planks', hardness: 2.5, tool: 'axe', sound: 'wood',
}).id;
export const FLETCHING_BENCH = reg('fletching_bench', 'Fletching Bench', {
  top: 'fletch_top', side: 'fletch_side', bottom: 'planks', hardness: 2.5, tool: 'axe', sound: 'wood',
}).id;
export const WORKSTATION = {
  farmer: GRAIN_BIN, smith: FORGE, mason: MASON_BENCH, scribe: SCRIBE_DESK, fletcher: FLETCHING_BENCH,
} as Record<Profession, number>;
export function professionOfBlock(id: number): Profession | null {
  for (const p of PROFESSIONS) if (WORKSTATION[p] === id) return p;
  return null;
}

// ======================================================================
// Version 1.4 blocks: decoration. Appended only.
// ======================================================================
const WOOD: Opts = { hardness: 2, tool: 'axe', sound: 'wood' };

// ---- fences and glass panes connect to their neighbours; the arms are worked out
// from the surrounding cells wherever the shape is needed (mesher, physics, raycast).
export const OAK_FENCE = reg('oak_fence', 'Oak Fence', {
  ...WOOD, tex: 'planks', render: RENDER_MODEL, opaque: false, lightOpacity: 0, shape: 'fence',
  model: [6, 0, 6, 10, 16, 10], collision: [6, 0, 6, 10, 24, 10], cullGroup: 'oak_fence',
}).id;

// ---- fence gates: facing = direction the player looked when placing; opening swings the
// two leaves away from whoever opens it. Closed gates are as tall as a fence to jump.
const GATE_CLOSED = [0, 5, 7, 2, 16, 9, 14, 5, 7, 16, 16, 9, 2, 12, 7, 14, 15, 9, 2, 6, 7, 14, 9, 9, 6, 9, 7, 10, 12, 9];
const GATE_OPEN = [0, 5, 7, 2, 16, 9, 14, 5, 7, 16, 16, 9,
  0, 12, 1, 2, 15, 7, 0, 6, 1, 2, 9, 7, 0, 9, 1, 2, 12, 3,
  14, 12, 1, 16, 15, 7, 14, 6, 1, 16, 9, 7, 14, 9, 1, 16, 12, 3];
export const GATES: Record<string, number> = {};
for (const f of FACINGS) {
  for (const open of [false, true]) {
    const key = `oak_fence_gate:${f}:${open ? 'o' : 'c'}`;
    GATES[key] = reg(key, 'Oak Fence Gate', {
      ...WOOD, tex: 'planks', render: RENDER_MODEL, opaque: false, lightOpacity: 0, shape: 'gate', facing: f, open,
      solid: !open, variantOf: 'oak_fence_gate', item: 'oak_fence_gate', interact: 'gate',
      drops: [{ item: 'oak_fence_gate', min: 1, max: 1 }],
      model: rotateBoxes(open ? GATE_OPEN : GATE_CLOSED, f), collision: open ? null : rotateBoxes([0, 0, 6, 16, 24, 10], f),
      selection: unionBox(rotateBoxes([0, 0, 6, 16, 16, 10], f)),
    }).id;
  }
}
export function gateId(f: Facing, open: boolean): number {
  return GATES[`oak_fence_gate:${f}:${open ? 'o' : 'c'}`];
}

// ---- ladders: facing = the side you climb on (the wall is behind, like wall torches)
export const LADDERS: Record<Facing, number> = { n: 0, e: 0, s: 0, w: 0 };
for (const f of FACINGS) {
  LADDERS[f] = reg(`ladder:${f}`, 'Ladder', {
    tex: 'ladder', render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, hardness: 0.4, tool: 'axe', sound: 'wood',
    shape: 'ladder', facing: f, variantOf: 'ladder', item: 'ladder', drops: [{ item: 'ladder', min: 1, max: 1 }],
    model: rotateBoxes([0, 0, 15, 16, 16, 16], f), collision: rotateBoxes([0, 0, 13, 16, 16, 16], f), cullGroup: 'ladder',
  }).id;
}

// ---- trapdoors: `facing` is the hinge side; open ones stand up against it
export const TRAPDOORS: Record<string, number> = {};
for (const f of FACINGS) {
  for (const half of ['bottom', 'top'] as const) {
    for (const open of [false, true]) {
      const key = `oak_trapdoor:${f}:${half}:${open ? 'o' : 'c'}`;
      const model = open ? PANEL[f] : half === 'bottom' ? [0, 0, 0, 16, 3, 16] : [0, 13, 0, 16, 16, 16];
      TRAPDOORS[key] = reg(key, 'Oak Trapdoor', {
        ...WOOD, hardness: 3, tex: 'trapdoor', render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, shape: 'trapdoor',
        facing: f, half, open, variantOf: 'oak_trapdoor', item: 'oak_trapdoor', interact: 'trapdoor',
        drops: [{ item: 'oak_trapdoor', min: 1, max: 1 }], model,
      }).id;
    }
  }
}
export function trapdoorId(f: Facing, half: 'bottom' | 'top', open: boolean): number {
  return TRAPDOORS[`oak_trapdoor:${f}:${half}:${open ? 'o' : 'c'}`];
}

export const GLASS_PANE = reg('glass_pane', 'Glass Pane', {
  tex: 'glass', render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, hardness: 0.3, sound: 'glass', drops: [],
  shape: 'pane', model: [7, 0, 7, 9, 16, 9], cullGroup: 'glass_pane',
}).id;

// ---- coloured wool (white wool is the original 'wool' block)
export const WOOLS: Record<DyeColor, number> = { white: WOOL } as Record<DyeColor, number>;
for (const c of DYE_COLORS) {
  if (c === 'white') continue;
  WOOLS[c] = reg(woolKey(c), `${DYE_NAMES[c]} Wool`, { tex: `wool_${c}`, hardness: 0.8, sound: 'wool' }).id;
}

// ---- two more wild flowers (dye sources)
export const FLOWER_BLUE = reg('flower_blue', 'Skybell', {
  render: RENDER_CROSS, tex: 'flower_blue', opaque: false, solid: false, cutout: true,
  lightOpacity: 0, hardness: 0, sound: 'grass', selection: [0.2, 0, 0.2, 0.8, 0.75, 0.8],
}).id;
export const FLOWER_WHITE = reg('flower_white', 'Moon Daisy', {
  render: RENDER_CROSS, tex: 'flower_white', opaque: false, solid: false, cutout: true,
  lightOpacity: 0, hardness: 0, sound: 'grass', selection: [0.25, 0, 0.25, 0.75, 0.65, 0.75],
}).id;

// ---- signs: the board and its text are drawn by the sign renderer from the block entity
const SIGN: Opts = {
  ...WOOD, hardness: 1, tex: 'planks', render: RENDER_MODEL, opaque: false, solid: false, lightOpacity: 0,
  item: 'sign', interact: 'sign', drops: [{ item: 'sign', min: 1, max: 1 }],
};
export const SIGN_STANDING = reg('sign', 'Oak Sign', { ...SIGN, shape: 'sign', selection: [0.25, 0, 0.25, 0.75, 1, 0.75] }).id;
export const WALL_SIGNS: Record<Facing, number> = { n: 0, e: 0, s: 0, w: 0 };
for (const f of FACINGS) {
  WALL_SIGNS[f] = reg(`wall_sign:${f}`, 'Oak Sign', {
    ...SIGN, shape: 'wall_sign', facing: f, variantOf: 'wall_sign', selection: unionBox(rotateBoxes([0, 4, 14, 16, 12, 16], f)),
  }).id;
}

// ---- lanterns: standing, or hanging from the block above on a short chain
const LANTERN: Opts = {
  top: 'lantern_top', bottom: 'lantern_top', render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, lightEmission: 15,
  hardness: 1, tool: 'pickaxe', sound: 'stone', shape: 'lantern', variantOf: 'lantern', item: 'lantern', drops: [{ item: 'lantern', min: 1, max: 1 }],
};
export const LANTERN_STANDING = reg('lantern', 'Lantern', { ...LANTERN, side: 'lantern_side', half: 'bottom', model: [5, 0, 5, 11, 7, 11, 6, 7, 6, 10, 9, 10] }).id;
const CHAIN_FACES = ['chain', 'chain', 'lantern_top', 'lantern_top', 'chain', 'chain'];
export const LANTERN_HANGING = reg('lantern:hanging', 'Lantern', {
  ...LANTERN, side: 'lantern_hang_side', half: 'top', model: [5, 2, 5, 11, 9, 11, 6, 9, 6, 10, 11, 10, 7, 11, 7, 9, 16, 9],
  collision: [5, 2, 5, 11, 11, 11], modelFaces: [null, null, CHAIN_FACES],
}).id;

// ---- flower pots: an empty pot, or one holding a flower, a cactus or a dry shrub
const POT_MODEL = [5, 0, 5, 11, 6, 11];
const POT: Opts = {
  side: 'flower_pot', top: 'flower_pot_top', bottom: 'flower_pot_top', render: RENDER_MODEL, opaque: false, cutout: true,
  lightOpacity: 0, hardness: 0, sound: 'stone', shape: 'pot', interact: 'pot', item: 'flower_pot', variantOf: 'flower_pot',
  model: POT_MODEL,
};
export const FLOWER_POT = reg('flower_pot', 'Flower Pot', { ...POT, drops: [{ item: 'flower_pot', min: 1, max: 1 }] }).id;
export const POT_PLANTS = ['flower_red', 'flower_yellow', 'flower_blue', 'flower_white', 'cactus', 'dead_bush'] as const;
export const POTTED: Record<string, number> = {};
for (const plant of POT_PLANTS) {
  const drops = [{ item: 'flower_pot', min: 1, max: 1 }, { item: plant, min: 1, max: 1 }];
  POTTED[plant] = reg(`flower_pot:${plant}`, 'Flower Pot', plant === 'cactus'
    ? { ...POT, drops, model: [...POT_MODEL, 6, 6, 6, 10, 15, 10], collision: POT_MODEL, modelFaces: [null, ['cactus_side', 'cactus_side', 'cactus_top', 'cactus_bottom', 'cactus_side', 'cactus_side']], selection: [5 / 16, 0, 5 / 16, 11 / 16, 15 / 16, 11 / 16] }
    : { ...POT, drops, collision: POT_MODEL, cross: { tex: plant, lo: 4, hi: 12, y0: 5, y1: 17 }, selection: [5 / 16, 0, 5 / 16, 11 / 16, 14 / 16, 11 / 16] }).id;
}
/** The plant item held by a potted-plant block, or null. */
export function potPlant(id: number): string | null {
  for (const p of POT_PLANTS) if (POTTED[p] === id) return p;
  return null;
}

// ======================================================================
// Version 1.7 blocks: lava and dungeons. Appended only.
// ======================================================================
// ---- lava: a source, flowing lava at levels 2, 4 and 6 (it spreads 3 blocks), and
// falling lava. It glows (light 15), flows slowly and burns what it touches.
const LAVA_OPTS: Opts = {
  render: RENDER_LIQUID, opaque: false, solid: false, liquid: true, replaceable: true, lightOpacity: 1,
  lightEmission: 15, hardness: -1, drops: [], item: null, tex: 'lava_0', selection: [0, 0, 0, 0, 0, 0],
};
export const LAVA = reg('lava', 'Lava', { ...LAVA_OPTS, fluidLevel: 0 }).id;
/** Lava ids by level: index 0 is the source; 2, 4 and 6 are flowing lava (other indices unused). */
export const LAVA_FLOW: number[] = [LAVA];
for (const l of [2, 4, 6]) LAVA_FLOW[l] = reg(`lava_flow_${l}`, 'Lava', { ...LAVA_OPTS, fluidLevel: l }).id;
export const LAVA_FALLING = reg('lava_falling', 'Lava', { ...LAVA_OPTS, fluidLevel: 8 }).id;
/** Cinderstone: water poured on a lava source. The hardest block to mine (needs an iron pickaxe). */
export const CINDERSTONE = reg('cinderstone', 'Cinderstone', {
  tex: 'cinderstone', hardness: 36, tool: 'pickaxe', requiresTool: true, minTier: 2,
}).id;
/** Monster Cage: the spawner at the heart of a dungeon. */
export const SPAWNER = reg('spawner', 'Monster Cage', {
  tex: 'spawner', opaque: false, cutout: true, lightOpacity: 1, hardness: 5, tool: 'pickaxe', requiresTool: true,
  drops: [], xp: [15, 43],
}).id;

// ======================================================================
// Version 1.8 blocks: village life. Appended only.
// ======================================================================
/**
 * Village Bell: a bronze bell hanging from a little wooden frame. Ringing it sends
 * the villagers indoors and shows up nearby monsters. Villagers gather round it at
 * midday. (New villages have one on the well; it can be crafted and put anywhere.)
 */
const BELL_WOOD = ['log_side', 'log_side', 'log_top', 'log_top', 'log_side', 'log_side'];
const BELL_BEAM = ['planks', 'planks', 'planks', 'planks', 'planks', 'planks'];
const BELL_IRON = ['bell_mount', 'bell_mount', 'bell_mount', 'bell_mount', 'bell_mount', 'bell_mount'];
export const BELL = reg('bell', 'Village Bell', {
  tex: 'bell', render: RENDER_MODEL, opaque: false, lightOpacity: 0, hardness: 3, tool: 'pickaxe', sound: 'stone',
  interact: 'bell',
  model: [1, 0, 6, 3, 16, 10, 13, 0, 6, 15, 16, 10, 3, 14, 7, 13, 16, 9, 7, 12, 7, 9, 14, 9, 5, 5, 5, 11, 12, 11, 4, 3, 4, 12, 5, 12],
  modelFaces: [BELL_WOOD, BELL_WOOD, BELL_BEAM, BELL_IRON, null, null],
  collision: [1, 0, 1, 15, 16, 15],
}).id;
/** Map Table: the Mapmaker's workstation. */
export const MAP_TABLE = reg('map_table', 'Map Table', {
  top: 'map_table_top', side: 'map_table_side', bottom: 'planks', hardness: 2.5, tool: 'axe', sound: 'wood',
}).id;
WORKSTATION.mapmaker = MAP_TABLE;
PROFESSIONS.push('mapmaker');

// ======================================================================
// Version 1.10 blocks. Ids start at 256: 0-248 are the 8-bit ids of
// Blockfell 1.0-1.9, 249-254 stay free and 255 is UNLOADED.
// ======================================================================
startIdsAt(256);
/** Cinderstone Bricks: Cinderstone cut into blocks (1.10). As tough as Cinderstone. */
export const CINDERSTONE_BRICKS = reg('cinderstone_bricks', 'Cinderstone Bricks', {
  tex: 'cinderstone_bricks', hardness: 36, tool: 'pickaxe', requiresTool: true, minTier: 2,
}).id;

// ======================================================================
// Version 2.0 blocks: the Cinderdeep. Appended only.
// ======================================================================
/** Ashrock: the dark, ember-warmed stone the Cinderdeep is made of. Crumbly: quick to dig (2.0.1: hardness 1.5 -> 0.6). */
export const ASHROCK = reg('ashrock', 'Ashrock', { tex: 'ashrock', hardness: 0.6, tool: 'pickaxe', requiresTool: true }).id;
/** Ash: soft grey dust on Cinderdeep floors. */
export const ASH = reg('ash', 'Ash', { tex: 'ash', hardness: 0.5, tool: 'shovel', sound: 'sand' }).id;
/** Ember Ore: Ashrock with glowing embers in it. Any pickaxe. */
export const EMBER_ORE = reg('ember_ore', 'Ember Ore', {
  tex: 'ember_ore', hardness: 3, tool: 'pickaxe', requiresTool: true, lightEmission: 5,
  drops: [{ item: 'ember', min: 1, max: 3 }], xp: [2, 5],
}).id;
/** Fire Opal Ore: rare, deep in the Cinderdeep near the lava sea. Needs an iron pickaxe. */
export const FIRE_OPAL_ORE = reg('fire_opal_ore', 'Fire Opal Ore', {
  tex: 'fire_opal_ore', hardness: 4, tool: 'pickaxe', requiresTool: true, minTier: 2, lightEmission: 3,
  drops: [{ item: 'fire_opal', min: 1, max: 1 }], xp: [4, 9],
}).id;
/** Glowcap: a softly glowing fungus on Cinderdeep floors. */
export const GLOWCAP = reg('glowcap', 'Glowcap', {
  render: RENDER_CROSS, tex: 'glowcap', opaque: false, solid: false, cutout: true, lightOpacity: 0, lightEmission: 10,
  hardness: 0, sound: 'grass', selection: [0.25, 0, 0.25, 0.75, 0.6, 0.75],
}).id;
/** Ashrock Bricks: cut Ashrock (Ember Shrines are built of it). */
export const ASHROCK_BRICKS = reg('ashrock_bricks', 'Ashrock Bricks', { tex: 'ashrock_bricks', hardness: 2, tool: 'pickaxe', requiresTool: true }).id;
/** Ember Lamp: embers sealed in glass; as bright as a Lumen block. */
export const EMBER_LAMP = reg('ember_lamp', 'Ember Lamp', { tex: 'ember_lamp', lightEmission: 15, hardness: 0.3, sound: 'glass' }).id;
/**
 * Deepgate: the glowing surface inside a lit ring of eight Cinderstone. Standing in
 * it carries you to the Cinderdeep and back. It can't be mined: break the ring.
 */
export const DEEPGATE = reg('deepgate', 'Deepgate', {
  render: RENDER_MODEL, tex: 'deepgate', opaque: false, solid: false, lightOpacity: 0, lightEmission: 11,
  hardness: -1, drops: [], item: null, model: [0, 12, 0, 16, 13, 16], collision: null,
  selection: [0, 0.7, 0, 1, 0.82, 1],
}).id;
// ---- 2.0.1
/**
 * Glimmerstone: pale gold crystal that grows down from the Cinderdeep's cavern roofs
 * in hanging clusters (Cinderdeep generator 2). As bright as a lantern; it shatters
 * at a touch into Glimmer Dust, and four dust make the block again.
 */
export const GLIMMERSTONE = reg('glimmerstone', 'Glimmerstone', {
  tex: 'glimmerstone', lightEmission: 15, hardness: 0.3, sound: 'glass',
  drops: [{ item: 'glimmer_dust', min: 2, max: 4 }],
}).id;

// ---- 2.2 the Starhollow
/** Starstone: the pale, star-flecked rock of the Starhollow's floating islands. */
export const STARSTONE = reg('starstone', 'Starstone', { tex: 'starstone', hardness: 1.5, tool: 'pickaxe', requiresTool: true }).id;
/** Starstone Bricks: cut Starstone (the Roost and the pylons are built of it). */
export const STARSTONE_BRICKS = reg('starstone_bricks', 'Starstone Bricks', { tex: 'starstone_bricks', hardness: 2, tool: 'pickaxe', requiresTool: true }).id;
/** Starbloom: a glowing flower of the Starhollow; grows on any solid floor. */
export const STARBLOOM = reg('starbloom', 'Starbloom', {
  render: RENDER_CROSS, tex: 'starbloom', opaque: false, solid: false, cutout: true, lightOpacity: 0, lightEmission: 9,
  hardness: 0, sound: 'grass', selection: [0.2, 0, 0.2, 0.8, 0.8, 0.8],
}).id;
/**
 * Stargate: the shimmering surface inside a lit ring of eight Glimmerstone (lit with
 * a Star Lens). Standing in it carries you to the Starhollow and back.
 */
export const STARGATE = reg('stargate', 'Stargate', {
  render: RENDER_MODEL, tex: 'stargate', opaque: false, solid: false, lightOpacity: 0, lightEmission: 13,
  hardness: -1, drops: [], item: null, model: [0, 12, 0, 16, 13, 16], collision: null,
  selection: [0, 0.7, 0, 1, 0.82, 1],
}).id;
const STORM_POSTS = ['starstone_bricks', 'starstone_bricks', 'starstone_bricks', 'starstone_bricks', 'starstone_bricks', 'starstone_bricks'];
const STORM_MOUNT = ['storm_bell_mount', 'storm_bell_mount', 'storm_bell_mount', 'storm_bell_mount', 'storm_bell_mount', 'storm_bell_mount'];
const STORM_BELL_SHAPE: Opts = {
  render: RENDER_MODEL, opaque: false, lightOpacity: 0, hardness: -1, drops: [], item: null, sound: 'glass',
  model: [1, 0, 6, 3, 16, 10, 13, 0, 6, 15, 16, 10, 3, 14, 7, 13, 16, 9, 7, 12, 7, 9, 14, 9, 5, 5, 5, 11, 12, 11, 4, 3, 4, 12, 5, 12],
  modelFaces: [STORM_POSTS, STORM_POSTS, STORM_POSTS, STORM_MOUNT, null, null],
  collision: [1, 0, 1, 15, 16, 15],
};
/** Storm Bell: a crystal bell on top of each pylon round the Roost. While it rings, it shields the Hollowdrake. */
export const STORM_BELL = reg('storm_bell', 'Storm Bell', { ...STORM_BELL_SHAPE, tex: 'storm_bell', lightEmission: 12, interact: 'storm_bell' }).id;
/** A Storm Bell that has been rung: dark and silent. */
export const STORM_BELL_RUNG = reg('storm_bell_rung', 'Silent Storm Bell', { ...STORM_BELL_SHAPE, tex: 'storm_bell_rung' }).id;
/** The Roost Stone: the middle of the Hollowdrake's ring of Glimmerstone. */
export const ROOST = reg('roost', 'Roost Stone', { tex: 'roost', hardness: -1, drops: [], item: null, lightEmission: 4 }).id;


// ---- 2.4 tracks, carts and parties
/**
 * Rails. One block id per kind: a rail's shape (straight, curve or slope) is worked out
 * from the rails round it (`world/rails.ts`), so nothing extra is saved with the world.
 */
const RAIL_BASE: Opts = {
  render: RENDER_RAIL, opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0.7, tool: 'pickaxe',
  sound: 'stone', shape: 'rail', selection: [0, 0, 0, 1, 0.125, 1],
};
/** Rail: carts roll along it. Lay it in a line, round a corner, or up and down a slope. */
export const RAIL = reg('rail', 'Rail', { ...RAIL_BASE, tex: 'rail' }).id;
/** Boost Rail: a cart rolling over it speeds up, and a rider's push on it is stronger. Straight only. */
export const BOOST_RAIL = reg('boost_rail', 'Boost Rail', { ...RAIL_BASE, tex: 'boost_rail' }).id;
/** Station Rail: a cart rolling onto it stops. Push forward (W) to roll off again. Straight only. */
export const STATION_RAIL = reg('station_rail', 'Station Rail', { ...RAIL_BASE, tex: 'station_rail' }).id;

/** Bunting: a string of little flags that hangs under a solid block, one way or the other. */
const same = (tex: string): string[] => Array(6).fill(tex);
const BUNTING_BOXES = [0, 14, 8, 16, 15, 9, 1, 10, 8, 4, 14, 9, 5, 10, 8, 8, 14, 9, 9, 10, 8, 12, 14, 9, 13, 10, 8, 15, 14, 9];
const BUNTING_FACES = [same('wool_light_gray'), same('wool_red'), same('wool_yellow'), same('wool_blue'), same('wool_lime')];
export const BUNTING: Record<'ns' | 'ew', number> = { ns: 0, ew: 0 };
for (const o of ['ew', 'ns'] as const) {
  BUNTING[o] = reg(`bunting:${o}`, 'Bunting', {
    tex: 'wool', render: RENDER_MODEL, opaque: false, solid: false, lightOpacity: 0, hardness: 0.1, sound: 'wool',
    shape: 'bunting', variantOf: 'bunting', item: 'bunting', drops: [{ item: 'bunting', min: 1, max: 1 }],
    model: o === 'ew' ? BUNTING_BOXES : rotateBoxes(BUNTING_BOXES, 'e'), collision: null, modelFaces: BUNTING_FACES,
  }).id;
}

/** Balloons: a bunch of party balloons tied to the ground. */
export const BALLOONS = reg('balloons', 'Balloons', {
  render: RENDER_CROSS, tex: 'balloons', opaque: false, solid: false, cutout: true, lightOpacity: 0,
  hardness: 0, sound: 'wool', selection: [0.15, 0, 0.15, 0.85, 1, 0.85],
}).id;

/** Party Cake: six slices (the block's stage is how many have been eaten). Right-click to eat a slice. */
export const CAKE_SLICES = 6;
export const CAKE: number[] = [];
for (let eaten = 0; eaten < CAKE_SLICES; eaten++) {
  const x0 = 1 + eaten * 2;
  const body = [x0, 0, 1, 15, 8, 15];
  const candle = [7, 8, 7, 9, 12, 9];
  const lit = eaten < 3;
  CAKE.push(reg(`cake:${eaten}`, 'Party Cake', {
    tex: 'cake_side', top: 'cake_top', side: 'cake_side', bottom: 'cake_side',
    render: RENDER_MODEL, opaque: false, lightOpacity: 0, lightEmission: lit ? 6 : 0, hardness: 0.5, sound: 'wool',
    shape: 'cake', variantOf: 'cake', item: 'cake', drops: [], interact: 'cake',
    model: lit ? [...body, ...candle] : body, collision: body,
    modelFaces: [eaten === 0 ? null : ['cake_side', 'cake_inner', 'cake_top', 'cake_side', 'cake_side', 'cake_side'], ...(lit ? [same('wool_red')] : [])],
    selection: [x0 / 16, 0, 1 / 16, 15 / 16, 0.5, 15 / 16],
  }).id);
}

/** Hollowdrake Trophy (2.5): registered LAST so no saved block id ever moves; one for every victory over the Hollowdrake; a golden star on a plinth to place and keep. */
const TROPHY_BASE = Array(6).fill('drake_trophy_base');
export const DRAKE_TROPHY = reg('drake_trophy', 'Hollowdrake Trophy', {
  tex: 'drake_trophy', render: RENDER_MODEL, opaque: false, lightOpacity: 0, lightEmission: 8, hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  drops: [{ item: 'drake_trophy', min: 1, max: 1 }],
  model: [2, 0, 2, 14, 2, 14, 4, 2, 4, 12, 4, 12, 7, 4, 7, 9, 8, 9, 3, 8, 7, 13, 12, 9, 7, 8, 3, 9, 12, 13],
  modelFaces: [TROPHY_BASE, TROPHY_BASE, null, null, null],
  collision: [2, 0, 2, 14, 12, 14],
}).id;
/** Brewing Stand (2.5): a stone base, a rod and arms for three bottles. Right-click to brew potions. Registered LAST so no saved block id moves. */
export const BREWING_STAND = reg('brewing_stand', 'Brewing Stand', {
  tex: 'brewing_stand', render: RENDER_MODEL, opaque: false, lightOpacity: 0, lightEmission: 3, hardness: 1, tool: 'pickaxe', sound: 'stone',
  interact: 'brewing', drops: [{ item: 'brewing_stand', min: 1, max: 1 }],
  model: [2, 0, 2, 14, 2, 14, 7, 2, 7, 9, 14, 9, 2, 9, 7, 7, 11, 9, 9, 9, 7, 14, 11, 9, 7, 9, 2, 9, 11, 7],
  modelFaces: [Array(6).fill('brewing_base'), null, null, null, null],
  collision: [1, 0, 1, 15, 14, 15],
}).id;
// ======================================================================
// Version 2.8 blocks: Spore Isle. Appended only.
// ======================================================================
/** Sporeloam: the purple-grey soil of Spore Isle. */
export const SPORELOAM = reg('sporeloam', 'Sporeloam', { top: 'sporeloam_top', side: 'sporeloam_side', bottom: 'dirt', hardness: 0.6, tool: 'shovel', sound: 'gravel', drops: [{ item: 'sporeloam', min: 1, max: 1 }] }).id;
/** Spore Stem: the pale trunk of a giant mushroom. */
export const SPORE_STEM = reg('spore_stem', 'Spore Stem', { top: 'spore_stem_top', side: 'spore_stem', bottom: 'spore_stem_top', hardness: 0.9, tool: 'axe', sound: 'wood' }).id;
/** Violet and Crimson Caps: the roofs of giant mushrooms. */
export const CAP_VIOLET = reg('cap_violet', 'Violet Cap', { tex: 'cap_violet', hardness: 0.5, tool: 'axe', sound: 'wood' }).id;
export const CAP_CRIMSON = reg('cap_crimson', 'Crimson Cap', { tex: 'cap_crimson', hardness: 0.5, tool: 'axe', sound: 'wood' }).id;
/** Glowgills: the softly lit underside of a giant mushroom's cap. */
export const CAP_GILLS = reg('cap_gills', 'Glowgills', { tex: 'cap_gills', hardness: 0.4, tool: 'axe', sound: 'wood', lightEmission: 11 }).id;
/** Spore Tuft: a small glowing mushroom that grows on Sporeloam. */
export const SPORE_TUFT = reg('spore_tuft', 'Spore Tuft', {
  render: RENDER_CROSS, tex: 'spore_tuft', opaque: false, solid: false, cutout: true, lightOpacity: 0, lightEmission: 7,
  hardness: 0, sound: 'grass', selection: [0.25, 0, 0.25, 0.75, 0.55, 0.75], drops: [{ item: 'sporecap', min: 1, max: 1 }],
}).id;
/** Spore Lamp: sporecaps sealed in glass; as bright as a Lumen block. */
export const SPORE_LAMP = reg('spore_lamp', 'Spore Lamp', { tex: 'spore_lamp', lightEmission: 15, hardness: 0.3, sound: 'glass' }).id;
/** 2.9: Potatoes, a four-stage crop like Carrots. */
export const POTATOES: number[] = [];
for (let s = 0; s < 4; s++) {
  POTATOES.push(reg(`potatoes:${s}`, 'Potatoes', { render: RENDER_CROSS, tex: `potatoes_${s}`, opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0, sound: 'grass', item: 'potato', variantOf: 'potatoes',
    drops: s === 3 ? [{ item: 'potato', min: 2, max: 4 }] : [{ item: 'potato', min: 1, max: 1 }], selection: [0, 0, 0, 1, (s + 1) * 3 / 16, 1] }).id);
}
// ======================================================================
// Version 2.10 blocks: Spring Pad and Fish Jars. Appended only.
// ======================================================================
/** Spring Pad: a springy low pad. Land on it and you bounce (sneak to stop bouncing); no fall damage. */
export const SPRING_PAD = reg('spring_pad', 'Spring Pad', {
  tex: 'spring_pad_side', top: 'spring_pad_top', side: 'spring_pad_side', render: RENDER_MODEL, opaque: false, lightOpacity: 0, hardness: 0.4, sound: 'wool',
  model: [0, 0, 0, 16, 3, 16, 1, 3, 1, 15, 5, 15],
  modelFaces: [null, ['spring_pad_top', 'spring_pad_top', 'spring_pad_top', 'spring_pad_top', 'spring_pad_top', 'spring_pad_top']],
  collision: [0, 0, 0, 16, 5, 16],
}).id;
/** Fish Jar: empty, and one per kind of fish (right-click with a fish to put it in; right-click again to take it out). */
export const FISH_JAR_EMPTY = reg('fish_jar', 'Fish Jar', {
  tex: 'jar_empty', render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, hardness: 0.3, sound: 'glass',
  model: [3, 0, 3, 13, 12, 13], collision: [3, 0, 3, 13, 12, 13],
  modelFaces: [['jar_empty', 'jar_empty', 'jar_lid', 'jar_lid', 'jar_empty', 'jar_empty']],
}).id;
/** Jar block id by fish key. */
export const FISH_JARS: Record<string, number> = {};
for (const f of FISH) {
  FISH_JARS[f.key] = reg(`jar:${f.key}`, `Jar of ${f.name}`, {
    tex: `jar_${f.key}`, render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, lightEmission: f.glow, hardness: 0.3, sound: 'glass',
    model: [3, 0, 3, 13, 12, 13], collision: [3, 0, 3, 13, 12, 13], item: 'fish_jar',
    modelFaces: [Array.from({ length: 6 }, (_, i) => (i === 2 || i === 3 ? 'jar_lid' : `jar_${f.key}`))],
    drops: [{ item: 'fish_jar', min: 1, max: 1 }, { item: `raw_${f.key}`, min: 1, max: 1 }],
  }).id;
}
/** Which fish is in a jar block (null if not a filled jar). */
export function fishInJar(id: number): string | null {
  for (const k in FISH_JARS) if (FISH_JARS[k] === id) return k;
  return null;
}
// ======================================================================
// Version 2.11 blocks: Lightning Rod, Tune Box, Jukebox, Note Block. Appended only.
// ======================================================================
/** Lightning Rod: during a thunderstorm bolts within 16 blocks are drawn to it, and a rod strike harms nothing. */
export const LIGHTNING_ROD = reg('lightning_rod', 'Lightning Rod', {
  tex: 'rod_side', render: RENDER_MODEL, opaque: false, lightOpacity: 0, hardness: 1.5, tool: 'pickaxe', sound: 'stone',
  model: [5, 0, 5, 11, 2, 11, 7, 2, 7, 9, 14, 9, 6, 14, 6, 10, 16, 10],
  modelFaces: [null, null, ['rod_tip', 'rod_tip', 'rod_tip', 'rod_tip', 'rod_tip', 'rod_tip']],
  collision: [6, 0, 6, 10, 16, 10],
}).id;
/** Tune Box: write a tune on it (right-click), and press a Blank Disc into it to record. */
export const TUNE_BOX = reg('tune_box', 'Tune Box', {
  tex: 'tunebox_side', top: 'tunebox_top', side: 'tunebox_side', bottom: 'tunebox_side', hardness: 1.5, tool: 'axe', sound: 'wood', interact: 'tunebox',
}).id;
/** Jukebox: right-click with a Music Disc to play it (round and round); right-click again to take it out. */
export const JUKEBOX = reg('jukebox', 'Jukebox', {
  tex: 'jukebox_side', top: 'jukebox_top', side: 'jukebox_side', bottom: 'jukebox_side', hardness: 1.5, tool: 'axe', sound: 'wood', interact: 'jukebox',
}).id;
/** Note Block: right-click to change its note, left-click (or walk-by tapping) to play it. The block under it chooses the instrument. */
export const NOTE_BLOCK = reg('note_block', 'Note Block', {
  tex: 'note_block', hardness: 0.8, tool: 'axe', sound: 'wood', interact: 'note',
}).id;
/**
 * 2.14 Powder Snow: you can walk into it and sink. Slow, you climb out by holding jump, and
 * staying in it freezes you (unless you wear leather). Leather Boots let you walk on top;
 * sneak to drop in. Mining it gives the block back.
 */
export const POWDER_SNOW = reg('powder_snow', 'Powder Snow', {
  tex: 'powder_snow', opaque: false, solid: false, cutout: true, cullSame: true, lightOpacity: 2, hardness: 0.25, tool: 'shovel', sound: 'snow',
}).id;
/** Blocks a Deepgate's ring may be made of. */
/** Cobweb (2.15): a sticky mesh found in old mines. Walk into it and you crawl; cut it with a sword or shears for String. */
export const COBWEB = reg('cobweb', 'Cobweb', {
  render: RENDER_CROSS, tex: 'cobweb', opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0.6,
  tool: 'sword', sound: 'wool', drops: [{ item: 'string', min: 1, max: 1 }], item: 'cobweb',
  selection: [0, 0, 0, 1, 1, 1],
}).id;

/**
 * 2.16: Carpets and Banners (registered after Cobweb, so no saved block id moves).
 * A Carpet is a one-sixteenth-high mat in any of the sixteen wool colours that you walk over; it
 * needs a solid floor. A Banner is a coloured cloth hung from a crossbar on a pole, with a pale
 * hem stripe; it stands on solid ground and is placed across your view (like Bunting).
 */
const woolTex = (c: DyeColor): string => (c === 'white' ? 'wool' : `wool_${c}`);
export const CARPETS: Record<string, number> = {};
for (const c of DYE_COLORS) {
  CARPETS[c] = reg(`carpet_${c}`, `${DYE_NAMES[c]} Carpet`, {
    tex: woolTex(c), render: RENDER_MODEL, opaque: false, lightOpacity: 0, hardness: 0.1, sound: 'wool',
    shape: 'carpet', model: [0, 0, 0, 16, 1, 16], collision: [0, 0, 0, 16, 1, 16],
  }).id;
}
const BANNER_BOXES = [7, 0, 7, 9, 16, 9, 3, 14, 7, 13, 16, 9, 4, 2, 9, 12, 14, 10, 4, 2, 9, 12, 5, 10];
export const BANNERS: Record<string, { ew: number; ns: number }> = {};
for (const c of DYE_COLORS) {
  const cloth = Array(6).fill(woolTex(c));
  const hem = Array(6).fill(c === 'white' ? 'wool_light_gray' : 'wool');
  const key = `banner_${c}`;
  BANNERS[key] = { ew: 0, ns: 0 };
  for (const o of ['ew', 'ns'] as const) {
    BANNERS[key][o] = reg(`${key}:${o}`, `${DYE_NAMES[c]} Banner`, {
      tex: 'planks', render: RENDER_MODEL, opaque: false, solid: false, lightOpacity: 0, hardness: 0.3, tool: 'axe', sound: 'wool',
      shape: 'banner', variantOf: key, item: key, drops: [{ item: key, min: 1, max: 1 }],
      model: o === 'ew' ? BANNER_BOXES : rotateBoxes(BANNER_BOXES, 'e'), collision: null,
      modelFaces: [null, null, cloth, hem],
    }).id;
  }
}
/**
 * 2.20: the Reedwood Thicket and the Sunken Delve (registered last, so no saved block id moves).
 * Bamboo is a thin green culm you can walk around and chop with an axe. Delve Bricks are the dark
 * slate of the Sunken Delve; Delve Lamps are rune-carved blocks that glow teal.
 */
export const BAMBOO = reg('bamboo', 'Bamboo', {
  side: 'bamboo_side', top: 'bamboo_top', bottom: 'bamboo_top', render: RENDER_MODEL, opaque: false, cutout: true,
  lightOpacity: 0, hardness: 0.5, tool: 'axe', sound: 'wood', model: [6, 0, 6, 10, 16, 10], collision: [6, 0, 6, 10, 16, 10],
  drops: [{ item: 'bamboo', min: 1, max: 1 }], item: 'bamboo',
}).id;
export const DELVE_BRICKS = reg('delve_bricks', 'Delve Bricks', { tex: 'delve_bricks', hardness: 2.5, tool: 'pickaxe', requiresTool: true, sound: 'stone' }).id;
export const DELVE_LAMP = reg('delve_lamp', 'Delve Lamp', { tex: 'delve_glow', hardness: 1.5, tool: 'pickaxe', requiresTool: true, lightEmission: 12, sound: 'stone' }).id;

export const GATE_RING = [CINDERSTONE, CINDERSTONE_BRICKS];
/** 2.2: a Stargate's ring is eight Glimmerstone. */
export const STAR_RING = [GLIMMERSTONE];

/** Number of registered blocks (not the highest id: see BLOCK_LIMIT). */
export const BLOCK_COUNT = defs.length;
export const BLOCKS: ReadonlyArray<BlockDef> = defs;

export function getBlock(id: number): BlockDef {
  return byId[id] ?? defs[0];
}

/** Is there a block with this id? */
export function isBlockId(id: number): boolean {
  return id >= 0 && id < BLOCK_LIMIT && byId[id] !== undefined;
}

export function blockByKey(key: string): BlockDef | undefined {
  return byKey.get(key);
}

export function facingVariant(base: string, facing: Facing): number {
  return byKey.get(`${base}:${facing}`)!.id;
}

// ---- 2.21: more ores (tiered), and the stone variants. Appended, so no saved id moves.
export const GOLD_ORE = reg('gold_ore', 'Gold Ore', {
  tex: 'gold_ore', hardness: 3, tool: 'pickaxe', requiresTool: true, minTier: 2,
  drops: [{ item: 'raw_gold', min: 1, max: 1 }], xp: [0, 3],
}).id;
export const REDSTONE_ORE = reg('redstone_ore', 'Redstone Ore', {
  tex: 'redstone_ore', hardness: 3, tool: 'pickaxe', requiresTool: true, minTier: 2,
  drops: [{ item: 'redstone', min: 4, max: 5 }], xp: [1, 5],
}).id;
export const LAPIS_ORE = reg('lapis_ore', 'Lapis Lazuli Ore', {
  tex: 'lapis_ore', hardness: 3, tool: 'pickaxe', requiresTool: true, minTier: 1,
  drops: [{ item: 'lapis_lazuli', min: 4, max: 8 }], xp: [2, 5],
}).id;
export const DIAMOND_ORE = reg('diamond_ore', 'Diamond Ore', {
  tex: 'diamond_ore', hardness: 4, tool: 'pickaxe', requiresTool: true, minTier: 2,
  drops: [{ item: 'diamond', min: 1, max: 1 }], xp: [3, 7],
}).id;
/** 2.22: soft wet ground of the swamp biome. */
export const MUD = reg('mud', 'Mud', {
  tex: 'mud', hardness: 0.6, tool: 'shovel', sound: 'gravel',
  drops: [{ item: 'mud', min: 1, max: 1 }],
}).id;
export const GRANITE = reg('granite', 'Granite', {
  tex: 'granite', hardness: 1.5, tool: 'pickaxe', requiresTool: true,
  drops: [{ item: 'granite', min: 1, max: 1 }],
}).id;
export const DIORITE = reg('diorite', 'Diorite', {
  tex: 'diorite', hardness: 1.5, tool: 'pickaxe', requiresTool: true,
  drops: [{ item: 'diorite', min: 1, max: 1 }],
}).id;
export const ANDESITE = reg('andesite', 'Andesite', {
  tex: 'andesite', hardness: 1.5, tool: 'pickaxe', requiresTool: true,
  drops: [{ item: 'andesite', min: 1, max: 1 }],
}).id;

// ======================================================================
// Version 2.26: festive decorations (appended; the ids of older blocks never change).
// ======================================================================
const FLAT = { render: RENDER_CROSS, opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0.2, sound: 'grass' } as const;
export const WREATH = reg('wreath', 'Wreath', { ...FLAT, tex: 'wreath' }).id;
export const CANDY_CANE = reg('candy_cane', 'Candy Cane', { ...FLAT, tex: 'candy_cane' }).id;
export const STOCKING = reg('stocking', 'Stocking', { ...FLAT, tex: 'stocking' }).id;
export const SNOW_GLOBE = reg('snow_globe', 'Snow Globe', { ...FLAT, tex: 'snow_globe', hardness: 0.3, sound: 'glass' }).id;
export const STRING_LIGHTS = reg('string_lights', 'String Lights', { ...FLAT, tex: 'string_lights', lightEmission: 11, hardness: 0 }).id;
export const FESTIVE_BULB = reg('festive_bulb', 'Festive Bulb', { tex: 'festive_bulb', lightEmission: 14, hardness: 0.3, sound: 'glass' }).id;
// A snowman is three stacked boxes (1/16 units) and reads as a solid figure.
export const SNOWMAN = reg('snowman', 'Snowman', {
  render: RENDER_MODEL, tex: 'snow', opaque: false, solid: true, lightOpacity: 0, hardness: 0.2, tool: 'shovel', sound: 'snow',
  model: [3, 0, 3, 13, 7, 13, 4, 7, 4, 12, 13, 12, 5, 13, 5, 11, 16, 11],
  drops: [{ item: 'snowball', min: 3, max: 3 }], item: 'snowman',
}).id;
export const FIREPLACE = orientable('fireplace', 'Fireplace', {
  front: 'fireplace_front', side: 'stone_bricks', top: 'stone_bricks', hardness: 2, tool: 'pickaxe',
  requiresTool: true, lightEmission: 13, drops: [{ item: 'fireplace', min: 1, max: 1 }],
});
// A gift box is a chest with a wrapped look: it stores 27 items and spills them when broken.
export const GIFT_BOX = orientable('gift_box', 'Gift Box', {
  front: 'gift_box_front', side: 'gift_box_side', top: 'gift_box_top', hardness: 2.5, tool: 'axe', sound: 'wood',
  interact: 'chest', drops: [{ item: 'gift_box', min: 1, max: 1 }],
});

// 2.27: a potted spruce (bonemeal turns it into a Christmas Tree) and the tree itself, with 28 ornament slots.
export const POTTED_SPRUCE = reg('potted_spruce', 'Potted Spruce', { ...FLAT, tex: 'potted_spruce', hardness: 0 }).id;
export const CHRISTMAS_TREE = reg('christmas_tree', 'Christmas Tree', {
  render: RENDER_MODEL, tex: 'spruce_leaves', opaque: false, solid: true, cutout: true, lightOpacity: 1, hardness: 1,
  tool: 'axe', sound: 'grass', interact: 'tree',
  model: [2, 0, 2, 14, 5, 14, 3, 5, 3, 13, 10, 13, 4, 10, 4, 12, 14, 12, 6, 14, 6, 10, 16, 10],
  drops: [{ item: 'christmas_tree', min: 1, max: 1 }], item: 'christmas_tree',
}).id;

// 2.30: the altar of a village chapel (world/Chapel.ts). Its own block so a chapel is found by its altar alone.
export const CHAPEL_ALTAR = reg('chapel_altar', 'Chapel Altar', { side: 'sandstone_side', top: 'sandstone_top', bottom: 'sandstone_bottom', hardness: 1.5, tool: 'pickaxe', requiresTool: true, sound: 'stone' }).id;

// 2.36: the heart of a Dragon Roost's nest (world/Roost.ts): a Roost is found by it.
export const DRAGON_NEST = reg('dragon_nest', 'Dragon Nest', { top: 'dragon_nest', side: 'hay_side', hardness: 0.8, lightEmission: 6, sound: 'grass' }).id;

// 2.36: sponges. A dry one drinks up the water around it and turns wet; a furnace (or the Cinderdeep's heat) dries it again.
export const SPONGE = reg('sponge', 'Sponge', { tex: 'sponge', hardness: 0.6, sound: 'grass' }).id;
export const WET_SPONGE = reg('wet_sponge', 'Wet Sponge', { tex: 'wet_sponge', hardness: 0.6, sound: 'grass' }).id;

// 2.37: signals (game/Signals.ts): dust on the ground, three switches, and the Launcher
const FLOOR: Opts = { render: RENDER_MODEL, opaque: false, solid: false, lightOpacity: 0, collision: null, shape: 'carpet', sound: 'stone' };
const WIRE: Opts = { ...FLOOR, cutout: true, hardness: 0, model: [0, 0, 0, 16, 1, 16], drops: [{ item: 'redstone', min: 1, max: 1 }], item: 'redstone' };
export const REDSTONE_WIRE = reg('redstone_wire', 'Redstone Dust', { ...WIRE, tex: 'wire_off' }).id;
export const REDSTONE_WIRE_ON = reg('redstone_wire_on', 'Redstone Dust', { ...WIRE, tex: 'wire_on', variantOf: 'redstone_wire', lightEmission: 5 }).id;
const same6 = (t: string): string[] => Array(6).fill(t);
const LEVER_BASE: Opts = { ...FLOOR, hardness: 0.5, tex: 'cobblestone', interact: 'lever', drops: [{ item: 'lever', min: 1, max: 1 }], item: 'lever', selection: [0.2, 0, 0.2, 0.8, 0.7, 0.8] };
export const LEVER = reg('lever', 'Lever', { ...LEVER_BASE, model: [4, 0, 5, 12, 3, 11, 5, 3, 7, 7, 7, 9, 4, 7, 7, 6, 10, 9, 3, 10, 7, 5, 12, 9], modelFaces: [null, same6('planks'), same6('planks'), same6('wool_red')] }).id;
export const LEVER_ON = reg('lever_on', 'Lever', { ...LEVER_BASE, variantOf: 'lever', lightEmission: 4, model: [4, 0, 5, 12, 3, 11, 9, 3, 7, 11, 7, 9, 10, 7, 7, 12, 10, 9, 11, 10, 7, 13, 12, 9], modelFaces: [null, same6('planks'), same6('planks'), same6('wool_red')] }).id;
const BUTTON_BASE: Opts = { ...FLOOR, hardness: 0.5, tex: 'stone', interact: 'button', drops: [{ item: 'stone_button', min: 1, max: 1 }], item: 'stone_button', selection: [0.25, 0, 0.25, 0.75, 0.2, 0.75] };
export const STONE_BUTTON = reg('stone_button', 'Stone Button', { ...BUTTON_BASE, model: [5, 0, 5, 11, 3, 11] }).id;
export const STONE_BUTTON_ON = reg('stone_button_on', 'Stone Button', { ...BUTTON_BASE, variantOf: 'stone_button', model: [5, 0, 5, 11, 1, 11] }).id;
const PLATE_BASE: Opts = { ...FLOOR, hardness: 0.5, tex: 'stone', drops: [{ item: 'pressure_plate', min: 1, max: 1 }], item: 'pressure_plate', selection: [0.06, 0, 0.06, 0.94, 0.1, 0.94] };
export const PRESSURE_PLATE = reg('pressure_plate', 'Pressure Plate', { ...PLATE_BASE, model: [1, 0, 1, 15, 1, 15] }).id;
export const PRESSURE_PLATE_ON = reg('pressure_plate_on', 'Pressure Plate', { ...PLATE_BASE, variantOf: 'pressure_plate', tex: 'wire_plate', model: [1, 0, 1, 15, 1, 15] }).id;
/** Launcher: nine slots; sends up a rocket, shoots an arrow or throws out an item each time a signal arrives. */
export const LAUNCHER = orientable('launcher', 'Launcher', {
  front: 'launcher_front', side: 'furnace_side', top: 'launcher_top', bottom: 'furnace_top', hardness: 3.5, tool: 'pickaxe',
  requiresTool: true, interact: 'launcher', drops: [{ item: 'launcher', min: 1, max: 1 }],
});

// ======================================================================
// Version 2.38: saplings, pumpkins, melons and berry bushes. Appended only.
// ======================================================================
const PLANT: Opts = { render: RENDER_CROSS, opaque: false, solid: false, cutout: true, lightOpacity: 0, hardness: 0, sound: 'grass' };
export const SAPLING_OAK = reg('sapling_oak', 'Oak Sapling', { ...PLANT, tex: 'sapling_oak', selection: [0.15, 0, 0.15, 0.85, 0.9, 0.85] }).id;
export const SAPLING_BIRCH = reg('sapling_birch', 'Birch Sapling', { ...PLANT, tex: 'sapling_birch', selection: [0.15, 0, 0.15, 0.85, 0.9, 0.85] }).id;
export const SAPLING_SPRUCE = reg('sapling_spruce', 'Spruce Sapling', { ...PLANT, tex: 'sapling_spruce', selection: [0.15, 0, 0.15, 0.85, 0.9, 0.85] }).id;
export const PUMPKIN = reg('pumpkin', 'Pumpkin', { side: 'pumpkin_side', top: 'pumpkin_top', hardness: 1, tool: 'axe', sound: 'wood' }).id;
export const MELON = reg('melon', 'Melon', { side: 'melon_side', top: 'melon_top', hardness: 1, tool: 'axe', sound: 'wood', drops: [{ item: 'melon_slice', min: 3, max: 6 }] }).id;
export const PUMPKIN_LANTERN = orientable('pumpkin_lantern', 'Pumpkin Lantern', { front: 'pumpkin_face', side: 'pumpkin_side', top: 'pumpkin_top', hardness: 1, tool: 'axe', sound: 'wood', lightEmission: 15, drops: [{ item: 'pumpkin_lantern', min: 1, max: 1 }] });
/** Stems: four stages on farmland; a grown one sets a fruit on the ground beside it. */
export const PUMPKIN_STEM: number[] = [], MELON_STEM: number[] = [], BERRY_BUSH: number[] = [];
for (const [list, k, n] of [[PUMPKIN_STEM, 'pumpkin', 'Pumpkin'], [MELON_STEM, 'melon', 'Melon']] as const) for (let s = 0; s < 4; s++) {
  list.push(reg(`${k}_stem:${s}`, `${n} Stem`, { ...PLANT, tex: `stem_${s}`, item: `${k}_seeds`, variantOf: `${k}_stem`, drops: [{ item: `${k}_seeds`, min: 1, max: s === 3 ? 2 : 1 }], selection: [0.2, 0, 0.2, 0.8, (s + 1) * 0.22, 0.8] }).id);
}
/** Berry Bush: pick the ripe berries by hand and it grows more. */
for (let s = 0; s < 4; s++) BERRY_BUSH.push(reg(`berry_bush:${s}`, 'Berry Bush', { ...PLANT, tex: `berry_${s}`, item: 'berry_bush', variantOf: 'berry_bush', interact: s === 3 ? 'bush' : null, drops: [{ item: 'berry_bush', min: 1, max: 1 }, ...(s === 3 ? [{ item: 'berries', min: 2, max: 3 }] : [])], selection: [0.1, 0, 0.1, 0.9, [0.45, 0.7, 0.9, 0.9][s], 0.9] }).id);

// ======================================================================
// Version 2.39: more for signals (game/Signals.ts). Appended only.
// ======================================================================
/** Iron Door: opens and closes only by signal. */
for (const half of ['lower', 'upper'] as const) for (const f of FACINGS) for (const open of [false, true]) for (const hinge of ['l', 'r'] as const) {
  const side: Facing = !open ? OPPOSITE[f] : hinge === 'l' ? LEFT_OF[f] : RIGHT_OF[f], key = `iron_door:${half}:${f}:${open ? 'o' : 'c'}:${hinge}`;
  DOORS[key] = reg(key, 'Iron Door', { tex: half === 'lower' ? 'iron_door_lower' : 'iron_door_upper', render: RENDER_MODEL, opaque: false, cutout: true, lightOpacity: 0, hardness: 5, tool: 'pickaxe', requiresTool: true, shape: 'door', facing: f, half, open, hinge, variantOf: 'iron_door', item: 'iron_door', drops: half === 'lower' ? [{ item: 'iron_door', min: 1, max: 1 }] : [], model: PANEL[side] }).id;
}
export const SIGNAL_LAMP = reg('signal_lamp', 'Signal Lamp', { tex: 'lamp_off', hardness: 0.3, sound: 'glass' }).id;
export const SIGNAL_LAMP_ON = reg('signal_lamp_on', 'Signal Lamp', { tex: 'lamp_on', hardness: 0.3, sound: 'glass', lightEmission: 15, variantOf: 'signal_lamp', item: 'signal_lamp', drops: [{ item: 'signal_lamp', min: 1, max: 1 }] }).id;
/** Delay Block: passes a signal on, one way, after a pause. The little post slides along as the pause gets longer. */
export const DELAY_TICKS = [4, 10, 20, 40];
export interface DelayInfo { f: Facing; s: number; on: boolean }
export const DELAY_INFO = new Map<number, DelayInfo>();
const DELAY_IDS: Record<string, number> = {};
const POST: Record<Facing, (d: number) => number[]> = { n: (d) => [6, 2, 12 - d, 10, 6, 14 - d], s: (d) => [6, 2, 2 + d, 10, 6, 4 + d], w: (d) => [12 - d, 2, 6, 14 - d, 6, 10], e: (d) => [2 + d, 2, 6, 4 + d, 6, 10] };
for (const f of FACINGS) for (let s = 0; s < 4; s++) for (const on of [false, true]) {
  const id = reg(`delay_block:${f}:${s}:${on ? 'on' : 'off'}`, 'Delay Block', { ...FLOOR, shape: 'delay', hardness: 0.3, tex: 'stone', top: on ? 'delay_on' : 'delay_off', bottom: 'stone', side: 'stone', topRot: BED_ROT[f], facing: f, variantOf: 'delay_block', item: 'delay_block', interact: 'delay', lightEmission: on ? 5 : 0,
    drops: [{ item: 'delay_block', min: 1, max: 1 }], model: [0, 0, 0, 16, 2, 16, ...POST[f](s * 3)], modelFaces: [null, same6(on ? 'wire_on' : 'planks')], selection: [0, 0, 0, 1, 0.38, 1] }).id;
  DELAY_IDS[`${f}${s}${on}`] = id; DELAY_INFO.set(id, { f, s, on });
}
export const delayId = (f: Facing, s: number, on: boolean): number => DELAY_IDS[`${f}${s}${on}`];
/** Pusher and Sticky Pusher: six ways round (numbered like the faces: E W U D S N), pulled in or pushed out, and the head. */
export const DIR6: [number, number, number][] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
export const opposite6 = (d: number): number => d ^ 1;
export interface PusherInfo { d: number; sticky: boolean; part: 'in' | 'out' | 'head' }
export const PUSHER_INFO = new Map<number, PusherInfo>();
const PUSHER_IDS: Record<string, number> = {};
/** A box given along the axis of `d` (a0..a1 from the back to the front, b0..b1 across). */
const along = (d: number, a0: number, a1: number, b0: number, b1: number): number[] => {
  const ax = [0, 0, 1, 1, 2, 2][d], neg = d === 1 || d === 3 || d === 5, lo = [b0, b0, b0], hi = [b1, b1, b1];
  lo[ax] = neg ? 16 - a1 : a0; hi[ax] = neg ? 16 - a0 : a1;
  return [...lo, ...hi];
};
for (const sticky of [false, true]) for (const part of ['in', 'out', 'head'] as const) for (let d = 0; d < 6; d++) {
  const key = sticky ? 'sticky_pusher' : 'pusher', name = sticky ? 'Sticky Pusher' : 'Pusher', face = sticky ? 'pusher_sticky' : 'pusher_face';
  const faces = Array(6).fill('pusher_side'); faces[d] = part === 'in' ? face : 'pusher_back'; faces[opposite6(d)] = 'pusher_back';
  const o: Opts = { tex: 'pusher_side', hardness: 1.5, tool: 'pickaxe', shape: 'pusher', variantOf: key, item: key, drops: part === 'head' ? [] : [{ item: key, min: 1, max: 1 }], half: part === 'out' ? 'lower' : part === 'head' ? 'upper' : null };
  if (part === 'out') Object.assign(o, { render: RENDER_MODEL, opaque: false, lightOpacity: 0, model: along(d, 0, 12, 0, 16), modelFaces: [faces] });
  if (part === 'head') { const plate = Array(6).fill('pusher_face'); plate[d] = face; Object.assign(o, { render: RENDER_MODEL, opaque: false, lightOpacity: 0, model: [...along(d, 12, 16, 0, 16), ...along(d, 0, 12, 6, 10)], modelFaces: [plate, same6('pusher_rod')] }); }
  const def = reg(`${key}:${part}:${d}`, name, o);
  def.faces = faces.map(textureLayer);
  PUSHER_IDS[`${sticky}${part}${d}`] = def.id; PUSHER_INFO.set(def.id, { d, sticky, part });
}
export const pusherId = (sticky: boolean, part: PusherInfo['part'], d: number): number => PUSHER_IDS[`${sticky}${part}${d}`];
/** Collector: gathers what lands on it and passes it on, down or to one side (numbered like the faces; 3 = down). */
export const COLLECTOR_DIR = new Map<number, number>();
const COLLECTOR_IDS: Record<number, number> = {};
for (const d of [3, 0, 1, 4, 5]) {
  const spout = d === 3 ? [6, 0, 6, 10, 4, 10] : [[10, 4, 6, 16, 8, 10], [0, 4, 6, 6, 8, 10], [], [], [6, 4, 10, 10, 8, 16], [6, 4, 0, 10, 8, 6]][d];
  const id = reg(`collector:${d}`, 'Collector', { render: RENDER_MODEL, opaque: false, lightOpacity: 0, tex: 'collector_side', top: 'collector_top', side: 'collector_side', bottom: 'collector_side', hardness: 3, tool: 'pickaxe', requiresTool: true, shape: 'collector', interact: 'collector', variantOf: 'collector', item: 'collector',
    drops: [{ item: 'collector', min: 1, max: 1 }], model: [0, 10, 0, 16, 16, 16, 4, 4, 4, 12, 10, 12, ...spout], selection: [0, 0, 0, 1, 1, 1] }).id;
  COLLECTOR_IDS[d] = id; COLLECTOR_DIR.set(id, d);
}
export const collectorId = (d: number): number => COLLECTOR_IDS[d] ?? COLLECTOR_IDS[3];

// ---- 2.41: the Race Post (game/Races.ts)
export const RACE_POST = reg('race_post', 'Race Post', {
  ...FLOOR, solid: true, collision: [6, 0, 6, 10, 24, 10], tex: 'planks', hardness: 1, tool: 'axe', sound: 'wood', interact: 'race', drops: [{ item: 'race_post', min: 1, max: 1 }], item: 'race_post',
  model: [4, 0, 4, 12, 2, 12, 7, 2, 7, 9, 16, 9, 9, 8, 7, 16, 15, 8], modelFaces: [same6('stone'), null, same6('race_flag')], selection: [0.2, 0, 0.2, 1, 1, 0.8],
}).id;

// ---- 2.43: hives (four steps of fullness), turtle eggs (three steps) and the Wax Candle
export const BEE_HIVE: number[] = [];
for (let s = 0; s < 4; s++) BEE_HIVE.push(reg(`bee_hive:${s}`, 'Bee Hive', { side: s === 3 ? 'hive_full' : 'hive_side', top: 'hive_top', hardness: 0.6, tool: 'axe', sound: 'wood', interact: 'hive', variantOf: 'bee_hive', item: 'bee_hive', drops: [{ item: 'bee_hive', min: 1, max: 1 }] }).id);
export const TURTLE_EGGS: number[] = [];
for (let s = 0; s < 3; s++) TURTLE_EGGS.push(reg(`turtle_eggs:${s}`, 'Turtle Eggs', { ...FLOOR, tex: `turtle_egg_${s}`, hardness: 0.3, variantOf: 'turtle_eggs', item: 'turtle_eggs', drops: [], model: [3, 0, 4, 7, 5, 8, 9, 0, 3, 12, 4, 6, 8, 0, 9, 12, 5, 13], selection: [0.15, 0, 0.15, 0.85, 0.35, 0.85] }).id);
export const WAX_CANDLE = reg('wax_candle', 'Wax Candle', { ...FLOOR, tex: 'wax', hardness: 0.1, lightEmission: 12, sound: 'wool', drops: [{ item: 'wax_candle', min: 1, max: 1 }], item: 'wax_candle', model: [6, 0, 6, 10, 7, 10, 7.5, 7, 7.5, 8.5, 9, 8.5], modelFaces: [null, same6('wax_flame')] }).id;

// 2.44: an altar players can make, so that a church they build gives blessings too (world/Chapel.ts)
export const CHURCH_ALTAR = reg('church_altar', 'Church Altar', { side: 'altar_side', top: 'altar_top', bottom: 'sandstone_bottom', hardness: 1.5, tool: 'pickaxe', requiresTool: true, sound: 'stone', interact: 'altar' }).id;

// 2.28 fix: the lookup tables are filled after every block is defined (2.21 ores and 2.26/2.27 blocks were missing from them)
// ---- dense lookup tables for hot loops (meshing, lighting, physics, raycasting) ----
export const IS_WATER = new Uint8Array(BLOCK_LIMIT);
export const IS_LAVA = new Uint8Array(BLOCK_LIMIT);
/** Water or lava. */
export const IS_FLUID = new Uint8Array(BLOCK_LIMIT);
export const FLUID_LEVEL = new Int8Array(BLOCK_LIMIT).fill(-1);
export const NEIGHBOR_LIGHT = new Uint8Array(BLOCK_LIMIT);
export const TOP_ROT = new Uint8Array(BLOCK_LIMIT);
/** Model boxes per block id (1/16 units) or null. */
export const MODEL: (Int8Array | null)[] = new Array(BLOCK_LIMIT).fill(null);
/** Collision boxes per block id (block units, relative to the cell) or null for a full cube. */
export const COLLISION: (Float32Array | null)[] = new Array(BLOCK_LIMIT).fill(null);
export const CULL_GROUP = new Int16Array(BLOCK_LIMIT).fill(-1);
export const IS_OPAQUE = new Uint8Array(BLOCK_LIMIT);
export const IS_SOLID = new Uint8Array(BLOCK_LIMIT);
export const RENDER = new Uint8Array(BLOCK_LIMIT);
export const LIGHT_OPACITY = new Uint8Array(BLOCK_LIMIT);
export const LIGHT_EMISSION = new Uint8Array(BLOCK_LIMIT);
export const IS_CUTOUT = new Uint8Array(BLOCK_LIMIT);
export const CULL_SAME = new Uint8Array(BLOCK_LIMIT);
export const FACE_LAYER = new Uint16Array(BLOCK_LIMIT * 6);
for (const d of defs) {
  IS_OPAQUE[d.id] = d.opaque ? 1 : 0;
  IS_SOLID[d.id] = d.solid ? 1 : 0;
  RENDER[d.id] = d.render;
  LIGHT_OPACITY[d.id] = d.lightOpacity;
  LIGHT_EMISSION[d.id] = d.lightEmission;
  IS_CUTOUT[d.id] = d.cutout ? 1 : 0;
  CULL_SAME[d.id] = d.cullSame ? 1 : 0;
  for (let f = 0; f < 6; f++) FACE_LAYER[d.id * 6 + f] = d.faces[f];
  if (d.fluidLevel >= 0) {
    FLUID_LEVEL[d.id] = d.fluidLevel;
    IS_FLUID[d.id] = 1;
    if (d.key.startsWith('lava')) IS_LAVA[d.id] = 1; else IS_WATER[d.id] = 1;
  }
  NEIGHBOR_LIGHT[d.id] = d.neighborLight ? 1 : 0;
  TOP_ROT[d.id] = d.topRot;
  if (d.model) MODEL[d.id] = Int8Array.from(d.model);
  if (d.solid && d.collision) COLLISION[d.id] = Float32Array.from(d.collision, (v) => v / 16);
}
{
  const groups = new Map<string, number>();
  for (const d of defs) {
    if (!d.cullGroup) continue;
    if (!groups.has(d.cullGroup)) groups.set(d.cullGroup, groups.size);
    CULL_GROUP[d.id] = groups.get(d.cullGroup)!;
  }
}
/** Crop growth stage per id (-1 = not a crop) and the last stage of that crop. */
export const CROP_STAGE = new Int8Array(BLOCK_LIMIT).fill(-1);
export const CROP_MAX = new Int8Array(BLOCK_LIMIT);
/** Blocks that react to random ticks (crops, farmland). */
export const RANDOM_TICK = new Uint8Array(BLOCK_LIMIT);
WHEAT.forEach((id, s) => { CROP_STAGE[id] = s; CROP_MAX[id] = 7; RANDOM_TICK[id] = 1; });
CARROTS.forEach((id, s) => { CROP_STAGE[id] = s; CROP_MAX[id] = 3; RANDOM_TICK[id] = 1; });
POTATOES.forEach((id, s) => { CROP_STAGE[id] = s; CROP_MAX[id] = 3; RANDOM_TICK[id] = 1; });
/** 2.38: growth stage of a pumpkin or melon stem (-1 = not one), and the fruit it bears. */
export const STEM_STAGE = new Int8Array(BLOCK_LIMIT).fill(-1);
for (const list of [PUMPKIN_STEM, MELON_STEM]) list.forEach((id, s) => { STEM_STAGE[id] = s; RANDOM_TICK[id] = 1; });
export const stemStages = (id: number): number[] => (PUMPKIN_STEM.includes(id) ? PUMPKIN_STEM : MELON_STEM);
for (const id of [SAPLING_OAK, SAPLING_BIRCH, SAPLING_SPRUCE, ...BERRY_BUSH.slice(0, 3)]) RANDOM_TICK[id] = 1;
/** 2.43: how full a hive is (-1 = not a hive). */
export const HIVE_STAGE = new Int8Array(BLOCK_LIMIT).fill(-1);
BEE_HIVE.forEach((id, s) => { HIVE_STAGE[id] = s; RANDOM_TICK[id] = 1; });
for (const id of TURTLE_EGGS) RANDOM_TICK[id] = 1;
RANDOM_TICK[FARMLAND] = 1;
RANDOM_TICK[FARMLAND_MOIST] = 1;
export function cropStages(id: number): number[] | null {
  const d = byId[id];
  if (!d) return null;
  return d.variantOf === 'wheat' ? WHEAT : d.variantOf === 'carrots' ? CARROTS : d.variantOf === 'potatoes' ? POTATOES : null;
}
export const IS_FARMLAND = (id: number): boolean => id === FARMLAND || id === FARMLAND_MOIST;

// ---- 1.4 lookup tables
/** Per-box texture layers for models with overrides (6 per box, -1 = the block's own face). */
export const MODEL_FACES: (Int16Array | null)[] = new Array(BLOCK_LIMIT).fill(null);
/** Cross plant inside a model: [layer, lo, hi, y0, y1] in 1/16 units. */
export const MODEL_CROSS: (Int16Array | null)[] = new Array(BLOCK_LIMIT).fill(null);
/** Ladders. */
export const CLIMBABLE = new Uint8Array(BLOCK_LIMIT);
/** 2.4: rails - 1 = Rail, 2 = Boost Rail, 3 = Station Rail (straight only: 2 and 3). */
export const IS_RAIL = new Uint8Array(BLOCK_LIMIT);
IS_RAIL[RAIL] = 1; IS_RAIL[BOOST_RAIL] = 2; IS_RAIL[STATION_RAIL] = 3;
/** 1 = fence, 2 = glass pane: shapes that reach out to their neighbours. */
export const CONNECT = new Uint8Array(BLOCK_LIMIT);
export const CONNECT_FENCE = 1;
export const CONNECT_PANE = 2;
/** Fence gates: 1 = spans the X axis (facing n/s), 2 = spans the Z axis (facing e/w). */
export const GATE_AXIS = new Uint8Array(BLOCK_LIMIT);
/** Solid blocks creatures may spawn on (not fences, gates, panes, ladders, lanterns, pots...). */
export const SPAWN_FLOOR = new Uint8Array(BLOCK_LIMIT);
export const PANE_EDGE_LAYER = textureLayer('glass_pane_edge');
for (const d of defs) {
  if (d.modelFaces && d.model) {
    const a = new Int16Array(d.model.length).fill(-1);
    d.modelFaces.forEach((f, box) => { if (f) for (let k = 0; k < 6; k++) a[box * 6 + k] = textureLayer(f[k]); });
    MODEL_FACES[d.id] = a;
  }
  if (d.cross) MODEL_CROSS[d.id] = Int16Array.from([textureLayer(d.cross.tex), d.cross.lo, d.cross.hi, d.cross.y0, d.cross.y1]);
  if (d.shape === 'ladder') CLIMBABLE[d.id] = 1;
  if (d.shape === 'fence') CONNECT[d.id] = CONNECT_FENCE;
  if (d.shape === 'pane') CONNECT[d.id] = CONNECT_PANE;
  if (d.shape === 'gate' && d.facing) GATE_AXIS[d.id] = d.facing === 'n' || d.facing === 's' ? 1 : 2;
  const partial = d.collision !== null && d.shape !== 'slab' && d.shape !== 'stairs' && d.id !== RUNE_TABLE;
  SPAWN_FLOOR[d.id] = d.solid && !partial && !CONNECT[d.id] ? 1 : 0;
}

// ---- connected shapes (fences and panes). Mask bits: 1 north, 2 east, 4 south, 8 west.
export const MASK_N = 1, MASK_E = 2, MASK_S = 4, MASK_W = 8;
/** Does a fence/pane reach toward neighbour `nb` lying in direction `dir`? */
export function connectsTo(self: number, nb: number, dir: Facing): boolean {
  const k = CONNECT[self];
  if (!k || nb === 255) return false;
  if (CONNECT[nb] === k) return true;
  if (IS_OPAQUE[nb]) return true;
  if (k === CONNECT_FENCE) return GATE_AXIS[nb] === (dir === 'e' || dir === 'w' ? 1 : 2);
  return nb === GLASS;
}
export function connectMask(self: number, n: number, e: number, s: number, w: number): number {
  return (connectsTo(self, n, 'n') ? MASK_N : 0) | (connectsTo(self, e, 'e') ? MASK_E : 0)
    | (connectsTo(self, s, 's') ? MASK_S : 0) | (connectsTo(self, w, 'w') ? MASK_W : 0);
}
/** Mask of a connected block at (x, y, z) using a block lookup. */
export function connectMaskAt(get: (x: number, y: number, z: number) => number, id: number, x: number, y: number, z: number): number {
  return connectMask(id, get(x, y, z - 1), get(x + 1, y, z), get(x, y, z + 1), get(x - 1, y, z));
}
function fenceModel(m: number): number[] {
  const b = [6, 0, 6, 10, 16, 10];
  if (m & MASK_N) b.push(7, 12, 0, 9, 15, 6, 7, 6, 0, 9, 9, 6);
  if (m & MASK_S) b.push(7, 12, 10, 9, 15, 16, 7, 6, 10, 9, 9, 16);
  if (m & MASK_E) b.push(10, 12, 7, 16, 15, 9, 10, 6, 7, 16, 9, 9);
  if (m & MASK_W) b.push(0, 12, 7, 6, 15, 9, 0, 6, 7, 6, 9, 9);
  return b;
}
function fenceCollision(m: number): number[] {
  const b = [6, 0, 6, 10, 24, 10];
  if (m & MASK_N) b.push(6, 0, 0, 10, 24, 6);
  if (m & MASK_S) b.push(6, 0, 10, 10, 24, 16);
  if (m & MASK_E) b.push(10, 0, 6, 16, 24, 10);
  if (m & MASK_W) b.push(0, 0, 6, 6, 24, 10);
  return b;
}
function paneModel(m: number): number[] {
  const ns = (m & (MASK_N | MASK_S)) !== 0, ew = (m & (MASK_E | MASK_W)) !== 0;
  if (!ns && !ew) return [7, 0, 7, 9, 16, 9];
  const b: number[] = [];
  if (ns) b.push(7, 0, m & MASK_N ? 0 : 7, 9, 16, m & MASK_S ? 16 : 9);
  if (ew && !ns) b.push(m & MASK_W ? 0 : 7, 0, 7, m & MASK_E ? 16 : 9, 16, 9);
  else if (ew) {
    if (m & MASK_W) b.push(0, 0, 7, 7, 16, 9);
    if (m & MASK_E) b.push(9, 0, 7, 16, 16, 9);
  }
  return b;
}
/** [kind][mask] model boxes (1/16), collision boxes (block units) and selection box. */
export const CONNECT_MODEL: Int8Array[][] = [[], [], []];
export const CONNECT_COLLIDE: Float32Array[][] = [[], [], []];
export const CONNECT_SELECT: number[][][] = [[], [], []];
for (let m = 0; m < 16; m++) {
  for (const k of [CONNECT_FENCE, CONNECT_PANE]) {
    const model = k === CONNECT_FENCE ? fenceModel(m) : paneModel(m);
    const col = k === CONNECT_FENCE ? fenceCollision(m) : model;
    CONNECT_MODEL[k][m] = Int8Array.from(model);
    CONNECT_COLLIDE[k][m] = Float32Array.from(col, (v) => v / 16);
    const lo = k === CONNECT_FENCE ? 6 : 7, hi = 16 - lo;
    CONNECT_SELECT[k][m] = [m & MASK_W ? 0 : lo / 16, 0, m & MASK_N ? 0 : lo / 16, m & MASK_E ? 1 : hi / 16, 1, m & MASK_S ? 1 : hi / 16];
  }
}
/** Selection box of the block at a position (connected shapes depend on their neighbours). */
export function selectionAt(get: (x: number, y: number, z: number) => number, id: number, x: number, y: number, z: number): number[] {
  const k = CONNECT[id];
  if (k) return CONNECT_SELECT[k][connectMaskAt(get, id, x, y, z)];
  return byId[id]?.selection ?? FULL;
}
/** Collision boxes (block units) at a position; null = full cube. Only meaningful for solid blocks. */
export function collisionAt(get: (x: number, y: number, z: number) => number, id: number, x: number, y: number, z: number): Float32Array | null {
  const k = CONNECT[id];
  if (k) return CONNECT_COLLIDE[k][connectMaskAt(get, id, x, y, z)];
  return COLLISION[id];
}

// unknown ids (and UNLOADED) behave like opaque stone so corrupt data never produces holes
for (let i = 0; i < BLOCK_LIMIT; i++) {
  if (byId[i]) continue;
  IS_OPAQUE[i] = 1; IS_SOLID[i] = 1; RENDER[i] = RENDER_CUBE; LIGHT_OPACITY[i] = 15;
  FACE_LAYER.fill(0, i * 6, i * 6 + 6);
}
export { WATER_LAYER };
