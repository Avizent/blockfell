import { Mob } from './Mob';
import type { EntityHost } from './Entity';
import * as B from '../world/BlockRegistry';

/**
 * BEES (2.43), and the hives they live in. A hive with flowers near it draws up to three bees. By day they go from
 * flower to hive; every trip fills the hive a little and helps a crop along the way to grow. They go in at night and
 * in the rain. Take the honey without sneaking, or hit one, and they sting, once each.
 */
export const HIVE_BEES = 3;
const REACH = 9;
const FLOWERS = new Set<number>([B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_BLUE, B.FLOWER_WHITE, B.PUMPKIN_STEM[3], B.MELON_STEM[3], B.BERRY_BUSH[2], B.BERRY_BUSH[3]]);
export interface HivePos { x: number; y: number; z: number }

/** A flower within reach of a hive (a few random looks; enough, since it is asked often). */
export function flowerNear(host: EntityHost, h: HivePos, tries = 60): HivePos | null {
  for (let i = 0; i < tries; i++) {
    const x = h.x + Math.round((Math.random() - 0.5) * 2 * REACH), z = h.z + Math.round((Math.random() - 0.5) * 2 * REACH), y = h.y + Math.round((Math.random() - 0.65) * 10);
    if (FLOWERS.has(host.world.getBlock(x, y, z))) return { x, y, z };
  }
  return null;
}

export class Bee extends Mob {
  home: HivePos | null = null;
  nectar = false;
  anger = 0;
  /** In the hive (not drawn, and not to be hit). */
  inside = false;
  private goal: HivePos | null = null;
  private timer = 0;
  private sip = 0;
  private stung = false;
  private angle = Math.random() * Math.PI * 2;

  constructor(host?: EntityHost) { super('bee', host); this.knockbackTaken = 0.8; }

  enrage(): void { if (this.stung) return; this.anger = 260; this.inside = false; }

  protected onHurt(host: EntityHost, byPlayer: boolean): void {
    if (!byPlayer) return;
    for (const m of host.entities.mobsNear(this.x, this.y, this.z, 14)) if (m instanceof Bee) m.enrage();
  }

  private isHome(host: EntityHost): boolean { return !!this.home && B.HIVE_STAGE[host.world.getBlock(this.home.x, this.home.y, this.home.z)] >= 0; }

  private fly(host: EntityHost, tx: number, ty: number, tz: number, sp: number): number {
    const dx = tx - this.x, dy = ty - this.y, dz = tz - this.z, d = Math.hypot(dx, dy, dz) || 1, s = Math.min(sp, d * 0.25);
    this.vx += ((dx / d) * s - this.vx) * 0.2;
    this.vy += ((this.collidedH ? 0.12 : (dy / d) * s) + Math.sin(this.age * 0.4) * 0.006 - this.vy) * 0.2;
    this.vz += ((dz / d) * s - this.vz) * 0.2;
    if (Math.abs(dx) > 0.1 || Math.abs(dz) > 0.1) this.turnTowards(Math.atan2(-dx, -dz), 0.25);
    this.physics(host.world, 0, 1, 1, 1);
    this.animateLimbs();
    return d;
  }

