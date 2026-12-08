import { Mob, wrapAngle } from './Mob';
import type { EntityHost } from './Entity';

/**
 * DEEPWATCHER (2.20)
 * ------------------
 * An ORIGINAL blind guardian of the Sunken Delve. It has no eyes: it hunts by hearing.
 * While you move within 24 blocks it "hears" you - walking adds to what it has heard, sneaking
 * adds very little, and standing still lets it fade. Once it has heard enough (about two
 * seconds of walking nearby) it hunts you down, and it never loses you while you keep
 * moving. A blow from you wakes it at once. It never needs to see you, so walls don't help
 * much - only keeping still, or going quietly (sneaking), does.
 */
const HEAR_RANGE = 24;
const HUNT_AT = 40;
const MAX_HEARD = 100;

export class Deepwatcher extends Mob {
  /** How much it has heard (0 to 100). */
  heard = 0;
  /** True while it is hunting the player. */
  hunting = false;
  private retarget = 0;

  constructor(host?: EntityHost) {
    super('deepwatcher', host);
    this.persistent = true;
    this.knockbackTaken = 0.2;
  }

  protected onHurt(_host: EntityHost, byPlayer: boolean): void {
    if (byPlayer) { this.hunting = true; this.heard = MAX_HEARD; }
  }

  tick(host: EntityHost): void {
    if (!this.tickCommon(host)) return;
    const p = host.player;
    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.attackAnim > 0) this.attackAnim--;

    const dp = this.distanceTo(p.x, p.y, p.z);
    const near = dp < HEAR_RANGE && !p.dead && !p.creative;
    const moving = Math.hypot(p.vx, p.vz) > 0.02;
    if (near && moving) this.heard += p.sneaking ? 0.4 : 1.5;
    else this.heard -= 0.4;
    this.heard = Math.max(0, Math.min(MAX_HEARD, this.heard));
    if (!this.hunting && this.heard >= HUNT_AT) this.hunting = true;
    if (this.hunting && (!near || this.heard <= 0)) this.hunting = false;

    let forward = 0;
    if (this.hunting && near) {
      const dx = p.x - this.x, dz = p.z - this.z;
      const dist = Math.hypot(dx, dz);
      this.turnTowards(Math.atan2(-dx, -dz), 0.3);
      this.headYaw = 0;
      const reach = 1.9;
      if (dist > reach - 0.3) forward = 1;
      if (dist < reach && Math.abs(p.y - this.y) < 2.5 && this.attackCooldown <= 0) {
        const base = 8 + Math.floor(Math.random() * 5);
        const dmg = host.difficulty === 'easy' ? base * 0.6 : host.difficulty === 'hard' ? base * 1.4 : base;
        host.damagePlayer(dmg, { x: this.x, y: this.y, z: this.z, kind: 'mob' });
        p.vy = Math.max(p.vy, 0.5);
        host.sound('sentinel_hit', this.x, this.y + 1.5, this.z, 0.8, 1);
        this.attackCooldown = 30;
        this.attackAnim = 12;
      }
    } else if (--this.retarget <= 0) {
      // listening: turn the blind head toward the sound of you, or idle about
      this.retarget = 40 + Math.floor(Math.random() * 60);
      if (near && this.heard > 0) {
        const want = Math.atan2(-(p.x - this.x), -(p.z - this.z)) - this.yaw;
        this.headYaw = Math.max(-0.8, Math.min(0.8, wrapAngle(want)));
      } else this.headYaw = (Math.random() - 0.5) * 0.6;
    }

    // step over single blocks, then walk
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (forward !== 0 && this.collidedH && this.onGround) {
      const ax = this.x + fx * (this.width / 2 + 0.3), az = this.z + fz * (this.width / 2 + 0.3);
      if (this.solidAt(host, ax, this.y + 0.5, az) && !this.solidAt(host, ax, this.y + 1.5, az)) this.vy = 0.45;
    }
    if (forward !== 0) {
      const accel = (this.onGround ? this.spec.speed * 0.22 : this.spec.speed * 0.05) * 1.3 * forward;
      this.vx += fx * accel;
      this.vz += fz * accel;
    }
    if (this.inWater) this.vy += 0.03;
    this.physics(host.world, 0.08, 0.98, 0.546);
    this.animateLimbs();
  }

  render(alpha: number, host: EntityHost): void {
    super.render(alpha, host);
    const armL = this.parts.get('armL'), armR = this.parts.get('armR');
    if (armL && armR) {
      const att = this.attackAnim > 0 ? Math.sin((this.attackAnim / 12) * Math.PI) : 0;
      const swing = Math.sin(this.limbPhase) * this.limbAmount * 0.4;
      armL.rotation.x = -swing - att * 1.8;
      armR.rotation.x = swing - att * 1.8;
    }
  }
}
