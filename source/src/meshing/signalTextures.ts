import { PixelTex } from './textures';

type RGB = [number, number, number];
const k = (c: RGB, f: number): RGB => c.map((v) => Math.max(0, Math.min(255, Math.round(v * f)))) as RGB;
/** ORIGINAL textures for 2.39: iron doors, signal lamps, the delay block, pushers and the collector. */
export function addSignal(m: Map<string, PixelTex>, R: (n: string) => () => number): void {
  const make = (name: string, f: (x: number, y: number, r: () => number) => RGB | null) => {
    const t = new PixelTex(), r = R(name);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = f(x, y, r); t.set(x, y, c ?? [0, 0, 0], c ? 255 : 0); }
    m.set(name, t);
  };
  const edge = (x: number, y: number) => Math.min(x, y, 15 - x, 15 - y);
  for (const up of [false, true]) make(up ? 'iron_door_upper' : 'iron_door_lower', (x, y, r) => {
    const side = x < 2 || x > 13 || (up ? y < 2 : y > 13);
    if (up && y > 4 && y < 10 && x > 3 && x < 12 && x !== 7 && x !== 8) return y === 5 || y === 9 ? [92, 96, 104] : null;
    if (!up && x > 10 && x < 13 && y > 1 && y < 4) return [70, 72, 78];
    const rivet = (x === 3 || x === 12) && y % 5 === 2;
    return k(side ? [168, 172, 180] : rivet ? [232, 234, 238] : [200, 204, 212], 0.94 + r() * 0.1 - ((x + y) % 7 === 0 ? 0.05 : 0));
  });
  for (const on of [false, true]) make(on ? 'lamp_on' : 'lamp_off', (x, y, r) => {
    if (edge(x, y) === 0 || x === 7 || x === 8 || y === 7 || y === 8) return k(on ? [150, 96, 52] : [84, 56, 40], 0.9 + r() * 0.2);
    const d = Math.hypot((x % 8) - 3.5, (y % 8) - 3.5);
    return on ? k([255, 226, 150], 1.02 - d * 0.05 + r() * 0.05) : k([118, 74, 52], 0.85 + r() * 0.25 - d * 0.03);
  });
  for (const on of [false, true]) make(on ? 'delay_on' : 'delay_off', (x, y, r) => {
    const red: RGB = on ? [255, 66, 48] : [126, 22, 20];
    if ((x === 7 || x === 8) && y > 2 && y < 14) return k(red, 0.85 + r() * 0.3);
    if (y > 1 && y < 6 && Math.abs(x - 7.5) < y - 1) return k(red, 0.85 + r() * 0.3);
    return edge(x, y) === 0 ? [116, 116, 122] : k([158, 158, 164], 0.92 + r() * 0.14);
  });
  const planks = (x: number, y: number, r: () => number): RGB => k([178, 142, 86], (y % 4 === 3 ? 0.72 : 1) * (0.92 + r() * 0.14) * (edge(x, y) === 0 ? 0.8 : 1));
  make('pusher_face', (x, y, r) => ((x === 2 || x === 13) && (y === 2 || y === 13) ? [90, 92, 98] : planks(x, y, r)));
  make('pusher_sticky', (x, y, r) => (Math.hypot(x - 7.5, y - 7.5) < 5.4 + Math.sin(Math.atan2(y - 7.5, x - 7.5) * 5) ? k([128, 196, 92], 0.88 + r() * 0.26) : planks(x, y, r)));
  make('pusher_side', (x, y, r) => (edge(x, y) === 0 ? [74, 74, 80] : Math.abs(x - 7.5) < 1 || Math.abs(y - 7.5) < 1 ? k([196, 62, 48], 0.85 + r() * 0.2) : k([128, 128, 132], 0.86 + r() * 0.26)));
  make('pusher_back', (x, y, r) => (edge(x, y) === 0 ? [74, 74, 80] : Math.hypot(x - 7.5, y - 7.5) < 3 ? k([196, 62, 48], 0.8 + r() * 0.2) : k([128, 128, 132], 0.86 + r() * 0.26)));
  make('pusher_rod', (x, y, r) => k(x % 8 < 2 ? [120, 124, 132] : [186, 190, 198], 0.93 + r() * 0.1));
  // 2.43: hives, turtle eggs, wax
  for (const full of [false, true]) make(full ? 'hive_full' : 'hive_side', (x, y, r) => {
    if (y > 6 && y < 11 && x > 4 && x < 11) return Math.hypot(x - 7.5, y - 8.5) < 2.4 ? [44, 28, 16] : k([150, 104, 52], 0.9 + r() * 0.15);
    if (full && y > 9 && (x * 7 + 3) % 5 < 2 && y < 11 + ((x * 5) % 5)) return k([255, 186, 46], 0.95 + r() * 0.1);
    return k([222, 176, 96], (y % 4 === 3 ? 0.74 : 1) * (0.93 + r() * 0.12));
  });
  make('hive_top', (x, y, r) => { const d = Math.hypot(x - 7.5, y - 7.5); return k([216, 168, 90], (Math.floor(d) % 3 === 2 ? 0.76 : 1) * (0.93 + r() * 0.12)); });
  for (let s = 0; s < 3; s++) make(`turtle_egg_${s}`, (x, y, r) => (s > 0 && (x * 3 + y * 5) % 11 < s ? [94, 82, 62] : k([238, 232, 206], 0.93 + r() * 0.1 - ((x + y * 3) % 9 === 0 ? 0.14 : 0))));
  make('wax', (_x, y, r) => k([246, 214, 128], 0.9 + r() * 0.12 - (y % 5 === 0 ? 0.06 : 0)));
  // 2.44: the Church Altar: pale stone, a white cloth with a gold hem
  make('altar_side', (x, y, r) => y < 7 ? (y === 6 || (y === 5 && x % 3 === 1) ? k([232, 184, 62], 0.92 + r() * 0.12) : k([240, 236, 226], 0.95 + r() * 0.06)) : k([214, 202, 168], (y === 15 || x === 0 || x === 15 ? 0.8 : 1) * (0.93 + r() * 0.1)));
  make('altar_top', (x, y, r) => { const d = Math.min(x, y, 15 - x, 15 - y); return d === 1 || (Math.abs(x - 7.5) + Math.abs(y - 7.5) < 3.2) ? k([232, 184, 62], 0.92 + r() * 0.12) : k([240, 236, 226], 0.95 + r() * 0.06); });
  make('wax_flame', (_x, y) => (y % 2 ? [255, 206, 84] : [255, 244, 190]));
  make('race_flag', (x, y, r) => k((Math.floor(x / 2) + Math.floor(y / 2)) % 2 ? [34, 34, 40] : [244, 244, 240], 0.94 + r() * 0.06));
  make('collector_side', (x, y, r) => k(y < 2 || edge(x, y) === 0 ? [58, 60, 68] : [84, 88, 98], 0.9 + r() * 0.18));
  make('collector_top', (x, y, r) => (edge(x, y) < 2 ? k([96, 100, 110], 0.92 + r() * 0.14) : k([34, 34, 40], 0.9 + r() * 0.2)));
}