  tick(host: EntityHost): void {
    if (!this.tickCommon(host)) return;
    const p = host.player;
    this.object.visible = !this.inside;
    if (this.anger > 0) {
      this.anger--;
      if (p.dead || p.creative || host.difficulty === 'peaceful') this.anger = 0;
      else {
        if (this.fly(host, p.x, p.y + 1.2, p.z, 0.24) < 0.9) {
          host.damagePlayer(host.difficulty === 'hard' ? 3 : host.difficulty === 'easy' ? 1 : 2, { x: this.x, y: this.y, z: this.z, kind: 'mob', mob: this });
          this.stung = true; this.anger = 0;
        }
        return;
      }
    }
    if (this.age % 100 === 0) {
      if (!this.isHome(host)) { this.home = null; this.inside = false; }
      if (this.stung && Math.random() < 0.02) this.stung = false;
      if (!this.inside && Math.hypot(p.x - this.x, p.z - this.z) < 16) host.sound('bee', this.x, this.y, this.z, 0.25, 0.9 + Math.random() * 0.2);
    }
    const h = this.home, rest = !host.isDay() || (host.world.dim === 'overworld' && !!host.raining?.());
    if (this.inside && h) {
      this.setPos(h.x + 0.5, h.y + 0.3, h.z + 0.5); this.vx = this.vy = this.vz = 0;
      if (!rest && --this.timer <= 0) { this.inside = false; this.setPos(h.x + 0.5, h.y - 0.6, h.z + 0.5); if (B.IS_SOLID[host.world.getBlock(h.x, h.y - 1, h.z)]) this.setPos(h.x + 0.5, h.y + 1.1, h.z + 0.5); }
      return;
    }
    if (h && (rest || this.nectar)) {
      // home; in by whichever side is open
      const d = this.fly(host, h.x + 0.5, h.y + 0.3, h.z + 0.5, 0.15);
      if (this.nectar) { if (this.age % 8 === 0) host.effect('drip', this.x, this.y, this.z, 1); if (this.age % 30 === 0) this.pollinate(host); }
      if (d < 1.35) {
        if (this.nectar) { this.nectar = false; host.hiveFilled?.(h.x, h.y, h.z); }
        this.inside = true; this.timer = 100 + Math.floor(Math.random() * 200); this.goal = null;
      } else if (++this.timer > 900) { this.setPos(h.x + 0.5, h.y + 1.2, h.z + 0.5); this.timer = 0; }   // stuck behind something
      return;
    }
    if (!this.goal) {
      if (this.timer-- <= 0) { this.timer = 30; const f = flowerNear(host, h ?? { x: Math.floor(this.x), y: Math.floor(this.y), z: Math.floor(this.z) }, 30); if (f) { this.goal = f; this.sip = 0; this.timer = 0; } }
      this.angle += 0.06;
      this.fly(host, (h?.x ?? this.x) + Math.cos(this.angle) * 2.5 + 0.5, (h?.y ?? this.y) + 0.6, (h?.z ?? this.z) + Math.sin(this.angle) * 2.5 + 0.5, 0.08);
      return;
    }
    const q = this.goal;
    if (!FLOWERS.has(host.world.getBlock(q.x, q.y, q.z)) || ++this.timer > 500) { this.goal = null; this.timer = 20; return; }
    if (this.fly(host, q.x + 0.5, q.y + 0.75, q.z + 0.5, 0.13) < 0.7 && ++this.sip > 70) { this.nectar = true; this.goal = null; this.timer = 0; host.effect('happy', this.x, this.y, this.z, 2); }
  }

  /** Dusts whatever is growing below it. */
  private pollinate(host: EntityHost): void {
    const x = Math.floor(this.x), z = Math.floor(this.z);
    for (let y = Math.floor(this.y); y > this.y - 6; y--) {
      const id = host.world.getBlock(x, y, z);
      if (B.CROP_STAGE[id] >= 0 && B.CROP_STAGE[id] < B.CROP_MAX[id]) { host.world.setBlock(x, y, z, B.cropStages(id)![B.CROP_STAGE[id] + 1], 'growth'); host.effect('happy', x + 0.5, y + 0.5, z + 0.5, 4); return; }
      if (B.STEM_STAGE[id] >= 0 && B.STEM_STAGE[id] < 3) { host.world.setBlock(x, y, z, B.stemStages(id)[B.STEM_STAGE[id] + 1], 'growth'); host.effect('happy', x + 0.5, y + 0.5, z + 0.5, 4); return; }
      if (id !== B.AIR) return;
    }
  }

  render(alpha: number, host: EntityHost): void {
    super.render(alpha, host);
    const f = Math.sin((this.age + alpha) * 2.4) * 0.7, l = this.parts.get('wingL'), r = this.parts.get('wingR');
    if (l) l.rotation.z = 0.3 + f;
    if (r) r.rotation.z = -0.3 - f;
    const n = this.parts.get('pollen');
    if (n) n.visible = this.nectar;
  }

  serialize(): Record<string, unknown> | null { const s = super.serialize(); if (s) s.be = { h: this.home, n: this.nectar }; return s; }
  restore(d: Record<string, unknown>): void {
    const h = d.h as HivePos | null;
    if (h && [h.x, h.y, h.z].every((v) => Number.isInteger(v))) this.home = { x: h.x, y: h.y, z: h.z };
    this.nectar = d.n === true;
  }
}
