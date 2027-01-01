import { Mob } from './Mob';
import type { EntityHost } from './Entity';
import { DRAGON_SCALE, dragonModel } from './dragonModel';
import type { Element } from './Elements';
import { ELEMENTS, ELEMENT_NAME, damageMultiplier, mobElement } from './Elements';
import type { EffectKind } from '../render/Effects';
import { IS_LAVA, IS_SOLID } from '../world/BlockRegistry';

/**
 * DRAGON (2.35): a flying creature in one of the six elements. Wild ones live, rarely, in the
 * mountains: they rest on the ground, then circle overhead, and leave you alone unless you hurt one.
 * A Dragon Treat tames a resting one (1 in 4); a Dragon Egg hatches one that is already yours. Yours
 * follows you, fights what you fight with its elemental breath, sits when told, and with a Dragon
 * Saddle on it can be flown: it goes where you look.
 *
 * TRAINING (2.36): a tamed dragon earns experience from Training Treats (10), foes it finishes off (5) and
 * every 100 blocks it carries you (1), up to level 5. Every level: +8 health, +1 breath damage and +6% flying
 * speed. Level 2: it breathes when its rider asks. Level 4: it breathes twice as often.
 * BREEDING (2.41): two grown dragons of yours that are in full health and given a Dragon Treat each lay an egg
 * between them. The young one takes one element from each: with two it breathes whichever works better. It needs
 * YOUNG_TICKS to grow up; until then it cannot be ridden.
 * ARMOUR (2.36): iron, gold or diamond dragon armour turns aside 25%, 35% or 50% of every blow.
 */
export const DRAGON_ELEMENTS: Element[] = ELEMENTS;
/** Experience needed for levels 1 to 5. */
export const DRAGON_LEVEL_XP = [10, 30, 60, 100, 150];
export const DRAGON_MAX_LEVEL = DRAGON_LEVEL_XP.length;
export type DragonArmour = 'iron' | 'gold' | 'diamond';
export const DRAGON_ARMOUR: Record<DragonArmour, number> = { iron: 0.25, gold: 0.35, diamond: 0.5 };
export const DRAGON_ASK_LEVEL = 2;
export const DRAGON_TAMING_FOOD = ['dragon_treat'];
/** Food for a tamed dragon, and the health each gives back. */
export const DRAGON_FOOD: Record<string, number> = {
  dragon_treat: 12, steak: 8, cooked_porkchop: 8, cooked_mutton: 6, cooked_chicken: 6,
};
/** How long a hatched dragon takes to grow up, and how long parents rest between eggs. */
export const YOUNG_TICKS = 12000, NEST_REST = 12000;
const LOVE = 900;
export type DragonFeedResult = 'love' | 'grew' | 'tamed' | 'failed' | 'healed' | 'full' | 'angry' | 'no';

const BREATH: Record<Element, EffectKind> = { fire: 'flame', water: 'splash', grass: 'happy', electric: 'crit', ice: 'snow', stone: 'smoke', air: 'poof' };
const FLY_SPEED = 0.55;     // ridden, blocks a tick
const CEILING = 150;
type Phase = 'perch' | 'circle' | 'land';

export class Dragon extends Mob {
  element: Element;
  /** 2.41: a second element, from the other parent. */
  element2: Element | null = null;
  /** Ticks until it is grown. */
  young = 0;
  /** Ticks it will go on looking for a mate, and ticks of rest after an egg. */
  love = 0;
  rest = 0;
  tamed = false;
  sitting = false;
  /** Ticks left of being angry with the player (wild ones only). */
  anger = 0;
  /** 0-5: see TRAINING above. */
  trainLevel = 0;
  trainXp = 0;
  armour: DragonArmour | null = null;
  /** Set when it gains a level; the game tells the player and clears it. */
  levelled = false;
  private flown = 0;
  /** Ridden: coming down so the rider can get off. */
  landing = false;
  private foe: Mob | null = null;
  private phase: Phase = 'perch';
  private phaseTicks = Math.floor(Math.random() * 200);
  private circleAngle = Math.random() * Math.PI * 2;
  private home: { x: number; y: number; z: number } | null = null;
  private breathCooldown = 0;
  private scan = 0;
  private flap = 0;
  private tilt = 0;

  constructor(host?: EntityHost, element: Element = DRAGON_ELEMENTS[Math.floor(Math.random() * DRAGON_ELEMENTS.length)]) {
    super('dragon', host, dragonModel(element));
    this.element = element;
    this.knockbackTaken = 0.2;
  }

