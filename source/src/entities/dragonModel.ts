/**
 * 2.35: the Dragon's model: a long-necked, winged creature you can sit on, coloured by element.
 * An original design. Pivots are in the parent's space and boxes are relative to their pivot (see
 * BoxModel); the front is +z and the left side is +x, like every other creature here.
 */
import type { Element } from './Elements';
import { BuiltModel, PartDef, buildModel } from './BoxModel';

export const DRAGON_SCALE = 1.3;

/** Colours per element. */
const PALETTES: Record<Element, { body: string; belly: string; wing: string; glow: string; horn: string }> = {
  fire:     { body: '#c43030', belly: '#f0a040', wing: '#8b1a1a', glow: '#ff9a20', horn: '#3d1010' },
  water:    { body: '#2a70b8', belly: '#80c8e8', wing: '#184a88', glow: '#50e0ff', horn: '#0a2040' },
  grass:    { body: '#3a8c3a', belly: '#a0d880', wing: '#236023', glow: '#c0ff60', horn: '#4a3a20' },
  electric: { body: '#d0b028', belly: '#f4e890', wing: '#8c6a14', glow: '#fff860', horn: '#403010' },
  ice:      { body: '#90c4e0', belly: '#e0f2fa', wing: '#5090b4', glow: '#f0ffff', horn: '#3a6880' },
  stone:    { body: '#84807c', belly: '#b8b0a0', wing: '#565250', glow: '#e0c890', horn: '#302e2c' },
  air:      { body: '#d8d4ea', belly: '#ffffff', wing: '#a8b4e4', glow: '#ffe9a8', horn: '#8a84b0' },
};

