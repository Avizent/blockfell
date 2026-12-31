import type { Particles } from '../render/Effects';

/** Colours a burst can be (0-1 rgb). ORIGINAL palette. */
const COLOURS: [number, number, number][] = [
  [1, 0.25, 0.28], [1, 0.8, 0.2], [0.3, 0.6, 1], [0.35, 0.95, 0.5], [1, 0.45, 0.85], [0.7, 0.4, 1], [1, 0.62, 0.2], [0.55, 1, 1],
];
type Shape = 'sphere' | 'ring' | 'willow' | 'twin' | 'heart' | 'star' | 'burst';
/** 2.34: the star a Burst Charge chooses (undefined = random). */
export type ChargeShape = 'sphere' | 'star' | 'burst' | 'ring' | 'willow';

/** 2.37: what a Burst Charge does: its shape, and whether its sparks leave trails or go on to twinkle. */
export interface Charge { shape: ChargeShape; trail: boolean; twinkle: boolean }
export const CHARGE_SHAPES: Record<string, ChargeShape> = { ball: 'sphere', star: 'star', burst: 'burst', ring: 'ring', willow: 'willow' };
/** Reads a Burst Charge's item id ("charge_star", "charge_star_trail", "charge_star_twinkle", "charge_star_trail_twinkle"). */
export function chargeOf(id: string | undefined): Charge | null {
  if (!id?.startsWith('charge_')) return null;
  const [name, ...extra] = id.slice(7).split('_');
  const shape = CHARGE_SHAPES[name];
  return shape ? { shape, trail: extra.includes('trail'), twinkle: extra.includes('twinkle') } : null;
}
/** How high a Sky Rocket goes: 1, 2 or 3 (0 = not a Sky Rocket). */
export const rocketTier = (id: string | undefined): number => id === 'sky_rocket' ? 1 : id === 'sky_rocket_2' ? 2 : id === 'sky_rocket_3' ? 3 : 0;
/** Ticks a rocket climbs, by tier. */
const TIER_FUSE = [0, 24, 38, 54];

interface Rocket {
  x: number; y: number; z: number;
  vy: number; dx: number; dz: number;
  fuse: number; delay: number;
  shape?: Shape;
  charge?: Charge;
  /** 2.37: fired from a crossbow: flies along (dx, vy, dz) without slowing, bursts on what it hits, and hurts creatures by this much. */
  hits?: number;
}
interface Twinkle { x: number; y: number; z: number; wait: number; left: number; fall: number }

export interface FireworkHost {
  particles: Particles;
  sound(name: string, x: number, y: number, z: number, volume: number, pitch: number): void;
  /** 2.37: where it is watched from: stars and hearts open facing there. */
  viewer(): { x: number; y: number; z: number };
  /** 2.37: is something solid, or a creature, here? (crossbow rockets) */
  rocketHits(x: number, y: number, z: number): boolean;
  /** 2.37: a crossbow rocket went off here. */
  rocketBurst(x: number, y: number, z: number, damage: number): void;
}

/**
 * 2.10: FIREWORKS. A rocket climbs trailing sparks, then bursts into a ball, a ring,
 * a golden willow, a two-colour ball or a heart. Only light and sound - except (2.37) a rocket
 * fired from a crossbow, which hurts creatures where it goes off.
 */
export class Fireworks {
  private rockets: Rocket[] = [];
  private twinkles: Twinkle[] = [];
  constructor(private host: FireworkHost) {}

  get active(): number { return this.rockets.length; }

  launch(x: number, y: number, z: number, delay = 0, shape?: Shape): void {
    this.rockets.push({
      x, y, z, vy: 0.55 + Math.random() * 0.1, dx: (Math.random() - 0.5) * 0.04, dz: (Math.random() - 0.5) * 0.04,
      fuse: 24 + Math.floor(Math.random() * 10), delay, shape,
    });
  }

  /** 2.34: a Sky Rocket, with its Burst Charge (2.37: and its tier, 1-3). */
  launchSky(x: number, y: number, z: number, delay: number, charge?: Charge | ChargeShape | null, tier = 1): void {
    const c = typeof charge === 'string' ? { shape: charge, trail: false, twinkle: false } : charge ?? undefined;
    this.launch(x, y, z, delay, c?.shape);
    const r = this.rockets[this.rockets.length - 1];
    r.charge = c;
    r.fuse = TIER_FUSE[tier] + Math.floor(Math.random() * 6);
    r.vy += (tier - 1) * 0.12;
  }