  get isBaby(): boolean { return this.young > 0; }
  get elements(): Element[] { return this.element2 ? [this.element, this.element2] : [this.element]; }
  get elementName(): string { return this.elements.map((e) => ELEMENT_NAME[e]).join(' and '); }
  /** Its stronger breath against this creature. */
  private bestElement(at: Mob): Element {
    const d = mobElement(at.mobType);
    return this.elements.reduce((a, b) => (damageMultiplier(b, d) > damageMultiplier(a, d) ? b : a));
  }
  get maxHealth(): number { return this.spec.health + this.trainLevel * 8; }
  get breathDamage(): number { return (this.spec.attack ?? 6) + this.trainLevel; }

  /** Experience; returns true if it went up a level. */
  gainXp(n: number): boolean {
    if (!this.tamed || this.trainLevel >= DRAGON_MAX_LEVEL) return false;
    this.trainXp += n;
    let up = false;
    while (this.trainLevel < DRAGON_MAX_LEVEL && this.trainXp >= DRAGON_LEVEL_XP[this.trainLevel]) {
      this.trainLevel++;
      this.health = Math.min(this.maxHealth, this.health + 8);
      up = true;
    }
    if (up) this.levelled = true;
    return up;
  }

  hurt(amount: number, host: EntityHost, kx: number, kz: number, byPlayer: boolean, attacker?: Mob): void {
    super.hurt(amount * (1 - (this.armour ? DRAGON_ARMOUR[this.armour] : 0)), host, kx, kz, byPlayer, attacker);
  }

  /** What it was wearing is not lost with it. */
  protected die(host: EntityHost, byPlayer: boolean): void {
    if (this.saddled) host.spawnItem({ id: 'dragon_saddle', count: 1 }, this.x, this.y + 0.6, this.z);
    if (this.armour) host.spawnItem({ id: `dragon_armour_${this.armour}`, count: 1 }, this.x, this.y + 0.6, this.z);
    super.die(host, byPlayer);
  }

  setElement(el: Element, second: Element | null = null): void {
    this.element = el;
    this.element2 = second === el ? null : second;
    this.setModel(dragonModel(el, this.element2));
  }

  tame(): void {
    this.tamed = true;
    this.petOfPlayer = true;
    this.persistent = true;
    this.sitting = false;
    this.anger = 0;
    this.foe = null;
    this.health = this.maxHealth;
  }

  feed(host: EntityHost, item: string): DragonFeedResult {
    if (!this.alive) return 'no';
    if (!this.tamed) {
      if (!DRAGON_TAMING_FOOD.includes(item)) return 'no';
      if (this.anger > 0) return 'angry';
      host.sound('eat', this.x, this.y + 1, this.z, 0.7, 0.7);
      this.setPhase('perch');   // it stays for more
      if (Math.random() < 0.25) {
        this.tame();
        host.effect('heart', this.x, this.y + this.height + 0.4, this.z, 8);
        return 'tamed';
      }
      host.effect('smoke', this.x, this.y + this.height + 0.2, this.z, 5);
      return 'failed';
    }
    const heal = DRAGON_FOOD[item];
    if (!heal) return 'no';
    if (this.young > 0) {
      this.young = Math.max(0, this.young - (item === 'dragon_treat' ? 2400 : 600));
      this.health = Math.min(this.maxHealth, this.health + heal);
      host.effect('happy', this.x, this.y + this.height + 0.2, this.z, 6);
      host.sound('eat', this.x, this.y + 1, this.z, 0.6, 1.2);
      return 'grew';
    }
    if (item === 'dragon_treat' && this.health >= this.maxHealth && this.love <= 0 && this.rest <= 0 && !this.rider) {
      this.love = LOVE;
      host.effect('heart', this.x, this.y + this.height + 0.4, this.z, 8);
      host.sound('eat', this.x, this.y + 1, this.z, 0.7, 0.7);
      return 'love';
    }
    if (this.health >= this.maxHealth) return 'full';
    this.health = Math.min(this.maxHealth, this.health + heal);
    host.effect('heart', this.x, this.y + this.height + 0.4, this.z, 3);
    host.sound('eat', this.x, this.y + 1, this.z, 0.7, 0.7);
    return 'healed';
  }

  toggleSit(host: EntityHost): void {
    if (!this.tamed) return;
    this.sitting = !this.sitting;
    this.foe = null;
    host.sound('drake_wings', this.x, this.y + 1, this.z, 0.4, this.sitting ? 1.2 : 1.5);
  }

