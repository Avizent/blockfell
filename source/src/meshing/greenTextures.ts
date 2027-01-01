import { PixelTex } from './textures';

type RGB = [number, number, number];
type R = () => number;
/** ORIGINAL textures for 2.38: saplings, pumpkins, melons and berry bushes. */
const jit = (c: RGB, k: number): RGB => c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))) as RGB;
const clear = (): PixelTex => { const t = new PixelTex(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, [0, 0, 0], 0); return t; };

function sapling(r: R, trunk: RGB, leaf: RGB, pointed: boolean): PixelTex {
  const t = clear();
  for (let y = 9; y < 16; y++) { t.set(7, y, trunk); t.set(8, y, jit(trunk, 0.75)); }
  for (let y = 1; y < 12; y++) for (let x = 1; x < 15; x++) {
    const w = pointed ? 0.8 + (y - 1) * 0.5 - (y % 3 === 1 ? 1.2 : 0) : Math.sqrt(Math.max(0, 27 - (y - 6) ** 2));
    if (Math.abs(x - 7.5) <= w && r() > 0.12) t.set(x, y, jit(leaf, 0.72 + r() * 0.5 - (x > 8 ? 0.12 : 0)));
  }
  return t;
}
function stem(s: number): PixelTex {
  const t = clear(), g: RGB = [96, 148, 58], h = 3 + s * 3;
  for (let k = 0; k < h; k++) { const x = 7 + Math.round(Math.sin(k * 0.8) * 1.2); t.set(x, 15 - k, jit(g, 1.05 - k * 0.02)); t.set(x + 1, 15 - k, jit(g, 0.75)); }
  for (let k = 2; k < h; k += 3) for (const d of [-1, 1]) { const x = 7 + d * 3, y = 15 - k; for (const [a, b] of [[0, 0], [d, 0], [0, -1], [d, -1], [-d, 0]]) t.set(x + a, y + b, jit([78, 134, 52], 0.85 + (a + b + 2) * 0.1)); }
  if (s === 3) for (const [x, y] of [[4, 5], [11, 8]]) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) t.set(x + a, y + b, a || b ? [250, 196, 60] : [214, 130, 30]);
  return t;
}
function ribbed(r: R, a: RGB, b: RGB, top: boolean, stalk: RGB): PixelTex {
  const t = new PixelTex();
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const rib = top ? Math.abs(Math.sin(Math.atan2(y - 7.5, x - 7.5) * 4)) : x % 5 === 0 ? 0 : 1;
    const e = top ? 1 : 1 - Math.abs(y - 7.5) * 0.022;
    t.set(x, y, jit(rib < 0.36 ? b : a, (0.92 + r() * 0.13) * e));
  }
  if (top) for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) t.set(x, y, jit(stalk, 0.8 + r() * 0.35));
  return t;
}
function face(base: PixelTex): PixelTex {
  const t = base.clone(), glow: RGB = [255, 214, 92], core: RGB = [255, 246, 176];
  const rows = ['................', '................', '................', '..xx........xx..', '..xxx......xxx..', '..xxxx....xxxx..', '................', '.......xx.......', '......xxxx......', '................', '..x..........x..', '..xxx.xx.x.xxx..', '...xxxxxxxxxx...', '....xx.xxx.x....', '................', '................'];
  rows.forEach((q, y) => [...q].forEach((c, x) => { if (c === 'x') t.set(x, y, (x + y) % 3 ? glow : core); }));
  return t;
}
function bush(r: R, s: number): PixelTex {
  const t = clear(), R0 = [3.6, 5.4, 7, 7][s];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (Math.hypot((x - 7.5) * 0.95, y - (16 - R0)) < R0 && r() > 0.1) t.set(x, y, jit([54, 112, 54], 0.7 + r() * 0.55));
  if (s >= 2) for (const [x, y] of [[4, 9], [8, 6], [11, 10], [6, 13], [10, 13], [3, 12], [12, 7]].slice(0, s === 2 ? 3 : 7)) {
    const c: RGB = s === 2 ? [206, 120, 150] : [206, 34, 84];
    t.set(x, y, c); t.set(x + 1, y, jit(c, 0.8)); t.set(x, y + 1, jit(c, 0.8)); t.set(x + 1, y + 1, jit(c, 0.6)); if (s === 3) t.set(x, y, [255, 150, 180]);
  }
  return t;
}
export function addGreen(m: Map<string, PixelTex>, R: (n: string) => () => number): void {
  m.set('sapling_oak', sapling(R('sapling_oak'), [110, 82, 48], [86, 148, 58], false));
  m.set('sapling_birch', sapling(R('sapling_birch'), [214, 210, 196], [132, 170, 84], false));
  m.set('sapling_spruce', sapling(R('sapling_spruce'), [84, 58, 34], [52, 104, 76], true));
  for (let s = 0; s < 4; s++) { m.set(`stem_${s}`, stem(s)); m.set(`berry_${s}`, bush(R('berry'), s)); }
  const side = ribbed(R('pumpkin'), [226, 128, 34], [186, 92, 20], false, [0, 0, 0]);
  m.set('pumpkin_side', side); m.set('pumpkin_face', face(side));
  m.set('pumpkin_top', ribbed(R('pumpkin_top'), [222, 126, 34], [180, 90, 22], true, [104, 122, 50]));
  m.set('melon_side', ribbed(R('melon'), [108, 168, 52], [52, 110, 38], false, [0, 0, 0]));
  m.set('melon_top', ribbed(R('melon_top'), [112, 170, 56], [54, 112, 40], true, [152, 156, 76]));
}
