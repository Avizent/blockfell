import { PixelTex, TEX, shade, mix } from './textures';
import type { RGB } from './textures';

/**
 * ORIGINAL textures for 2.20: the Reedwood Thicket's bamboo and the Sunken Delve's
 * dark slate bricks and glowing rune-lamp. Pixel art, drawn procedurally.
 */
type Rng = () => number;

/** Bamboo stalk: green culm with pale node rings and fine vertical grain. */
export function bambooSide(rng: Rng): PixelTex {
  const t = new PixelTex();
  const green: RGB = [112, 168, 64], light: RGB = [150, 202, 92], dark: RGB = [78, 124, 44];
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    // a round culm: lit on the left, shaded on the right
    const u = (x + 0.5) / TEX;
    let c: RGB = u < 0.3 ? light : u > 0.75 ? dark : green;
    if (rng() < 0.08) c = shade(c, 0.9);
    // node rings every few rows
    if (y === 3 || y === 11) c = [184, 208, 130];
    if (y === 4 || y === 12) c = dark;
    t.set(x, y, c);
  }
  return t;
}

/** Bamboo cut end: a pale ring of fibre around a hollow centre. */
export function bambooTop(rng: Rng): PixelTex {
  const t = new PixelTex();
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    let c: RGB;
    if (d < 3.2) c = [214, 186, 108];                         // hollow, pale and dry
    else if (d < 6.2) c = shade([150, 196, 88], 0.9 + (rng() - 0.5) * 0.1);
    else c = [112, 168, 64];
    t.set(x, y, c);
  }
  return t;
}

/** Dark slate bricks in staggered courses, cracked and mossy. */
export function delveBricks(rng: Rng): PixelTex {
  const t = new PixelTex();
  const base: RGB = [58, 64, 74];
  for (let row = 0; row < 4; row++) {
    const off = row % 2 ? 4 : 0;
    for (let y = row * 4; y < row * 4 + 4; y++) for (let x = 0; x < TEX; x++) {
      const bx = (x + 16 - off) % 16;
      const ly = y - row * 4, lx = bx % 8;
      let c: RGB = shade(base, 1 + (rng() - 0.5) * 0.1);
      if (ly === 3 || lx === 7) c = [34, 38, 46];              // mortar
      else if (ly === 0 || lx === 0) c = [84, 92, 104];         // lit edge
      t.set(x, y, c);
    }
  }
  // a few cracks and moss
  for (let i = 0; i < 6; i++) t.set(Math.floor(rng() * 16), Math.floor(rng() * 16), [44, 70, 58]);
  return t;
}

/** A rune-carved block that glows teal: the Delve's lamps. */
export function delveGlow(rng: Rng): PixelTex {
  const t = new PixelTex();
  const slate: RGB = [58, 64, 74], teal: RGB = [96, 232, 214], pale: RGB = [220, 255, 246];
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    let c: RGB = shade(slate, 1 + (rng() - 0.5) * 0.08);
    // a rune: a vertical bar with two short arms
    const onRune = (x === 7 || x === 8) && y >= 4 && y <= 11 || (y === 6 && x >= 4 && x <= 5) || (y === 9 && x >= 10 && x <= 11);
    if (onRune) c = mix(teal, pale, rng() * 0.4);
    if (x === 0 || y === 0) c = shade(slate, 1.3);
    t.set(x, y, c);
  }
  return t;
}