  protected onHurt(_host: EntityHost, byPlayer: boolean, attacker?: Mob): void {
    this.panic = 0;
    if (this.tamed) this.sitting = false;
    if (attacker && attacker !== this) { if (!attacker.petOfPlayer || !this.tamed) this.foe = attacker; }
    else if (byPlayer && !this.tamed) this.anger = 400;
  }

  // ------------------------------------------------------------------ flying
  private setPhase(p: Phase): void { this.phase = p; this.phaseTicks = 0; }

  /** Steers the velocity towards a point; returns the distance to it. */
  private flyTo(tx: number, ty: number, tz: number, speed: number): number {
    const dx = tx - this.x, dy = ty - this.y, dz = tz - this.z;
    const d = Math.hypot(dx, dy, dz) || 1, s = Math.min(speed, d * 0.15);
    // blocked by a hill or a tree: climb over it
    const up = this.collidedH ? 0.3 : (dy / d) * s;
    this.vx += ((dx / d) * s - this.vx) * 0.12;
    this.vy += (up - this.vy) * 0.15;
    this.vz += ((dz / d) * s - this.vz) * 0.12;
    if (Math.hypot(dx, dz) > 0.8) this.turnTowards(Math.atan2(-dx, -dz), 0.12);
    return d;
  }

  /** Moves by the current velocity with collisions, without falling. */
  private glide(host: EntityHost): void {
    if (this.y > CEILING && this.vy > 0) this.vy = 0;
    this.physics(host.world, 0, 1, 1, 1);
    this.animateLimbs();
  }

  /** Standing (or dropping gently to the ground). */
  private stand(host: EntityHost): void {
    this.vx *= 0.5; this.vz *= 0.5;
    this.vy = Math.max(this.vy, -0.35);
    this.physics(host.world, 0.04, 0.98, 0.546);
    this.animateLimbs();
  }

  // ------------------------------------------------------------------ breath
  /** Breathes at a creature, or at the player (null), if it can see them. Returns true if it did. */
  breathe(host: EntityHost, at: Mob | null): boolean {
    if (this.breathCooldown > 0) return false;
    const p = host.player;
    const tx = at ? at.x : p.x, ty = at ? at.y + at.height * 0.6 : p.y + 1, tz = at ? at.z : p.z;
    if (!this.canSee(host, tx, ty, tz)) return false;
    this.blast(host, tx, ty, tz);
    if (at) {
      const el = this.bestElement(at), mult = damageMultiplier(el, mobElement(at.mobType));
      at.hurt(this.breathDamage * mult, host, tx - this.x, tz - this.z, false, this);
      if (el === 'fire' && !at.spec.fireproof) at.fireTicks = Math.max(at.fireTicks, 60);
      if (el === 'air' && at.alive) { const l = Math.hypot(tx - this.x, tz - this.z) || 1; at.vx += (tx - this.x) / l * 0.5; at.vz += (tz - this.z) / l * 0.5; }   // a gust
      if (!at.alive && at.spec.hostile) this.gainXp(5);
    } else {
      const dmg = host.difficulty === 'easy' ? 3 : host.difficulty === 'hard' ? 7 : 5;
      host.damagePlayer(dmg, { x: this.x, y: this.y, z: this.z, kind: 'mob', mob: this });
    }
    return true;
  }

  /** The breath itself: the stream of particles, the sound and the wait before the next. */
  private blast(host: EntityHost, tx: number, ty: number, tz: number): void {
    this.breathCooldown = this.trainLevel >= 4 ? 20 : 40;
    this.attackAnim = 12;
    const hx = this.x - Math.sin(this.yaw) * 1.8, hy = this.y + this.height, hz = this.z - Math.cos(this.yaw) * 1.8;
    for (let i = 1; i <= 8; i++) host.effect(BREATH[this.elements[i % this.elements.length]], hx + (tx - hx) * i / 8, hy + (ty - hy) * i / 8, hz + (tz - hz) * i / 8, 3);
    host.sound('drake_bolt', this.x, this.y + 1, this.z, 0.6, 1.3);
  }

  /** Its rider asks for a breath: at a creature in their sights, or just ahead. */
  breatheAhead(host: EntityHost, at: Mob | null, tx: number, ty: number, tz: number): boolean {
    if (this.breathCooldown > 0) return false;
    if (at && at !== this && at.alive && !at.petOfPlayer && !at.spec.folk) return this.breathe(host, at);
    this.blast(host, tx, ty, tz);
    return true;
  }