function dragonParts(element: Element, second: Element | null): PartDef[] {
  // 2.41: a mixed dragon has its first element's hide and its second's wings, crest, eyes and horns
  const c = second ? { ...PALETTES[element], wing: PALETTES[second].wing, glow: PALETTES[second].glow, horn: PALETTES[second].horn } : PALETTES[element];
  const parts: PartDef[] = [
    { name: 'body', size: [10, 8, 18], pivot: [0, 12, 0], from: [-5, -4, -9], base: c.body, noise: 0.08 },
    { name: 'belly', size: [8, 1, 16], pivot: [0, -4, 0], from: [-4, -0.6, -8], base: c.belly, parent: 'body' },
    { name: 'neck', size: [5, 5, 10], pivot: [0, 1, 8], from: [-2.5, -2.5, 0], base: c.body, noise: 0.08, parent: 'body' },
    { name: 'head', size: [7, 6, 7], pivot: [0, 0, 9], from: [-3.5, -3, -1], base: c.body, noise: 0.08, parent: 'neck' },
    { name: 'snout', size: [5, 3, 5], pivot: [0, -0.5, 6], from: [-2.5, -1.5, 0], base: c.body, noise: 0.06, parent: 'head' },
    { name: 'jaw', size: [5, 1, 6], pivot: [0, -2, 5], from: [-2.5, -1, 0], base: c.belly, parent: 'head' },
    { name: 'eyeL', size: [1, 2, 2], pivot: [3, 1, 3], from: [0, -1, -1], base: c.glow, noise: 0, parent: 'head' },
    { name: 'eyeR', size: [1, 2, 2], pivot: [-3, 1, 3], from: [-1, -1, -1], base: c.glow, noise: 0, parent: 'head' },
    { name: 'hornL', size: [1, 6, 1], pivot: [2, 2.5, 0], from: [-0.5, 0, -0.5], base: c.horn, parent: 'head' },
    { name: 'hornR', size: [1, 6, 1], pivot: [-2, 2.5, 0], from: [-0.5, 0, -0.5], base: c.horn, parent: 'head' },
    { name: 'wingL', size: [14, 1, 13], pivot: [4.5, 3, 2], from: [0, -0.5, -9], base: c.wing, noise: 0.1, parent: 'body' },
    { name: 'wingTipL', size: [12, 1, 9], pivot: [14, 0, 0], from: [0, -0.5, -7], base: c.wing, noise: 0.1, parent: 'wingL' },
    { name: 'wingR', size: [14, 1, 13], pivot: [-4.5, 3, 2], from: [-14, -0.5, -9], base: c.wing, noise: 0.1, parent: 'body' },
    { name: 'wingTipR', size: [12, 1, 9], pivot: [-14, 0, 0], from: [-12, -0.5, -7], base: c.wing, noise: 0.1, parent: 'wingR' },
    { name: 'tail1', size: [6, 5, 9], pivot: [0, 1, -8], from: [-3, -2.5, -9], base: c.body, noise: 0.08, parent: 'body' },
    { name: 'tail2', size: [4, 3, 9], pivot: [0, 0, -8.5], from: [-2, -1.5, -9], base: c.body, noise: 0.08, parent: 'tail1' },
    { name: 'tail3', size: [2, 2, 8], pivot: [0, 0, -8.5], from: [-1, -1, -8], base: c.body, noise: 0.08, parent: 'tail2' },
    { name: 'tailFin', size: [6, 1, 4], pivot: [0, 0, -7], from: [-3, -0.5, -4], base: c.glow, parent: 'tail3' },
    // the saddle (shown only when it wears one)
    { name: 'saddle', size: [11, 1, 7], pivot: [0, 4, 0], from: [-5.5, -0.2, -3], base: '#8c562e', parent: 'body' },
    { name: 'saddleBack', size: [8, 2, 1], pivot: [0, 0.8, -3], from: [-4, 0, 0], base: '#643a1c', parent: 'saddle' },
  ];
  // armour (one set shows): a breastplate and flank plates on the body, and a brow plate
  for (const [t, m, d] of [['iron', '#c8ccd2', '#8a9098'], ['gold', '#f0c848', '#b08420'], ['diamond', '#6ee0dc', '#30a0a4']] as const) {
    parts.push({ name: `armour_${t}`, size: [12, 7, 6], pivot: [0, 0.4, 5.5], from: [-6, -4, -2.4], base: m, parent: 'body',
      paint: (p) => { for (const f of ['front', 'left', 'right'] as const) { p.px(f, 0, 6, d, f === 'front' ? 12 : 6, 1); p.px(f, 0, 0, d, f === 'front' ? 12 : 6, 1); } } });
    parts.push({ name: `armourRump_${t}`, size: [12, 6, 5], pivot: [0, 0.6, -6], from: [-6, -3.4, -2.5], base: m, parent: 'body',
      paint: (p) => { for (const f of ['left', 'right'] as const) p.px(f, 0, 5, d, 5, 1); } });
    parts.push({ name: `armourHead_${t}`, size: [8, 2, 6], pivot: [0, 2, 2], from: [-4, 0, -2], base: m, parent: 'head',
      paint: (p) => p.px('front', 3, 0, d, 2, 2) });
  }
  // crest: down the neck and tail (the back is kept clear for the rider)
  for (const [i, z] of [2, 6].entries()) parts.push({ name: `crestN${i}`, size: [1, 3, 2], pivot: [0, 2.3, z], from: [-0.5, 0, -1], base: c.glow, parent: 'neck' });
  for (const [i, z] of [-2, -6].entries()) parts.push({ name: `crestT${i}`, size: [1, 3, 2], pivot: [0, 2.3, z], from: [-0.5, 0, -1], base: c.glow, parent: 'tail1' });
  for (const [name, x, z] of [['legFL', 4, 6], ['legFR', -4, 6], ['legBL', 4, -6], ['legBR', -4, -6]] as const) {
    parts.push({ name, size: [3, 9, 3], pivot: [x, -3, z], from: [-1.5, -9, -1.5], base: c.body, noise: 0.08, parent: 'body' });
  }
  return parts;
}

const built = new Map<string, BuiltModel>();
/** The model of a dragon of this element (built once each). */
export function dragonModel(element: Element, second: Element | null = null): BuiltModel {
  const key = `${element}+${second ?? ''}`;
  let m = built.get(key);
  if (!m) {
    m = buildModel(dragonParts(element, second), 128, 128, 808);
    m.parts.get('hornL')!.rotation.x = m.parts.get('hornR')!.rotation.x = -0.8;
    m.root.scale.setScalar(DRAGON_SCALE);
    built.set(key, m);
  }
  return m;
}
