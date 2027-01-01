import type { Profession } from '../world/BlockRegistry';
import { mulberry32 } from '../core/rng';
import { ELEMENTS } from './Elements';

/**
 * VILLAGER TRADES
 * ---------------
 * Every profession has four levels (Novice to Expert). A villager starts with two
 * offers from its Novice pool and learns two more each time it levels up.
 * Offers are either "buy" (the villager pays Amber for goods) or "sell" (the
 * player pays Amber). Each offer can be used a limited number of times before
 * the villager needs to restock at its workstation.
 */
export interface Trade {
  cost: [string, number];
  cost2?: [string, number];
  result: [string, number];
  ench?: Record<string, number>;
  uses: number;
  maxUses: number;
  xp: number;        // villager experience per trade
  tier: number;      // 1..4, level that unlocked it
}

export const LEVEL_NAMES = ['Novice', 'Apprentice', 'Journeyman', 'Expert'];
/** Villager experience needed to reach level 2, 3 and 4. */
export const LEVEL_XP = [0, 10, 40, 90];
export const PROFESSION_NAMES: Record<Profession, string> = {
  farmer: 'Farmer', smith: 'Smith', mason: 'Mason', scribe: 'Scribe', fletcher: 'Fletcher', mapmaker: 'Mapmaker',
};

type O = { cost: [string, number]; cost2?: [string, number]; result: [string, number]; ench?: Record<string, number>; max?: number; always?: boolean };
const buy = (item: string, n: number, amber = 1, max = 16): O => ({ cost: [item, n], result: ['amber', amber], max });
const sell = (amber: number, item: string, n = 1, ench?: Record<string, number>, max = 12): O => ({ cost: ['amber', amber], result: [item, n], ench, max });
/** An offer every villager of the profession has at that level. */
const always = (o: O): O => ({ ...o, always: true });

const POOLS: Record<Profession, O[][]> = {
  farmer: [
    [buy('wheat', 18), buy('carrot', 15), sell(1, 'bread', 6), buy('wheat_seeds', 24)],
    [sell(1, 'apple', 4), sell(1, 'bone_meal', 12), sell(2, 'hay_bale', 3), sell(1, 'cooked_rabbit', 3)],
    [sell(1, 'cooked_porkchop', 3), sell(1, 'steak', 3), buy('raw_beef', 8), sell(3, 'grain_bin')],
    [sell(5, 'iron_hoe', 1, { sturdy: 3 }, 3), sell(2, 'bread', 16), sell(3, 'carrot', 32)],
  ],
  smith: [
    [buy('coal', 15), sell(3, 'iron_axe'), sell(2, 'iron_shovel'), buy('raw_iron', 6)],
    [buy('iron_ingot', 4), sell(5, 'iron_helmet', 1, undefined, 4), sell(4, 'iron_boots', 1, undefined, 4), sell(3, 'bucket')],
    [sell(9, 'iron_chestplate', 1, undefined, 3), sell(7, 'iron_leggings', 1, undefined, 3), sell(4, 'iron_sword'), sell(5, 'iron_pickaxe')],
    [sell(12, 'iron_pickaxe', 1, { swift: 2, sturdy: 1 }, 3), sell(14, 'iron_sword', 1, { keen: 2, sturdy: 1 }, 3), sell(16, 'iron_chestplate', 1, { warding: 2 }, 3)],
  ],
  mason: [
    [buy('stone', 16), sell(1, 'bricks', 10), sell(1, 'stone_bricks', 12), buy('cobblestone', 32)],
    [sell(1, 'glass', 6), sell(1, 'terracotta', 8), buy('sandstone', 16), sell(1, 'brick_stairs', 6)],
    [sell(1, 'orange_terracotta', 8), sell(1, 'stone_brick_slab', 12), sell(1, 'yellow_terracotta', 8), sell(1, 'flower_pot', 3)],
    [sell(3, 'lumen', 2, undefined, 8), sell(1, 'white_terracotta', 8), sell(2, 'brown_terracotta', 12)],
  ],
  scribe: [
    [buy('feather', 10), buy('leather', 6), sell(1, 'rune_shard', 2), buy('string', 12)],
    [sell(3, 'rune_shard', 5), sell(5, 'iron_boots', 1, { soft_landing: 2 }, 3), sell(6, 'rune_table', 1, undefined, 2), buy('bone', 16)],
    [sell(6, 'bow', 1, { might: 2 }, 3), sell(8, 'iron_helmet', 1, { warding: 2 }, 3), sell(2, 'torch', 16), sell(2, 'painting', 1)],
    [sell(12, 'iron_chestplate', 1, { warding: 3 }, 2), sell(10, 'iron_pickaxe', 1, { bounty: 2 }, 2), sell(6, 'rune_shard', 12, undefined, 4)],
  ],
  fletcher: [
    [buy('stick', 32), sell(1, 'arrow', 12), buy('flint', 10), buy('feather', 12)],
    [sell(2, 'bow'), buy('string', 10), sell(1, 'flint', 10), sell(2, 'arrow', 24)],
    [sell(6, 'bow', 1, { might: 1 }, 3), sell(3, 'arrow', 40)],
    [sell(12, 'bow', 1, { might: 3, sturdy: 2 }, 2), sell(8, 'bow', 1, { might: 2 }, 3)],
  ],
  // 1.8: the Mapmaker draws maps to the ruins, dungeons and villages around (the map is
  // drawn when you buy it: see Game.drawMap)
  mapmaker: [
    [always(sell(4, 'ruin_map', 1, undefined, 2)), buy('leather', 6), buy('feather', 10), buy('string', 12)],
    [always(sell(7, 'dungeon_map', 1, undefined, 2)), sell(1, 'torch', 12), buy('glass', 8), sell(2, 'ladder', 8)],
    [always(sell(5, 'village_map', 1, undefined, 2)), sell(2, 'painting'), sell(2, 'lantern', 2), sell(3, 'sign', 3)],
    [always(sell(8, 'treasure_map', 1, undefined, 3)), sell(9, 'dungeon_map', 1, undefined, 4), sell(4, 'map_table', 1, undefined, 3), sell(6, 'bell', 1, undefined, 2)],
  ],
};
const TRADE_XP = [2, 5, 10, 15];