  private validFoe(m: Mob | null): m is Mob {
    return !!m && m.alive && !m.removed && m !== this && !(this.tamed && (m.petOfPlayer || !!m.spec.folk));
  }

  /** Flies at a foe, hovers a few blocks off, and breathes. */
  private fight(host: EntityHost, at: Mob | null): void {
    const t = at ?? host.player;
    const dx = this.x - t.x, dz = this.z - t.z, d = Math.hypot(dx, dz) || 1;
    this.flyTo(t.x + (dx / d) * 4, t.y + 2.5, t.z + (dz / d) * 4, 0.4);
    this.turnTowards(Math.atan2(dx, dz), 0.3);
    this.glide(host);
    if (this.distanceTo(t.x, t.y, t.z) < 9) this.breathe(host, at);
  }

  // ------------------------------------------------------------------ tick
  tick(host: EntityHost): void {
    if (!this.tickCommon(host)) return;
    if (!this.home) this.home = { x: this.x, y: this.y, z: this.z };
    if (this.breathCooldown > 0) this.breathCooldown--;
    if (this.young > 0 && --this.young === 0) host.effect('star', this.x, this.y + 1.5, this.z, 20);
    if (this.rest > 0) this.rest--;
    if (!this.onGround) {
      this.flap += 0.22;
      if (this.age % 40 === 0) host.sound('drake_wings', this.x, this.y + 1, this.z, 0.25, 1.5);
    }
    if (this.rider) this.tickFlown(host);
    else { this.landing = false; if (this.tamed) this.tickTamed(host); else this.tickWild(host); }
  }

  /** Flown by the player: forward goes where they look, Jump climbs; let go and it hovers. */
  private tickFlown(host: EntityHost): void {
    const c = this.control;
    this.sitting = false; this.foe = null;
    this.turnTowards(this.riderYaw, 0.15);
    if (c.jump) this.landing = false;
    const pitch = host.player.pitch;
    const f = Math.max(0, c.forward) * (1 + this.trainLevel * 0.06);
    let wx = -Math.sin(this.yaw) * Math.cos(pitch) * f * FLY_SPEED;
    let wz = -Math.cos(this.yaw) * Math.cos(pitch) * f * FLY_SPEED;
    let wy = Math.sin(pitch) * f * FLY_SPEED;
    if (c.jump) wy = 0.35;
    if (this.landing) {
      wx *= 0.4; wz *= 0.4; wy = -0.25;
      // never sets you down in lava or over the void
      for (let i = 0; i < 4; i++) if (IS_LAVA[host.world.getBlock(Math.floor(this.x), Math.floor(this.y) - i, Math.floor(this.z))]) this.landing = false;
      if (this.y < 3 || !this.landing) { this.landing = false; wy = 0.1; }
    } else if (this.onGround && wy < 0.12) {
      wx *= 0.35; wz *= 0.35;                          // walks
      wy = this.collidedH && f > 0 ? 0.3 : -0.08;      // and hops up a step
    }
    this.vx += (wx - this.vx) * 0.15;
    this.vz += (wz - this.vz) * 0.15;
    this.vy = this.onGround && wy < 0 ? wy : this.vy + (wy - this.vy) * 0.2;
    this.glide(host);
    this.flown += Math.hypot(this.x - this.prevX, this.y - this.prevY, this.z - this.prevZ);
    if (this.flown >= 100) { this.flown -= 100; this.gainXp(1); }
  }

  /** Called by a Dragon Whistle: comes to its owner from anywhere. */
  come(host: EntityHost): void {
    if (!this.tamed || this.rider) return;
    this.sitting = false; this.foe = null;
    if (this.distanceTo(host.player.x, host.player.y, host.player.z) > 24) this.catchUp(host);
  }

