import type { WildKind } from './Wildling';
import type { MobType } from './mobModels';

/**
 * ELEMENTS (2.29) - six plain elements for Wildlings and some hostile creatures. ORIGINAL design.
 *
 * The type chart: each element BEATS two others. Against a beaten type an attack does double damage;
 * against an element that beats it, half. Everything else is neutral (x1).
 *
 *   Fire beats Grass, Ice     Water beats Fire, Stone     Grass beats Water, Stone
 *   Electric beats Water      Ice beats Grass            Stone beats Fire, Electric
 *
 * Each Wildling has one element. A Capture Orb can be crafted into a typed orb (Fire, Water, Grass, Electric,
 * Ice, Stone Orb). A typed orb catches more easily when its element beats the Wildling's, or matches it; it
 * catches less easily when the Wildling resists it.
 */
export type Element = 'fire' | 'water' | 'grass' | 'electric' | 'ice' | 'stone';
export const ELEMENTS: Element[] = ['fire', 'water', 'grass', 'electric', 'ice', 'stone'];
export const ELEMENT_NAME: Record<Element, string> = {
  fire: 'Fire', water: 'Water', grass: 'Grass', electric: 'Electric', ice: 'Ice', stone: 'Stone',
};

const BEATS: Record<Element, Element[]> = {
  fire: ['grass', 'ice'],
  water: ['fire', 'stone'],
  grass: ['water', 'stone'],
  electric: ['water'],
  ice: ['grass'],
  stone: ['fire', 'electric'],
};

/** Damage multiplier for `attack` against `defend`: 2 (super effective), 0.5 (resisted) or 1 (neutral). */
export function effectiveness(attack: Element, defend: Element | null | undefined): number {
  if (!defend) return 1;
  if (BEATS[attack].includes(defend)) return 2;
  if (BEATS[defend].includes(attack)) return 0.5;
  return 1;
}

/** Damage multiplier for an attack of element `attack` (null = no element, so x1). */
export function damageMultiplier(attack: Element | null, defend: Element | null): number {
  return attack ? effectiveness(attack, defend) : 1;
}

/** The element each Wildling has. */
export const WILD_ELEMENT: Record<WildKind, Element> = {
  emberling: 'fire',
  mossback: 'grass',
  stormkit: 'electric',
  shellsnap: 'water',
  pinecub: 'ice',
  lanternling: 'stone',
  bogfrog: 'water',
};

/** Hostile creatures that have an element. Anything not listed is neutral. */
const MOB_ELEMENT: Partial<Record<MobType, Element>> = {
  hound: 'fire', cinderling: 'fire', smoulderer: 'fire', ashboar: 'fire', lavastrider: 'fire',
  powderbug: 'ice', dustwalker: 'stone', sentinel: 'stone', hollowdrake: 'stone',
  guardian: 'water', deepwatcher: 'water', sporecap: 'grass', grovebear: 'grass',
};
export function mobElement(type: string): Element | null {
  return MOB_ELEMENT[type as MobType] ?? null;
}

/** The typed Capture Orbs, and the element each one carries. */
export const ORB_ELEMENT: Record<string, Element> = {
  fire_orb: 'fire', water_orb: 'water', grass_orb: 'grass', electric_orb: 'electric', ice_orb: 'ice', stone_orb: 'stone',
};
export function isCaptureOrb(id: string): boolean {
  return id === 'capture_orb' || id in ORB_ELEMENT;
}

/**
 * The catch-chance change for an orb of element `orb` against a Wildling of element `wild`:
 * +0.2 when the orb matches or beats the Wildling, -0.1 when the Wildling resists it, 0 for a plain orb.
 */
export function orbCatchBonus(orb: Element | null, wild: Element | null): number {
  if (!orb || !wild) return 0;
  if (orb === wild) return 0.2;
  const e = effectiveness(orb, wild);
  return e === 2 ? 0.2 : e === 0.5 ? -0.1 : 0;
}
