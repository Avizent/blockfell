import { RecipeManager } from './RecipeManager';
import { DYE_COLORS, DYE_RGB, DyeColor, DYE_MIXES, woolKey } from '../world/dyes';
import { cloneStack, type ItemStack, type Slot } from '../inventory/ItemStack';

export const recipes = new RecipeManager();

const shaped = (pattern: string[], key: Record<string, string>, id: string, count = 1) =>
  recipes.add({ type: 'shaped', pattern, key, result: { id, count } });
const shapeless = (ingredients: string[], id: string, count = 1) =>
  recipes.add({ type: 'shapeless', ingredients, result: { id, count } });

shapeless(['log'], 'planks', 4);
shapeless(['birch_log'], 'planks', 4);
shapeless(['spruce_log'], 'planks', 4);
shaped(['P', 'P'], { P: 'planks' }, 'stick', 4);
shaped(['PP', 'PP'], { P: 'planks' }, 'crafting_table');
shaped(['C', 'S'], { C: 'coal', S: 'stick' }, 'torch', 4);
shaped(['PPP', 'P P', 'PPP'], { P: 'planks' }, 'chest');
shaped(['CCC', 'C C', 'CCC'], { C: 'cobblestone' }, 'furnace');
shaped(['SS', 'SS'], { S: 'sand' }, 'sandstone');
shaped(['SS', 'SS'], { S: 'stone' }, 'stone_bricks', 4);
shaped(['SS', 'SS'], { S: 'string' }, 'wool');
shaped([' TS', 'T S', ' TS'], { T: 'stick', S: 'string' }, 'bow');
shaped(['F', 'S', 'E'], { F: 'flint', S: 'stick', E: 'feather' }, 'arrow', 4);
// ---- 2.3 snow day, pets and farm animals
shaped(['SS', 'SS'], { S: 'snowball' }, 'snow');
shaped([' I', 'I '], { I: 'iron_ingot' }, 'shears');
shapeless(['string', 'leather'], 'name_tag');
shaped(['S  ', 'PPP', 'S S'], { S: 'stick', P: 'planks' }, 'sledge');
// ---- 1.6 boats and fishing
shaped(['P P', 'PPP'], { P: 'planks' }, 'boat');
shaped(['  T', ' TS', 'T S'], { T: 'stick', S: 'string' }, 'fishing_rod');

const TOOL_MATS: [string, string][] = [['wooden', 'planks'], ['stone', 'cobblestone'], ['iron', 'iron_ingot'], ['diamond', 'diamond']];
// 2.21: the Shield (planks around an iron ingot)
shaped(['PIP', 'PPP', ' P '], { P: 'planks', I: 'iron_ingot' }, 'shield');
for (const [p, m] of TOOL_MATS) {
  shaped(['MMM', ' S ', ' S '], { M: m, S: 'stick' }, `${p}_pickaxe`);
  shaped(['MM', 'MS', ' S'], { M: m, S: 'stick' }, `${p}_axe`);
  shaped(['M', 'S', 'S'], { M: m, S: 'stick' }, `${p}_shovel`);
  shaped(['M', 'M', 'S'], { M: m, S: 'stick' }, `${p}_sword`);
}
for (const [p, m] of [['leather', 'leather'], ['iron', 'iron_ingot']]) {
  shaped(['MMM', 'M M'], { M: m }, `${p}_helmet`);
  shaped(['M M', 'MMM', 'MMM'], { M: m }, `${p}_chestplate`);
  shaped(['MMM', 'M M', 'M M'], { M: m }, `${p}_leggings`);
  shaped(['M M', 'M M'], { M: m }, `${p}_boots`);
}

// ---- 1.1
const SLAB_MATS: [string, string][] = [['oak', 'planks'], ['cobblestone', 'cobblestone'], ['stone', 'stone'], ['stone_brick', 'stone_bricks'], ['sandstone', 'sandstone'], ['brick', 'bricks']];
for (const [key, mat] of SLAB_MATS) {
  shaped(['MMM'], { M: mat }, `${key}_slab`, 6);
  if (key !== 'stone') shaped(['M  ', 'MM ', 'MMM'], { M: mat }, `${key}_stairs`, 4);
}
shaped(['PP', 'PP', 'PP'], { P: 'planks' }, 'oak_door', 3);
shaped(['WWW', 'PPP'], { W: 'wool', P: 'planks' }, 'bed');
shaped(['I I', ' I '], { I: 'iron_ingot' }, 'bucket');
shaped([' R ', 'RIR', 'SSS'], { R: 'rune_shard', I: 'iron_ingot', S: 'stone_bricks' }, 'rune_table');