  /** In love: goes to another of yours that is too, and they lay an egg. Returns true while it is busy with that. */
  private court(host: EntityHost): boolean {
    this.love--;
    if (this.age % 20 === 0) host.effect('heart', this.x, this.y + this.height + 0.3, this.z, 2);
    const mate = host.entities.mobsNear(this.x, this.y, this.z, 16).find((m): m is Dragon => m instanceof Dragon && m !== this && m.tamed && m.alive && !m.removed && m.love > 0 && !m.rider);
    if (!mate) return false;
    if (this.distanceTo(mate.x, mate.y, mate.z) > 3.6) { this.flyTo(mate.x, mate.y + 0.6, mate.z, 0.3); this.glide(host); return true; }
    this.stand(host);
    // (only one of the two lays it)
    this.love = mate.love = 0; this.rest = mate.rest = NEST_REST;
    const pick = (d: Dragon) => d.elements[Math.floor(Math.random() * d.elements.length)];
    const pair = Math.random() < 0.5 ? [pick(this), pick(mate)] : [pick(mate), pick(this)];
    host.spawnItem({ id: `dragon_egg_${pair[0]}`, count: 1, mix: pair[1] }, (this.x + mate.x) / 2, (this.y + mate.y) / 2 + 0.6, (this.z + mate.z) / 2);
    host.effect('heart', (this.x + mate.x) / 2, this.y + 1.5, (this.z + mate.z) / 2, 14);
    host.sound('levelup', this.x, this.y + 1, this.z, 0.5, 1.3);
    host.dragonEgg?.(pair[0], pair[0] !== pair[1] ? pair[1] : null);
    return true;
  }

  private tickTamed(host: EntityHost): void {
    const p = host.player;
    if (this.love > 0 && this.court(host)) return;
    if (this.sitting || p.dead) { this.stand(host); return; }
    if (++this.scan >= 10) {
      this.scan = 0;
      if (!this.validFoe(this.foe)) { const t = host.ownerFightTarget(); this.foe = this.validFoe(t) ? t : null; }
    }
    const d = this.distanceTo(p.x, p.y, p.z);
    const foe = this.foe;
    if (this.validFoe(foe) && d < 28 && this.distanceTo(foe.x, foe.y, foe.z) < 24) { this.fight(host, foe); return; }
    this.foe = null;
    if (d > 32 && this.catchUp(host)) return;
    // in the air it keeps going until it is close; on the ground it waits until you have gone a little way
    if (d > (this.onGround ? 8 : 5)) { this.flyTo(p.x, p.y + (d > 10 ? 4 : 1.5), p.z, d > 14 ? 0.6 : 0.35); this.glide(host); return; }
    if (p.flying && !this.onGround) { this.vx *= 0.85; this.vz *= 0.85; this.vy *= 0.85; this.glide(host); return; }
    this.stand(host);
  }

  /** Too far behind: appears at a clear spot near its owner. */
  private catchUp(host: EntityHost): boolean {
    const p = host.player;
    for (const [ox, oz] of [[3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, 3], [3, -3], [-3, -3]]) for (const oy of [0, 1, 2, 3]) {
      const x = Math.floor(p.x + ox) + 0.5, y = Math.floor(p.y + 0.01) + oy, z = Math.floor(p.z + oz) + 0.5;
      if (!host.world.isLoaded(Math.floor(x), Math.floor(z))) continue;
      let free = true;
      for (let dx = -1; dx <= 1 && free; dx++) for (let dz = -1; dz <= 1 && free; dz++) for (let dy = 0; dy < 2; dy++) {
        const b = host.world.getBlock(Math.floor(x) + dx, y + dy, Math.floor(z) + dz);
        if (IS_SOLID[b] || IS_LAVA[b]) { free = false; break; }
      }
      if (!free) continue;
      this.setPos(x, y, z);
      this.vx = this.vy = this.vz = 0;
      host.effect('poof', x, y + 0.6, z, 8);
      return true;
    }
    return false;
  }

  private tickWild(host: EntityHost): void {
    const p = host.player, h = this.home!;
    this.phaseTicks++;
    if (this.anger > 0) {
      this.anger--;
      if (p.dead || p.creative || host.difficulty === 'peaceful' || this.distanceTo(p.x, p.y, p.z) > 40) this.anger = 0;
      else { this.fight(host, null); return; }
    }
    if (this.validFoe(this.foe) && this.distanceTo(this.foe.x, this.foe.y, this.foe.z) < 24) { this.fight(host, this.foe); return; }
    this.foe = null;
    if (this.phase === 'circle') {
      this.circleAngle += 0.02;
      this.flyTo(h.x + Math.cos(this.circleAngle) * 12, h.y + 11, h.z + Math.sin(this.circleAngle) * 12, 0.35);
      this.glide(host);
      if (this.phaseTicks > 500) this.setPhase('land');
    } else if (this.phase === 'land') {
      const flat = Math.hypot(h.x - this.x, h.z - this.z);
      if (flat > 2 && this.phaseTicks < 200) { this.flyTo(h.x, h.y + 3, h.z, 0.3); this.glide(host); }
      else { this.stand(host); if (this.onGround || this.inWater) this.setPhase(this.inWater ? 'circle' : 'perch'); }
    } else {
      this.stand(host);
      if (this.phaseTicks > 500 || this.inWater) this.setPhase('circle');
    }
  }