  /** 2.37: from a crossbow, along (dx, dy, dz). */
  shoot(x: number, y: number, z: number, dx: number, dy: number, dz: number, charge: Charge | null, tier: number): void {
    const v = 1.5;
    this.rockets.push({ x, y, z, dx: dx * v, vy: dy * v, dz: dz * v, fuse: 10 + tier * 8, delay: 0, shape: charge?.shape, charge: charge ?? undefined, hits: charge ? 9 : 6 });
  }

  tick(): void {
    this.tickTwinkles();
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      if (r.delay > 0) { if (--r.delay === 0) this.host.sound('rocket', r.x, r.y, r.z, 0.6, 0.9 + Math.random() * 0.2); continue; }
      if (r.hits) {
        let hit = false;
        for (let k = 0; k < 4 && !hit; k++) {      // in quarter steps, so it can't pass through a wall
          if (this.host.rocketHits(r.x + r.dx / 4, r.y + r.vy / 4, r.z + r.dz / 4)) hit = true;
          else { r.x += r.dx / 4; r.y += r.vy / 4; r.z += r.dz / 4; }
        }
        if (hit) r.fuse = 1;
      } else {
        r.x += r.dx; r.y += r.vy; r.z += r.dz;
        r.vy *= 0.985;
      }
      this.host.particles.spawn({
        x: r.x, y: r.y, z: r.z, vx: (Math.random() - 0.5) * 0.02, vy: -0.03, vz: (Math.random() - 0.5) * 0.02,
        max: 10 + Math.random() * 6, size: 0.1, r: 1, g: 0.65 + Math.random() * 0.25, b: 0.25, gravity: 0.004, glow: true,
      });
      if (--r.fuse <= 0) {
        this.rockets.splice(i, 1);
        this.burst(r.x, r.y, r.z, r.shape, r.charge);
        if (r.hits) this.host.rocketBurst(r.x, r.y, r.z, r.hits);
      }
    }
  }

  /** Twinkling charges: white sparks wink on and off where the burst was, with a crackle. */
  private tickTwinkles(): void {
    for (let i = this.twinkles.length - 1; i >= 0; i--) {
      const t = this.twinkles[i];
      if (t.wait > 0) { t.wait--; continue; }
      t.fall += 0.05;
      for (let k = 0; k < 7; k++) {
        const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), d = 3 + Math.random() * 3.5;
        this.host.particles.spawn({ x: t.x + Math.cos(a) * r * d, y: t.y + u * d - t.fall, z: t.z + Math.sin(a) * r * d, vx: 0, vy: -0.01, vz: 0, max: 3 + Math.random() * 4, size: 0.24, r: 1, g: 1, b: 0.85 + Math.random() * 0.15, gravity: 0, glow: true });
      }
      if (t.left % 6 === 0) this.host.sound('crackle', t.x, t.y, t.z, 0.8, 1 + Math.random() * 0.4);
      if (--t.left <= 0) this.twinkles.splice(i, 1);
    }
  }

  private burst(x: number, y: number, z: number, chosen?: Shape, charge?: Charge): void {
    if (charge?.twinkle) this.twinkles.push({ x, y, z, wait: 16, left: 30, fall: 0 });
    const shapes: Shape[] = ['sphere', 'ring', 'willow', 'twin', 'heart', 'star', 'burst'];
    const shape = chosen ?? shapes[Math.floor(Math.random() * shapes.length)];
    const c1 = COLOURS[Math.floor(Math.random() * COLOURS.length)];
    const c2 = COLOURS[Math.floor(Math.random() * COLOURS.length)];
    const P = this.host.particles;
    const add = (vx: number, vy: number, vz: number, c: [number, number, number], max: number, gravity: number, size = 0.2) => {
      P.spawn({ x, y, z, vx, vy, vz, max, size, r: c[0], g: c[1], b: c[2], gravity, glow: true });
      // a trail: smaller, fainter sparks strung out behind each one
      if (charge?.trail) for (const [k, f] of [[0.86, 0.8], [0.72, 0.6], [0.58, 0.42]]) P.spawn({ x, y, z, vx: vx * k, vy: vy * k, vz: vz * k, max: max * 1.15, size: size * f, r: c[0] * f, g: c[1] * f, b: c[2] * f, gravity, glow: true });
    };
    const n = 110;
    // a flat picture turns to face whoever is watching: `across` runs level to their right, `up` completes it
    const v = this.host.viewer(), ax = v.x - x, ay = v.y - y, az = v.z - z, al = Math.hypot(ax, ay, az) || 1, ah = Math.hypot(ax, az);
    const cx = ah > 0.5 ? az / ah : 1, cz = ah > 0.5 ? -ax / ah : 0;
    const ux = (ay * cz) / al, uy = (ax * -cz + az * cx) / al, uz = (ay * cx) / -al;
    const flat = (px: number, py: number, c: [number, number, number], max: number, gravity: number) =>
      add(cx * px + ux * py, uy * py, cz * px + uz * py, c, max, gravity);
    if (shape === 'sphere' || shape === 'twin') {
      for (let i = 0; i < n; i++) {
        // a point on a sphere (golden-angle spiral)
        const u = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, r = Math.sqrt(1 - u * u);
        const sp = 0.24 * (shape === 'twin' && i % 2 ? 0.55 : 1);
        add(Math.cos(a) * r * sp, u * sp, Math.sin(a) * r * sp, shape === 'twin' && i % 2 ? c2 : c1, 34 + Math.random() * 10, 0.006);
      }
    } else if (shape === 'ring') {
      const tilt = Math.random() * Math.PI, yaw = Math.random() * Math.PI * 2;
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        let vx = Math.cos(a) * 0.25, vy = 0, vz = Math.sin(a) * 0.25;
        const vy2 = vy * Math.cos(tilt) - vz * Math.sin(tilt), vz2 = vy * Math.sin(tilt) + vz * Math.cos(tilt);
        vy = vy2; vz = vz2;
        const vx3 = vx * Math.cos(yaw) - vz * Math.sin(yaw), vz3 = vx * Math.sin(yaw) + vz * Math.cos(yaw);
        add(vx3, vy, vz3, i % 8 === 0 ? c2 : c1, 34, 0.004);
      }
      for (let i = 0; i < 10; i++) add((Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.06, (Math.random() - 0.5) * 0.06, [1, 1, 1], 30, 0.003, 0.14);
    } else if (shape === 'willow') {
      const gold: [number, number, number] = [1, 0.82, 0.35];
      for (let i = 0; i < n; i++) {
        const u = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996, r = Math.sqrt(1 - u * u);
        add(Math.cos(a) * r * 0.2, u * 0.2 + 0.03, Math.sin(a) * r * 0.2, gold, 56 + Math.random() * 16, 0.011, 0.15);
      }
    } else if (shape === 'star') {
      // five points: a line of sparks along each ray, bright at the tip
      for (let k = 0; k < 5; k++) {
        const a0 = -Math.PI / 2 + (k * 2 * Math.PI) / 5;
        for (let j = 0; j < 22; j++) {
          const t = j / 21, r = 0.04 + t * 0.22;
          flat(Math.cos(a0) * r, -Math.sin(a0) * r, j > 17 ? [1, 1, 1] : c1, 36 + Math.random() * 8, 0.005);
        }
      }
    } else if (shape === 'burst') {
      // a spark burst: short fast rays in every direction, the colour fades as they fall
      for (let i = 0; i < 90; i++) {
        const u = 1 - (2 * (i + 0.5)) / 90, a = i * 2.39996, r = Math.sqrt(1 - u * u);
        const sp = 0.3 + Math.random() * 0.12;
        add(Math.cos(a) * r * sp, u * sp, Math.sin(a) * r * sp, i % 3 === 0 ? c2 : c1, 18 + Math.random() * 8, 0.009, 0.16);
      }
    } else {
      // a heart in the sky
      for (let i = 0; i < 80; i++) {
        const t = (i / 80) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3) / 16, hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
        flat(hx * 0.2, hy * 0.2 + 0.02, [1, 0.3, 0.45], 38, 0.004);
      }
    }
    this.host.sound('firework', x, y, z, 1.4, 0.9 + Math.random() * 0.25);
  }
}
