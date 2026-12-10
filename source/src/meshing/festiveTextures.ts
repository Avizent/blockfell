import { PixelTex, TEX } from './textures';
import type { RGB } from './textures';

/**
 * 2.26 festive pixel art (original, procedural, deterministic from the texture name).
 * Wreath, candy cane, stocking, snow globe and string lights are cut-out sprites (transparent
 * outside the drawing). The bulb, fireplace front and gift box are full tiles.
 */
type Rng = () => number;

function sprite(): PixelTex {
  const t = new PixelTex();
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) t.set(x, y, [0, 0, 0], 0);
  return t;
}
function fill(rng: Rng, base: RGB, amount = 0.08): PixelTex {
  const t = new PixelTex();
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const k = 1 + (rng() - 0.5) * amount * 2;
    t.set(x, y, base.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))) as RGB);
  }
  return t;
}
const GREEN: RGB = [46, 112, 52];
const GREEN_DARK: RGB = [26, 74, 34];
const RED: RGB = [190, 38, 40];
const RED_LIGHT: RGB = [226, 72, 66];
const WHITE: RGB = [240, 240, 236];
const BROWN: RGB = [92, 60, 30];

function wreath(rng: Rng): PixelTex {
  const t = sprite();
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d >= 4.2 && d <= 7.2) {
      const c = rng() < 0.3 ? GREEN_DARK : GREEN;
      t.set(x, y, c);
    }
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    t.set(Math.round(7.5 + Math.cos(a) * 5.7), Math.round(7.5 + Math.sin(a) * 5.7), RED_LIGHT);
  }
  // bow at the bottom right
  t.set(11, 12, RED); t.set(12, 12, RED_LIGHT); t.set(11, 13, RED_LIGHT); t.set(12, 13, RED);
  t.set(13, 11, RED); t.set(13, 14, RED);
  return t;
}

function candyCane(): PixelTex {
  const t = sprite();
  const hook: [number, number][] = [[6, 5], [6, 4], [7, 3], [8, 2], [9, 2], [10, 3], [11, 4]];
  for (let y = 5; y <= 14; y++) for (let x = 6; x <= 8; x++) {
    t.set(x, y, (x + y) % 4 < 2 ? RED : WHITE);
  }
  for (const [x, y] of hook) t.set(x, y, (x + y) % 4 < 2 ? RED : WHITE);
  t.set(8, 2, WHITE); t.set(9, 3, RED);
  return t;
}

function stocking(): PixelTex {
  const t = sprite();
  for (let y = 1; y <= 10; y++) for (let x = 5; x <= 9; x++) t.set(x, y, RED);
  for (let y = 11; y <= 14; y++) for (let x = 5; x <= 12; x++) if (y >= 12 || x <= 9) t.set(x, y, RED);
  for (let y = 1; y <= 3; y++) for (let x = 5; x <= 9; x++) t.set(x, y, WHITE);
  t.set(6, 6, RED_LIGHT); t.set(8, 9, RED_LIGHT);
  return t;
}

function snowGlobe(rng: Rng): PixelTex {
  const t = sprite();
  for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
    const d = Math.hypot(x - 7.5, y - 6.5);
    if (d <= 6.2) {
      const edge = d > 5.2;
      t.set(x, y, edge ? [150, 190, 230] : [200, 225, 245], edge ? 230 : 130);
    }
  }
  // a little tree and snow dots inside
  t.set(7, 4, GREEN); t.set(6, 5, GREEN); t.set(7, 5, GREEN); t.set(8, 5, GREEN);
  t.set(5, 6, GREEN); t.set(6, 6, GREEN); t.set(7, 6, GREEN); t.set(8, 6, GREEN); t.set(9, 6, GREEN);
  t.set(7, 7, BROWN); t.set(7, 8, BROWN);
  for (let i = 0; i < 6; i++) t.set(3 + Math.floor(rng() * 9), 2 + Math.floor(rng() * 8), WHITE, 255);
  // wooden base
  for (let y = 12; y <= 14; y++) for (let x = 4; x <= 11; x++) t.set(x, y, shadeWood(x, y));
  return t;
}
function shadeWood(x: number, y: number): RGB {
  return y === 12 ? [130, 88, 48] : (x + y) % 3 === 0 ? [104, 68, 34] : BROWN;
}