// ---- 1.2: farming and villages
for (const [p, m] of TOOL_MATS) shaped(['MM', ' S', ' S'], { M: m, S: 'stick' }, `${p}_hoe`);
shaped(['WWW'], { W: 'wheat' }, 'bread');
shaped(['WWW', 'WWW', 'WWW'], { W: 'wheat' }, 'hay_bale');
shapeless(['hay_bale'], 'wheat', 9);
shapeless(['bone'], 'bone_meal', 3);
shaped(['P P', 'PWP', 'PPP'], { P: 'planks', W: 'wheat' }, 'grain_bin');
shaped([' I ', 'CFC', 'CCC'], { I: 'iron_ingot', C: 'cobblestone', F: 'furnace' }, 'forge');
shaped([' I ', 'SSS'], { I: 'iron_ingot', S: 'stone' }, 'mason_bench');
shaped(['FL', 'PP', 'PP'], { F: 'feather', L: 'leather', P: 'planks' }, 'scribe_desk');
shaped(['F F', 'PPP'], { F: 'flint', P: 'planks' }, 'fletching_bench');
// ---- 1.8: village life
shaped(['SPS', 'SIS', ' I '], { S: 'stick', P: 'planks', I: 'iron_ingot' }, 'bell');
shaped(['CC', 'PP', 'PP'], { C: 'coal', P: 'planks' }, 'map_table');

// ---- 1.4: decoration
shaped(['PSP', 'PSP'], { P: 'planks', S: 'stick' }, 'oak_fence', 3);
shaped(['SPS', 'SPS'], { P: 'planks', S: 'stick' }, 'oak_fence_gate');
shaped(['S S', 'SSS', 'S S'], { S: 'stick' }, 'ladder', 3);
shaped(['PPP', 'PPP'], { P: 'planks' }, 'oak_trapdoor', 2);
shaped(['GGG', 'GGG'], { G: 'glass' }, 'glass_pane', 16);
shaped(['PPP', 'PPP', ' S '], { P: 'planks', S: 'stick' }, 'sign', 3);
shaped([' I ', 'GTG', ' G '], { I: 'iron_ingot', G: 'glass', T: 'torch' }, 'lantern', 2);
for (const m of ['bricks', 'terracotta', 'orange_terracotta', 'yellow_terracotta', 'brown_terracotta', 'white_terracotta']) {
  shaped(['M M', ' M '], { M: m }, 'flower_pot');
}
for (const c of DYE_COLORS) shaped(['SSS', 'SWS', 'SSS'], { S: 'stick', W: woolKey(c) }, 'painting');

// dyes: flowers and a few other things give the base colours...
shapeless(['flower_red'], 'red_dye', 2);
shapeless(['flower_yellow'], 'yellow_dye', 2);
shapeless(['flower_blue'], 'blue_dye', 2);
shapeless(['flower_white'], 'white_dye', 2);
shapeless(['bone_meal'], 'white_dye');
shapeless(['ink_sac'], 'black_dye');
shapeless(['coal'], 'black_dye');
shapeless(['dead_bush'], 'brown_dye');
// (cactus smelts into green dye)
// ...and two dyes mix into a new one
for (const [a, b, out] of DYE_MIXES) shapeless([`${a}_dye`, `${b}_dye`], `${out}_dye`, 2);
shapeless(['black_dye', 'white_dye', 'white_dye'], 'light_gray_dye', 3);

// wool: any wool + a dye = wool of that colour; eight white wool around a dye = eight dyed
for (const c of DYE_COLORS) {
  for (const w of DYE_COLORS) if (w !== c) shapeless([woolKey(w), `${c}_dye`], woolKey(c));
  if (c !== 'white') shaped(['WWW', 'WDW', 'WWW'], { W: 'wool', D: `${c}_dye` }, woolKey(c), 8);
}

