import { FarmAnimal, FARM_FOOD } from './FarmAnimal';
import { Swimmer, isFishItem } from './Aquatic';
import type { EntityHost } from './Entity';
import type { Mob } from './Mob';
import * as B from '../world/BlockRegistry';
import { FISH } from '../inventory/fish';

/** PENGUINS, TURTLES and DOLPHINS (2.43). ORIGINAL designs. */
FARM_FOOD.penguin = FISH.map((f) => `raw_${f.key}`);
FARM_FOOD.turtle = ['melon_slice', 'berries'];
const ICY = new Set<number>([B.SNOW, B.SNOWY_GRASS, B.POWDER_SNOW]);

/** A waddling bird of the snow: it slides on its belly when it is in a hurry, and swims well. Feed two a raw fish each for a chick. */
export class Penguin extends FarmAnimal {
  private slide = 0;
  constructor(host?: EntityHost) { super('penguin', host); }
  tick(host: EntityHost): void {
    super.tick(host);
    if (!this.alive) return;
    const on = host.world.getBlock(Math.floor(this.x), Math.floor(this.y - 0.1), Math.floor(this.z)), sp = Math.hypot(this.vx, this.vz);
    if (this.onGround && ICY.has(on) && (this.panic > 0 || (this.hasTarget && Math.random() < 0.01)) && sp > 0.03) this.slide = Math.max(this.slide, 40);
    if (this.slide > 0) {
      this.slide--;
      if (this.onGround && sp < 0.28) { this.vx += -Math.sin(this.yaw) * 0.035; this.vz += -Math.cos(this.yaw) * 0.035; }
      if (this.age % 5 === 0) host.effect('snow', this.x, this.y + 0.1, this.z, 1);
    }
    if (this.inWater && this.hasTarget) { this.vx *= 1.06; this.vz *= 1.06; }
  }
  render(alpha: number, host: EntityHost): void {
    super.render(alpha, host);
    const root = this.object.children[0], lie = (this.slide > 0 && this.onGround) || this.inWater, t = this.age + alpha, go = Math.hypot(this.vx, this.vz) > 0.01;
    root.rotation.order = 'YXZ';
    root.rotation.x += ((lie ? 1.35 : 0) - root.rotation.x) * 0.2;
    root.position.y = lie ? 0.22 : 0;
    root.rotation.z = !lie && go ? Math.sin(t * 0.5) * 0.14 : 0;
    const l = this.parts.get('wingL'), r = this.parts.get('wingR'), f = lie ? 0.7 : go ? 0.25 + Math.sin(t * 0.5) * 0.15 : 0.08;
    if (l) l.rotation.z = f;
    if (r) r.rotation.z = -f;
  }
}

/** A slow beach turtle. Two that have been fed lay eggs in the sand; a young one leaves a scale behind when it is grown. */
export class Turtle extends FarmAnimal {
  constructor(host?: EntityHost) { super('turtle', host); this.knockbackTaken = 0.3; }
  /** Eggs rather than a young one, if there is sand here to lay them in. */
  protected bear(host: EntityHost): boolean {
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = Math.floor(this.x) + dx, y = Math.floor(this.y + 0.1), z = Math.floor(this.z) + dz, g = host.world.getBlock(x, y - 1, z);
      if ((g === B.SAND || g === B.RED_SAND) && host.world.getBlock(x, y, z) === B.AIR) { host.world.setBlock(x, y, z, B.TURTLE_EGGS[0], 'growth'); return true; }
    }
    return false;
  }
  protected growUp(host: EntityHost): void { super.growUp(host); host.spawnItem({ id: 'turtle_scale', count: 1 }, this.x, this.y + 0.3, this.z); }
  render(alpha: number, host: EntityHost): void {
    super.render(alpha, host);
    if (!this.inWater) return;
    const t = (this.age + alpha) * 0.25;
    for (const [n, s] of [['legFL', 1], ['legFR', -1]] as const) { const o = this.parts.get(n); if (o) o.rotation.z = s * (0.5 + Math.sin(t) * 0.5); }
  }
}

/**
 * Dolphins live in the open sea in twos and threes. They leap, and race along with a swimmer or a boat (a swimmer near
 * one goes faster). Give one a raw fish and it shows you the way to buried treasure, or finds you something.
 */
export class Dolphin extends Swimmer {
  /** Where it is leading you, and for how long. */
  guide: { x: number; z: number; left: number } | null = null;
  private leap = 0;
  private fed = 0;
  /** On its way up for a leap. */
  private rise = 0;
  constructor(host?: EntityHost) { super('dolphin', host); this.knockbackTaken = 0.3; }