function stringLights(): PixelTex {
  const t = sprite();
  const wire: RGB = [40, 36, 34];
  const bulbs: RGB[] = [[255, 200, 60], [230, 60, 60], [80, 220, 110], [90, 150, 255]];
  for (let x = 0; x < TEX; x++) {
    const y = Math.round(4 + 3 * Math.sin((x / 15) * Math.PI));
    t.set(x, y, wire);
  }
  for (let i = 0; i < 4; i++) {
    const x = 2 + i * 4;
    const y = Math.round(4 + 3 * Math.sin((x / 15) * Math.PI)) + 1;
    t.set(x, y, bulbs[i]);
    t.set(x, y + 1, bulbs[i]);
    t.set(x - 1, y, [255, 255, 240]);
  }
  return t;
}

function festiveBulb(rng: Rng): PixelTex {
  const t = fill(rng, [250, 226, 150], 0.04);
  const cols: RGB[] = [RED, GREEN, [255, 200, 60], [90, 150, 255]];
  for (let by = 0; by < 4; by++) for (let bx = 0; bx < 4; bx++) {
    const c = cols[(bx + by * 2) % cols.length];
    for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) t.set(bx * 4 + x, by * 4 + y, c);
    t.set(bx * 4 + 1, by * 4 + 1, [255, 255, 240]);
  }
  return t;
}

function fireplaceFront(rng: Rng): PixelTex {
  const t = fill(rng, [120, 118, 116], 0.1);
  // dark opening with flames
  for (let y = 5; y <= 14; y++) for (let x = 3; x <= 12; x++) {
    const r = rng();
    const c: RGB = y >= 12 ? (r < 0.5 ? [255, 150, 40] : [220, 70, 20]) : r < 0.3 ? [255, 220, 90] : r < 0.7 ? [255, 130, 30] : [150, 40, 15];
    t.set(x, y, c);
  }
  for (let x = 1; x < 15; x++) t.set(x, 4, [90, 88, 86]);
  return t;
}

function giftBox(kind: 'front' | 'side' | 'top'): (rng: Rng) => PixelTex {
  return (rng: Rng) => {
    const t = fill(rng, RED, 0.06);
    if (kind === 'top') {
      for (let i = 0; i < TEX; i++) { t.set(7, i, WHITE); t.set(8, i, WHITE); t.set(i, 7, WHITE); t.set(i, 8, WHITE); }
      t.set(6, 6, RED_LIGHT); t.set(9, 9, RED_LIGHT);
    } else {
      for (let i = 0; i < TEX; i++) { t.set(7, i, WHITE); t.set(8, i, WHITE); }
      if (kind === 'front') {
        t.set(5, 5, WHITE); t.set(6, 4, WHITE); t.set(9, 4, WHITE); t.set(10, 5, WHITE);
      }
    }
    for (let i = 0; i < TEX; i++) { t.set(i, 0, GREEN_DARK); t.set(i, 15, GREEN_DARK); t.set(0, i, GREEN_DARK); t.set(15, i, GREEN_DARK); }
    return t;
  };
}

function pottedSpruce(): PixelTex {
  const t = sprite();
  const leaves: RGB[] = [GREEN, GREEN_DARK];
  for (let y = 2; y <= 9; y++) for (let x = 5; x <= 10; x++) {
    if (Math.abs(x - 7.5) <= (10 - y) * 0.5 + 0.5) t.set(x, y, leaves[(x + y) % 2]);
  }
  for (let y = 10; y <= 14; y++) for (let x = 4; x <= 11; x++) t.set(x, y, y === 10 ? [150, 80, 50] : [120, 60, 36]);
  return t;
}

/** Adds the 2.26 textures to the name -> tile map. */
export function festiveTextures(m: Map<string, PixelTex>, R: (name: string) => Rng): void {
  m.set('wreath', wreath(R('wreath')));
  m.set('candy_cane', candyCane());
  m.set('stocking', stocking());
  m.set('snow_globe', snowGlobe(R('snow_globe')));
  m.set('string_lights', stringLights());
  m.set('festive_bulb', festiveBulb(R('festive_bulb')));
  m.set('fireplace_front', fireplaceFront(R('fireplace_front')));
  m.set('gift_box_front', giftBox('front')(R('gift_box_front')));
  m.set('gift_box_side', giftBox('side')(R('gift_box_side')));
  m.set('gift_box_top', giftBox('top')(R('gift_box_top')));
  m.set('potted_spruce', pottedSpruce());
}