// ---- 1.10: Cinderstone without lava (worlds made before 1.7 have none), and Cinderstone Bricks
shaped(['SCS', 'CIC', 'SCS'], { S: 'stone', C: 'coal', I: 'iron_ingot' }, 'cinderstone', 4);
shaped(['CC', 'CC'], { C: 'cinderstone' }, 'cinderstone_bricks', 4);

// ---- 2.0: the Cinderdeep
shaped(['AA', 'AA'], { A: 'ashrock' }, 'ashrock_bricks', 4);
shaped([' G ', 'GEG', ' G '], { G: 'glass', E: 'ember' }, 'ember_lamp');
shaped(['E', 'S'], { E: 'ember', S: 'stick' }, 'torch', 8);
shaped([' S ', 'IOI', ' I '], { S: 'string', I: 'iron_ingot', O: 'fire_opal' }, 'cinder_charm');
// 2.0.1: four Glimmer Dust make the block again
shaped(['DD', 'DD'], { D: 'glimmer_dust' }, 'glimmerstone');

// ---- 2.1: armour stands, Ashboar meat (smelted in a furnace), and dyed leather armour (below)
shaped(['SSS', ' S ', 'SPS'], { S: 'stick', P: 'oak_slab' }, 'armour_stand');
shaped(['SSS', ' S ', 'SPS'], { S: 'stick', P: 'stone_slab' }, 'armour_stand');
// ---- 2.2: the Starhollow
shaped([' R ', 'GOG', ' R '], { R: 'rune_shard', G: 'glimmer_dust', O: 'fire_opal' }, 'star_lens');
shaped(['S S', 'SDS', 'S S'], { S: 'star_scale', D: 'drift_silk' }, 'star_wings');
shaped(['SS', 'SS'], { S: 'starstone' }, 'starstone_bricks', 4);
// 2.4: tracks, carts and parties
shaped(['I I', 'ISI', 'I I'], { I: 'iron_ingot', S: 'stick' }, 'rail', 16);
shaped(['I I', 'ISI', 'IAI'], { I: 'iron_ingot', S: 'stick', A: 'amber' }, 'boost_rail', 6);
shaped(['I I', 'ISI', 'IRI'], { I: 'iron_ingot', S: 'stick', R: 'red_dye' }, 'station_rail', 6);
shaped(['I I', 'III'], { I: 'iron_ingot' }, 'minecart');
shaped([' S ', 'W W', 'WWW'], { S: 'string', W: 'wool' }, 'party_bag');
// 2.5: bottles and the Brewing Stand
shaped(['G G', ' G '], { G: 'glass' }, 'glass_bottle', 3);
shaped([' I ', 'CCC'], { I: 'iron_ingot', C: 'cobblestone' }, 'brewing_stand');
shaped([' S ', ' W ', 'WWW'], { S: 'string', W: 'wool' }, 'party_hat');
shaped(['RYB', ' S '], { S: 'string', R: 'red_dye', Y: 'yellow_dye', B: 'blue_dye' }, 'balloons', 2);
shapeless(['string', 'red_dye', 'yellow_dye', 'blue_dye'], 'party_popper', 3);   // (after Balloons, which are the same things in a set shape)
shapeless(['string', 'blast_powder'], 'party_popper', 2);   // 2.9
shaped(['SSS', 'RYB'], { S: 'string', R: 'red_dye', Y: 'yellow_dye', B: 'blue_dye' }, 'bunting', 3);
shaped(['AAA', 'BTB', 'WWW'], { A: 'apple', B: 'bread', T: 'torch', W: 'wheat' }, 'cake');
shapeless(['starbloom'], 'purple_dye', 2);

/** The four leather armour pieces (2.1: they can be dyed). */
/** Things that can be dyed in the crafting grid: leather armour (2.1), and (2.4) Party Bags and Party Hats. */
export const LEATHER_PIECES = ['leather_helmet', 'leather_chestplate', 'leather_leggings', 'leather_boots', 'party_bag', 'party_hat'];

/**
 * Crafting that isn't a fixed recipe (2.1): a leather armour piece and one to eight
 * dyes anywhere in the grid give the piece in that colour (several dyes mix, kept
 * as bright as the dyes themselves); a dyed piece on its own is washed back to plain
 * leather. Wear and runes stay with the piece.
 */