  feed(host: EntityHost): boolean {
    if (this.guide || this.fed > 0) return false;
    this.fed = 200;
    this.health = Math.min(this.spec.health, this.health + 6);
    host.effect('heart', this.x, this.y + this.height + 0.3, this.z, 6);
    host.sound('dolphin', this.x, this.y + 0.5, this.z, 0.8, 1.2);
    return true;
  }
  protected onHurt(_h: EntityHost, _p: boolean, _a?: Mob): void { this.guide = null; this.goalTimer = 0; }

  tick(host: EntityHost): void {
    if (!this.tickCommon(host)) return;
    const p = host.player, d = this.distanceTo(p.x, p.y, p.z);
    if (this.fed > 0) this.fed--;
    if (!this.inWater) {
      if (this.leap > 0) {
        this.leap--;
        this.physics(host.world, 0.06, 0.99, 0.6);
        this.animateLimbs();
        if (this.leap === 0 && this.onGround) this.dry = 1;
      } else { this.flop(host, true, 300); this.moveAndAnimate(host); }
      return;
    }
    if (this.leap > 0 && this.vy < 0) { this.leap = 0; host.effect('splash', this.x, this.y + 0.6, this.z, 14); host.sound('splash', this.x, this.y, this.z, 0.5); }
    // a swimmer beside a dolphin is carried along
    if (d < 7 && !p.dead && p.inWater && !p.flying) { const s = Math.hypot(p.vx, p.vz); if (s > 0.03 && s < 0.34) { p.vx *= 1.07; p.vz *= 1.07; } }
    const g = this.guide;
    if (g) {
      g.left--;
      const there = Math.hypot(g.x - this.x, g.z - this.z);
      if (g.left <= 0 || d > 48) this.guide = null;
      else if (there < 10) { this.guide = null; host.dolphinThere?.(); }
      else if (d > 14) this.swimTo(host, p.x, p.y - 0.4, p.z, 0.22, 0.2);
      else { const k = Math.min(1, 9 / there); this.swimTo(host, this.x + (g.x - this.x) * k, Math.min(this.y + 0.1, p.y), this.z + (g.z - this.z) * k, 0.2, 0.2); }
    } else if (d < 22 && !p.dead && (p.inWater || host.inBoat?.()) && d > 4) this.swimTo(host, p.x + Math.sin(this.id * 2.1) * 3, p.y - 0.6, p.z + Math.cos(this.id * 2.1) * 3, 0.24, 0.2);
    else {
      if (--this.goalTimer <= 0 || this.collidedH) this.pickGoal(host, 16, 3);
      this.swimTo(host, this.tx, this.ty, this.tz, 0.16, 0.12);
    }
    // up and out
    if (this.rise > 0) { this.rise--; this.vy += (0.2 - this.vy) * 0.3; } else if (this.leap === 0 && Math.random() < 0.006) this.rise = 50;
    const top = this.y + this.height + 0.5, open = !this.waterAt(host, this.x, top + 0.6, this.z) && host.world.getBlock(Math.floor(this.x), Math.floor(top + 1), Math.floor(this.z)) === B.AIR && host.world.getBlock(Math.floor(this.x), Math.floor(top + 2), Math.floor(this.z)) === B.AIR;
    if (this.leap === 0 && open && (this.rise > 0 || Math.random() < 0.02)) {
      const ax = this.x - Math.sin(this.yaw) * 5, az = this.z - Math.cos(this.yaw) * 5;
      if (this.waterAt(host, ax, this.y, az) && this.waterAt(host, ax, this.y - 1, az)) {
        this.leap = 60; this.rise = 0; this.vy = 0.62; this.vx = -Math.sin(this.yaw) * 0.24; this.vz = -Math.cos(this.yaw) * 0.24;
        host.effect('splash', this.x, this.y + 0.8, this.z, 12);
        host.sound('splash', this.x, this.y, this.z, 0.4, 1.2);
      }
    }
    this.moveAndAnimate(host);
  }

  render(alpha: number, host: EntityHost): void {
    super.render(alpha, host);
    const root = this.object.children[0], t = this.age + alpha, tail = this.parts.get('tail');
    root.rotation.order = 'YXZ';
    root.rotation.x += (Math.max(-0.9, Math.min(0.9, -this.vy * 1.9)) - root.rotation.x) * 0.25;
    if (tail) tail.rotation.x = Math.sin(t * 0.5) * 0.35;
  }
}
export const dolphinTakes = isFishItem;