/** Picks `n` distinct offers for a level from a seeded random source. */
export function tradesFor(p: Profession, level: number, rng: () => number, n = 2): Trade[] {
  const pool = POOLS[p][Math.max(0, Math.min(3, level - 1))];
  const fixed = pool.filter((o) => o.always);
  const picked = [...fixed, ...pool.filter((o) => !o.always).sort(() => rng() - 0.5)].slice(0, Math.max(n, fixed.length));
  return picked.map((o) => ({
    cost: o.cost, cost2: o.cost2, result: o.result, ench: o.ench, uses: 0, maxUses: o.max ?? 12,
    xp: TRADE_XP[level - 1], tier: level,
  }));
}

/** Villager level (1..4) for an amount of trading experience. */
export function levelForXp(xp: number): number {
  let l = 1;
  for (let i = 1; i < LEVEL_XP.length; i++) if (xp >= LEVEL_XP[i]) l = i + 1;
  return l;
}

// ---------------------------------------------------------------- 2.11 wandering trader
/**
 * The Wandering Trader (2.11): a visitor who sells everyday goods nobody else has (potatoes, milk)
 * and rare finds. Pays and charges in Amber. Offers are fixed for the visit and do not restock.
 */
const TRADER_ALWAYS: O[] = [
  sell(1, 'potato', 8, undefined, 6),
  sell(2, 'milk_bucket', 1, undefined, 3),
  buy('feather', 12, 1, 6),
];
const TRADER_GREEN: O[] = [   // 2.38: one thing for the garden, so older worlds can start too
  sell(1, 'pumpkin_seeds', 3, undefined, 3), sell(1, 'melon_seeds', 3, undefined, 3), sell(2, 'berry_bush', 2, undefined, 3), sell(1, 'sapling_oak', 3, undefined, 3), sell(1, 'sapling_birch', 3, undefined, 3), sell(1, 'sapling_spruce', 3, undefined, 3),
];
const TRADER_RARE: O[] = [
  sell(12, 'treasure_map', 1, undefined, 1),
  sell(9, 'disc_jig', 1, undefined, 1),
  sell(9, 'disc_lullaby', 1, undefined, 1),
  sell(9, 'disc_drift', 1, undefined, 1),
  sell(4, 'blank_disc', 2, undefined, 2),
  sell(3, 'fish_jar', 2, undefined, 3),
  sell(6, 'moth_silk', 3, undefined, 2),
  sell(4, 'firework', 8, undefined, 3),
  sell(14, 'spore_compass', 1, undefined, 1),
  sell(3, 'sporecap', 4, undefined, 3),
  sell(5, 'spring_pad', 2, undefined, 2),
  sell(6, 'rune_shard', 6, undefined, 2),
  sell(7, 'name_tag', 1, undefined, 2),
  sell(5, 'raw_ruby_carp', 2, undefined, 2),
  sell(8, 'lantern', 2, undefined, 2),
  buy('raw_glowfin', 3, 3, 4),
  buy('tide_shard', 2, 4, 3),
  buy('ink_sac', 6, 2, 3),
  sell(6, 'sponge', 2, undefined, 2),
];
export function traderTrades(rng: () => number): Trade[] {
  const rare = [...TRADER_RARE].sort(() => rng() - 0.5).slice(0, 4);
  return [...TRADER_ALWAYS, TRADER_GREEN[Math.floor(rng() * TRADER_GREEN.length)], ...rare].map((o) => ({
    cost: o.cost, cost2: o.cost2, result: o.result, ench: o.ench, uses: 0, maxUses: o.max ?? 4, xp: 2, tier: 1,
  }));
}