export function specialCraft(grid: Slot[]): ItemStack | null {
  const wings = mendWings(grid);
  if (wings !== undefined) return wings;
  let piece: ItemStack | null = null;
  const dyes: [number, number, number][] = [];
  for (const s of grid) {
    if (!s) continue;
    if (LEATHER_PIECES.includes(s.id)) {
      if (piece) return null;
      piece = s;
    } else if (s.id.endsWith('_dye') && (s.id.slice(0, -4) as DyeColor) in DYE_RGB) dyes.push(DYE_RGB[s.id.slice(0, -4) as DyeColor]);
    else return null;
  }
  if (!piece) return null;
  const out = cloneStack(piece)!;
  out.count = 1;
  if (!dyes.length) {
    if (piece.color === undefined) return null;
    delete out.color;
    return out;
  }
  out.color = mixDyes(dyes);
  return out;
}

/** Average of the dye colours, scaled back up to their average brightness. */
export function mixDyes(dyes: [number, number, number][]): number {
  let r = 0, g = 0, b = 0, peak = 0;
  for (const [dr, dg, db] of dyes) { r += dr; g += dg; b += db; peak += Math.max(dr, dg, db); }
  const n = dyes.length;
  r /= n; g /= n; b /= n; peak /= n;
  const m = Math.max(r, g, b) || 1;
  const k = peak / m;
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (c(r) << 16) | (c(g) << 8) | c(b);
}

/**
 * 2.2: worn Starwings and one to three Star Scales give the wings back mended, a
 * third of their full wear for each scale. (undefined: the grid isn't wings and scales)
 */
function mendWings(grid: Slot[]): ItemStack | null | undefined {
  let wings: ItemStack | null = null, scales = 0;
  for (const s of grid) {
    if (!s) continue;
    if (s.id === 'star_wings') { if (wings) return undefined; wings = s; } else if (s.id === 'star_scale') scales++;
    else return undefined;
  }
  if (!wings || scales === 0 || scales > 3) return undefined;
  if (!wings.damage) return null;
  const out = cloneStack(wings)!;
  out.count = 1;
  const left = Math.max(0, (wings.damage ?? 0) - scales * 144);
  if (left > 0) out.damage = left; else delete out.damage;
  return out;
}

// 2.6: spears, the crossbow and flame arrows
for (const [mat, id] of [['planks', 'wooden_spear'], ['cobblestone', 'stone_spear'], ['iron_ingot', 'iron_spear']] as const) shaped(['  M', ' S ', 'S  '], { M: mat, S: 'stick' }, id);
shaped(['SIS', 'TST'], { S: 'stick', I: 'iron_ingot', T: 'string' }, 'crossbow');
shapeless(['ember', 'arrow', 'arrow', 'arrow', 'arrow'], 'flame_arrow', 4);

// 2.7: riding
shaped(['LLL', 'LIL'], { L: 'leather', I: 'iron_ingot' }, 'saddle');
shapeless(['stick', 'string', 'ember'], 'ember_lure');

// 2.8: Spore Isle and the Trident
shapeless(['sporecap', 'sporecap', 'sporecap', 'carrot'], 'spore_stew');
shaped([' S ', 'SGS', ' S '], { S: 'sporecap', G: 'glass' }, 'spore_lamp');
shaped(['I I', 'III', ' S '], { I: 'iron_ingot', S: 'stick' }, 'trident');
shaped(['SS', 'SS'], { S: 'spore_stem' }, 'planks', 4);
// 2.8.1: the Spore Compass
shaped([' I ', 'ISI', ' I '], { I: 'iron_ingot', S: 'sporecap' }, 'spore_compass');

// 2.10: Moth Wings, Fireworks, Spring Pads and Fish Jars
shaped(['S S', 'STS'], { S: 'moth_silk', T: 'string' }, 'moth_wings');
shapeless(['blast_powder', 'stick', 'string'], 'firework', 3);
shaped(['LLL', 'TIT', 'PPP'], { L: 'leather', T: 'string', I: 'iron_ingot', P: 'planks' }, 'spring_pad', 2);
shaped(['G G', 'G G', 'GGG'], { G: 'glass' }, 'fish_jar', 2);

