import { WILD_ELEMENT, effectiveness, type Element } from '../entities/Elements';
import type { WildKind } from '../entities/Wildling';

/**
 * WILDLING BATTLES (2.40): the rules, with nothing of the world in them. ORIGINAL design.
 * Two creatures take turns. Each has an element move (nearly half as hard again, or a good deal softer, by the 2.29 chart; and it can miss), a plain
 * knock that always lands, and a brace that halves the next blow and sharpens the next element move.
 */
export type Move = 'element' | 'knock' | 'brace';
export const MAX_LEVEL = 10;
export const MOVE_NAME: Record<WildKind, string> = {
  emberling: 'Cinder Puff', mossback: 'Leaf Tumble', stormkit: 'Crackle Hop', shellsnap: 'Bubble Nip', pinecub: 'Frosty Roll', lanternling: 'Pebble Flash', bogfrog: 'Mud Splash',
};
/** Experience a Wildling needs to go from this level to the next. */
export const xpFor = (level: number): number => 8 + level * 6;
/** Experience for winning against a creature of this level. */
export const xpWon = (level: number): number => 6 + level * 4;

export interface Fighter { kind: WildKind; name: string; element: Element; level: number; max: number; hp: number; braced: boolean; sharp: boolean }
export const maxHp = (level: number): number => 24 + level * 3;
export function fighter(kind: WildKind, name: string, level: number, part = 1): Fighter {
  const max = maxHp(level);
  return { kind, name, element: WILD_ELEMENT[kind], level, max, hp: Math.max(1, Math.round(max * part)), braced: false, sharp: false };
}

export interface Blow { move: Move; hit: boolean; damage: number; strength: number }
/** One turn: changes both fighters and says what happened. */
export function act(a: Fighter, d: Fighter, move: Move, rnd: () => number = Math.random): Blow {
  a.braced = false;
  if (move === 'brace') { a.braced = true; a.sharp = true; return { move, hit: true, damage: 0, strength: 1 }; }
  const power = 5 + a.level * 0.6, strength = move === 'element' ? effectiveness(a.element, d.element) : 1;
  const hit = move === 'knock' || rnd() < 0.9;
  let damage = 0;
  if (hit) {
    damage = power * (move === 'knock' ? 0.85 : (strength > 1 ? 1.4 : strength < 1 ? 0.6 : 1) * (a.sharp ? 1.6 : 1)) * (0.9 + rnd() * 0.2) * (d.braced ? 0.5 : 1);
    damage = Math.max(1, Math.round(damage));
    d.hp = Math.max(0, d.hp - damage);
  }
  if (move === 'element') a.sharp = false;
  return { move, hit, damage, strength };
}

/** What the other side does: it knows its element chart, but not always. */
export function choose(a: Fighter, d: Fighter, rnd: () => number = Math.random): Move {
  const s = effectiveness(a.element, d.element), r = rnd();
  if (a.sharp) return s < 1 && r < 0.5 ? 'knock' : 'element';
  if (r < 0.14) return 'brace';
  return r < 0.14 + (s > 1 ? 0.7 : s < 1 ? 0.18 : 0.46) ? 'element' : 'knock';
}

/** Adds experience; returns how many levels were gained. */
export function gain(w: { level: number; xp: number }, xp: number): number {
  let up = 0;
  w.xp += xp;
  while (w.level < MAX_LEVEL && w.xp >= xpFor(w.level)) { w.xp -= xpFor(w.level); w.level++; up++; }
  if (w.level >= MAX_LEVEL) w.xp = 0;
  return up;
}