// ---------------------------------------------------------------- 2.24 biome trades
/**
 * Villagers with a biome look (2.21) also carry one offer that fits their home: a Swamp villager
 * deals in bog eels and spore caps, a Desert villager in cactus, a Jungle villager in bamboo.
 * One offer is added per level; the pick is seeded, so a villager always has the same one.
 */
const LOOK_OFFERS: Record<string, O[]> = {
  swamp: [sell(3, 'raw_bogeel', 2, undefined, 6), sell(2, 'sporecap', 4, undefined, 6), buy('raw_bogeel', 2, 2, 4)],
  desert: [sell(2, 'cactus', 4, undefined, 6), buy('cactus', 6, 2, 4)],
  jungle: [sell(2, 'bamboo', 8, undefined, 6), buy('bamboo', 10, 2, 4)],
  taiga: [sell(2, 'spruce_log', 6, undefined, 6), buy('spruce_log', 8, 2, 4), sell(3, 'snow', 4, undefined, 6)],
  // 2.27: elves trade gifts
  santa: [sell(2, 'candy_cane', 3, undefined, 8), sell(4, 'stocking', 2, undefined, 6), sell(4, 'gift_box', 1, undefined, 6), sell(5, 'snow_globe', 1, undefined, 4), sell(6, 'santa_hat', 1, undefined, 2), buy('candy_cane', 2, 1, 8)],
  elf: [sell(2, 'candy_cane', 2, undefined, 8), sell(3, 'stocking', 1, undefined, 6), sell(5, 'snow_globe', 1, undefined, 4), buy('candy_cane', 2, 1, 8)],
};

/** 2.28: Claus's wares - the festive goods, for Amber. Built from the same offer table as the looks. */
export function clausTrades(): Trade[] {
  return (LOOK_OFFERS.santa ?? []).map((o) => ({
    cost: o.cost, cost2: o.cost2, result: o.result, ench: o.ench, uses: 0, maxUses: o.max ?? 4, xp: 2, tier: 1,
  }));
}

/** The biome offer for a villager of this look at this level (null when the look has none). */
export function lookTradeFor(look: string | null, level: number, seed: number): Trade | null {
  const pool = look ? LOOK_OFFERS[look] : undefined;
  if (!pool) return null;
  const o = pool[Math.floor(mulberry32(seed + level * 131)() * pool.length)];
  return { cost: o.cost, cost2: o.cost2, result: o.result, ench: o.ench, uses: 0, maxUses: o.max ?? 12, xp: TRADE_XP[level - 1], tier: level };
}


// ---------------------------------------------------------------- 2.36 dragon trader
const DRAGON_GOODS: O[] = [
  sell(4, 'dragon_treat', 2, undefined, 6),
  sell(6, 'training_treat', 1, undefined, 8),
  sell(14, 'dragon_saddle', 1, undefined, 2),
  sell(5, 'sponge', 2, undefined, 4),
];
const DRAGON_RARE: O[] = [
  sell(6, 'dragon_whistle', 1, undefined, 1),
  sell(16, 'dragon_armour_iron', 1, undefined, 1),
  sell(24, 'dragon_armour_gold', 1, undefined, 1),
  { cost: ['amber', 24], cost2: ['diamond', 3], result: ['dragon_armour_diamond', 1], max: 1 },
  buy('gold_ingot', 3, 2, 6),
  buy('star_scale', 1, 4, 4),
];
const DRAGON_BUYS: O[] = [buy('raw_beef', 8, 2, 8), buy('raw_mutton', 8, 2, 8), buy('raw_porkchop', 8, 2, 8)];
/** What the Dragon Trader has: `eggs` different eggs (one of each), the everyday goods, two rarer things and one thing he buys. */
export function dragonTrades(rng: () => number, eggs: number): Trade[] {
  const pick = <V,>(from: V[], n: number): V[] => {
    const a = [...from], out: V[] = [];
    while (out.length < n && a.length) out.push(a.splice(Math.floor(rng() * a.length), 1)[0]);
    return out;
  };
  const eggOffers: O[] = pick(ELEMENTS, eggs).map((e) => ({ cost: ['amber', 20], cost2: ['gold_ingot', 4], result: [`dragon_egg_${e}`, 1], max: 1 }));
  return [...eggOffers, ...DRAGON_GOODS, ...pick(DRAGON_RARE, 2), ...pick(DRAGON_BUYS, 1)].map((o) => ({
    cost: o.cost, cost2: o.cost2, result: o.result, ench: o.ench, uses: 0, maxUses: o.max ?? 4, xp: 2, tier: 1,
  }));
}