// 2.11: Lightning Rod, Tune Box, Jukebox, Note Block, discs and the Weather Glass
shaped(['A', 'I', 'I'], { A: 'amber', I: 'iron_ingot' }, 'lightning_rod');
shaped(['PPP', 'PAP', 'PPP'], { P: 'planks', A: 'amber' }, 'tune_box');
shaped(['PPP', 'PIP', 'PPP'], { P: 'planks', I: 'iron_ingot' }, 'jukebox');
shaped(['PPP', 'PSP', 'PPP'], { P: 'planks', S: 'string' }, 'note_block');
shaped([' C ', 'CAC', ' C '], { C: 'coal', A: 'amber' }, 'blank_disc', 2);
shaped(['G', 'A', 'I'], { G: 'glass', A: 'amber', I: 'iron_ingot' }, 'weather_glass');

// ---- 2.17: Capture Orbs and the Creature Ledger
shaped([' A ', 'ATA', ' A '], { A: 'amber', T: 'tide_shard' }, 'capture_orb', 3);
// 2.29: typed Capture Orbs - a Capture Orb and one element ingredient
shapeless(['capture_orb', 'ember_lure'], 'fire_orb');
shapeless(['capture_orb', 'tide_shard'], 'water_orb');
shapeless(['capture_orb', 'wheat_seeds'], 'grass_orb');
shapeless(['capture_orb', 'redstone'], 'electric_orb');
shapeless(['capture_orb', 'snowball'], 'ice_orb');
shapeless(['capture_orb', 'flint'], 'stone_orb');
shapeless(['leather', 'feather', 'amber'], 'creature_ledger');

// ---- 2.16: Carpets (two wool make three) and Banners (six wool and a stick)
for (const c of DYE_COLORS) {
  shaped(['WW'], { W: woolKey(c) }, `carpet_${c}`, 3);
  shaped(['WWW', 'WWW', ' S '], { W: woolKey(c), S: 'stick' }, `banner_${c}`);
}

// ---- 2.26: festive decorations (a wreath, candy canes, stockings, snow globes, snowmen, lights, bulbs, fireplaces, gift boxes)
shaped([' L ', 'LRL', ' L '], { L: 'spruce_leaves', R: 'red_dye' }, 'wreath');
shapeless(['red_dye', 'snowball'], 'candy_cane', 2);
shaped(['RR', 'R ', 'RW'], { R: woolKey('red'), W: 'snowball' }, 'stocking');
shaped([' G ', 'GSG', 'PPP'], { G: 'glass', S: 'snowball', P: 'planks' }, 'snow_globe');
shaped(['S', 'S', 'S'], { S: 'snowball' }, 'snowman');
shapeless(['string', 'glass'], 'string_lights', 4);
shapeless(['glass', 'red_dye'], 'festive_bulb', 2);
shaped(['SSS', 'SCS', 'SSS'], { S: 'stone_bricks', C: 'coal' }, 'fireplace');
shaped(['WWW', 'WRW', 'WWW'], { W: woolKey('red'), R: 'string' }, 'gift_box');