  // ------------------------------------------------------------------ drawing
  render(alpha: number, host: EntityHost): void {
    super.render(alpha, host);
    const root = this.object.children[0];
    root.rotation.order = 'YXZ';
    const size = DRAGON_SCALE * (this.young > 0 ? 0.42 + 0.4 * (1 - this.young / YOUNG_TICKS) : 1);
    if (root.scale.x !== size) root.scale.setScalar(size);
    const air = !this.onGround && this.deathTime === 0;
    const wantTilt = air ? Math.max(-0.5, Math.min(0.5, -this.vy * 1.2)) : 0;
    this.tilt += (wantTilt - this.tilt) * 0.1;
    root.rotation.x = this.tilt;
    const sit = this.sitting && this.onGround;
    const P = this.parts;
    const set = (n: string, axis: 'x' | 'y' | 'z', v: number) => { const o = P.get(n); if (o) o.rotation[axis] = v; };
    const t = this.age + alpha;
    // wings: a slow beat in the air, folded on the ground
    const beat = Math.sin(this.flap + alpha * 0.22);
    const w = air ? 0.15 + beat * 0.55 : 1.15, tip = air ? -0.1 + Math.sin(this.flap - 0.8) * 0.4 : -2.3;
    set('wingL', 'z', w); set('wingR', 'z', -w); set('wingTipL', 'z', tip); set('wingTipR', 'z', -tip);
    // neck up, head level; it lunges a little when it breathes
    const lunge = this.attackAnim > 0 ? Math.sin((this.attackAnim / 12) * Math.PI) * 0.4 : 0;
    const neck = (air ? -0.35 : -0.8) + lunge + Math.sin(t * 0.05) * 0.04;
    set('neck', 'x', neck); set('head', 'x', -neck + 0.05); set('jaw', 'x', lunge * 1.2);
    set('tail1', 'y', Math.sin(t * 0.06) * 0.15); set('tail2', 'y', Math.sin(t * 0.06 - 0.7) * 0.2); set('tail3', 'y', Math.sin(t * 0.06 - 1.4) * 0.25);
    set('tail1', 'x', air ? 0 : 0.2);
    if (air) for (const n of ['legFL', 'legFR', 'legBL', 'legBR']) set(n, 'x', 0.9);
    else if (sit) { set('legFL', 'x', -1.45); set('legFR', 'x', -1.45); set('legBL', 'x', 1.45); set('legBR', 'x', 1.45); }
    for (const t2 of ['iron', 'gold', 'diamond']) for (const n of ['armour', 'armourRump', 'armourHead']) { const o = P.get(`${n}_${t2}`); if (o) o.visible = this.armour === t2; }
    root.position.y = sit ? -0.5 : 0;   // lies down with its legs out
  }

  // ------------------------------------------------------------------ saving
  serialize(): Record<string, unknown> | null {
    const s = super.serialize();
    if (s) s.dr = { element: this.element, tamed: this.tamed, sitting: this.sitting, trainLevel: this.trainLevel, trainXp: this.trainXp, armour: this.armour, ...(this.element2 ? { element2: this.element2 } : {}), ...(this.young > 0 ? { young: this.young } : {}), ...(this.rest > 0 ? { rest: this.rest } : {}) };
    return s;
  }

  restore(d: Record<string, unknown>): void {
    if (DRAGON_ELEMENTS.includes(d.element as Element)) this.setElement(d.element as Element, DRAGON_ELEMENTS.includes(d.element2 as Element) ? d.element2 as Element : null);
    if (typeof d.young === 'number') this.young = Math.max(0, Math.min(YOUNG_TICKS, d.young));
    if (typeof d.rest === 'number') this.rest = Math.max(0, Math.min(NEST_REST, d.rest));
    if (d.tamed === true) {
      const h = this.health;
      this.tame();
      this.health = h;   // (tame() heals; loading a world must not)
      this.sitting = d.sitting === true;
    }
    if (typeof d.trainLevel === 'number') this.trainLevel = Math.max(0, Math.min(DRAGON_MAX_LEVEL, Math.floor(d.trainLevel)));
    if (typeof d.trainXp === 'number') this.trainXp = Math.max(0, d.trainXp);
    if (typeof d.armour === 'string' && d.armour in DRAGON_ARMOUR) this.armour = d.armour as DragonArmour;
  }
}