// ---- 2.27: Santa Hat, ornaments, and a potted spruce (bonemeal on it makes a Christmas Tree)
shaped(['RRR', 'RWR'], { R: woolKey('red'), W: 'wool' }, 'santa_hat');
for (const c of ['red', 'green', 'blue', 'yellow', 'white', 'purple']) shapeless([`${c}_dye`, 'amber'], `ornament_${c}`, 2);
shapeless(['flower_pot', 'spruce_leaves'], 'potted_spruce');
// ---- 2.34: Sky Rockets and Burst Charges
shapeless(['blast_powder', 'stick', 'string', 'feather'], 'sky_rocket', 2);   // 2.37: a feather, or it was only ever a Firework
shapeless(['blast_powder', 'flint'], 'charge_ball', 2);
shapeless(['blast_powder', 'gold_ingot'], 'charge_star', 2);
shapeless(['blast_powder', 'bone_meal'], 'charge_burst', 2);
shapeless(['blast_powder', 'iron_ingot'], 'charge_ring', 2);
shapeless(['blast_powder', 'feather'], 'charge_willow', 2);
// ---- 2.35: Dragon items
shapeless(['apple', 'gold_ingot', 'raw_beef', 'amber'], 'dragon_treat', 2);
shaped(['LLL', 'LSL', 'L L'], { L: 'leather', S: 'saddle' }, 'dragon_saddle');
// ---- 2.37: more powder sends a Sky Rocket higher; coal gives a charge trails, amber makes it twinkle
shapeless(['blast_powder', 'blast_powder', 'stick', 'string', 'feather'], 'sky_rocket_2', 2);
shapeless(['blast_powder', 'blast_powder', 'blast_powder', 'stick', 'string', 'feather'], 'sky_rocket_3', 2);
for (const k of ['ball', 'star', 'burst', 'ring', 'willow']) {
  shapeless([`charge_${k}`, 'coal'], `charge_${k}_trail`);
  shapeless([`charge_${k}`, 'amber'], `charge_${k}_twinkle`);
  shapeless([`charge_${k}_trail`, 'amber'], `charge_${k}_trail_twinkle`);
  shapeless([`charge_${k}_twinkle`, 'coal'], `charge_${k}_trail_twinkle`);
  shapeless([`charge_${k}`, 'coal', 'amber'], `charge_${k}_trail_twinkle`);
}
// signals: a switch, a line of redstone dust, a Launcher
shaped(['S', 'C'], { S: 'stick', C: 'cobblestone' }, 'lever');
shapeless(['stone'], 'stone_button');
shaped(['SS'], { S: 'stone' }, 'pressure_plate');
shaped(['CCC', 'CBC', 'CRC'], { C: 'cobblestone', B: 'bow', R: 'redstone' }, 'launcher');
// ---- 2.44: an altar for a church of your own (dear on purpose)
shaped(['GDG', 'GSG', 'SSS'], { G: 'gold_ingot', D: 'diamond', S: 'sandstone' }, 'church_altar');
// ---- 2.43: hives, honey, turtles
shaped(['PPP', 'HHH', 'PPP'], { P: 'planks', H: 'honeycomb' }, 'bee_hive');
shaped(['S', 'H'], { S: 'string', H: 'honeycomb' }, 'wax_candle', 2);
shapeless(['pusher', 'honeycomb'], 'sticky_pusher');
shapeless(['honey', 'wheat', 'wheat'], 'honey_cake', 2);
shaped(['SSS', 'S S'], { S: 'turtle_scale' }, 'shell_cap');
// ---- 2.41: a Race Post: a chequered flag
shaped(['SWB', 'S  ', 'C  '], { S: 'stick', W: 'wool', B: woolKey('black'), C: 'cobblestone' }, 'race_post');
// ---- 2.40: Wildling battles
shaped(['SR', 'SW', 'S '], { S: 'stick', R: woolKey('red'), W: 'wool' }, 'battle_flag');
// ---- 2.39: more for signals
shaped(['II', 'II', 'II'], { I: 'iron_ingot' }, 'iron_door', 3);
shaped([' R ', 'RGR', ' R '], { R: 'redstone', G: 'glass' }, 'signal_lamp', 2);
shaped(['TRT', 'SSS'], { T: 'torch', R: 'redstone', S: 'stone' }, 'delay_block', 2);
shaped(['PPP', 'CIC', 'CRC'], { P: 'planks', C: 'cobblestone', I: 'iron_ingot', R: 'redstone' }, 'pusher');
shapeless(['pusher', 'string', 'string'], 'sticky_pusher');
shaped(['I I', 'ICI', ' I '], { I: 'iron_ingot', C: 'chest' }, 'collector');
// ---- 2.38: the garden
shapeless(['pumpkin'], 'pumpkin_seeds', 4);
shapeless(['melon_slice'], 'melon_seeds');
shaped(['MMM', 'MMM', 'MMM'], { M: 'melon_slice' }, 'melon');
shaped(['P', 'T'], { P: 'pumpkin', T: 'torch' }, 'pumpkin_lantern');
shapeless(['pumpkin', 'wheat', 'apple'], 'pumpkin_pie');
shapeless(['berries', 'berries', 'berries', 'wheat'], 'berry_tart');
shapeless(['berries', 'berries', 'stick'], 'berry_bush');
// ---- 2.36: the Air Orb, dragon training and armour
shapeless(['capture_orb', 'feather'], 'air_orb');
shapeless(['dragon_treat', 'rune_shard'], 'training_treat');
shaped([' G', 'B '], { G: 'gold_ingot', B: 'bone' }, 'dragon_whistle');
for (const [t, m] of [['iron', 'iron_ingot'], ['gold', 'gold_ingot'], ['diamond', 'diamond']]) shaped(['M M', 'MLM', 'M M'], { M: m, L: 'leather' }, `dragon_armour_${t}`);
