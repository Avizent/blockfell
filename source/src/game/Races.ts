import * as THREE from 'three';
import { OVERWORLD } from '../world/dims';
import { Dragon } from '../entities/Dragon';
import { dragonModel } from '../entities/dragonModel';
import { ui, pushChat } from '../ui/uiStore';
import { makeStack } from '../inventory/ItemStack';
import type { Game } from './Game';

/**
 * DRAGON RACES (2.41): a Race Post sets a loop of rings in the sky. The clock starts at the first ring and stops at
 * the last. You need a dragon under you (or wings on your back). The best time of each course is kept with the post,
 * with the flight that made it: next time a pale dragon flies it beside you.
 */
export const COURSES = [{ id: 'short', name: 'Short', rings: 6 }, { id: 'medium', name: 'Medium', rings: 10 }, { id: 'long', name: 'Long', rings: 16 }] as const;
export type CourseId = typeof COURSES[number]['id'];
export type Medal = 'gold' | 'silver' | 'bronze';
export const RING_R = 4.5;
const GAP = 24, GHOST_EVERY = 4, GHOST_MAX = 1500;
const PRIZE: Record<Medal, number> = { bronze: 2, silver: 5, gold: 10 };
export interface Ring { x: number; y: number; z: number; nx: number; nz: number }
export interface RaceBest { ticks: number; medal: Medal; ghost: number[] }

/** The rings of a course: a loop that leaves the post and comes back to it, clear of the ground all the way. */
export function layCourse(px: number, py: number, pz: number, n: number, seed: number, ground: (x: number, z: number) => number): Ring[] {
  const rnd = (k: number) => { let h = (Math.imul(seed ^ (k * 374761393), 668265263) ^ Math.imul(px | 0, 1274126177) ^ Math.imul(pz | 0, 2147483647)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const a0 = rnd(0) * Math.PI * 2, turn = rnd(1) < 0.5 ? 1 : -1, R = (GAP * (n + 1)) / (Math.PI * 2), cx = px + Math.cos(a0) * R, cz = pz + Math.sin(a0) * R;
  const pts: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + Math.PI + turn * ((i + 1) / (n + 1)) * Math.PI * 2, r = R * (0.84 + rnd(10 + i) * 0.32);
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
    let g = 62;
    for (let dx = -12; dx <= 12; dx += 6) for (let dz = -12; dz <= 12; dz += 6) g = Math.max(g, ground(Math.floor(x + dx), Math.floor(z + dz)));
    pts.push([x, Math.min(138, g + 15 + rnd(40 + i) * 12), z]);
  }
  // no steeper than a dragon can comfortably climb: lift the lower of two neighbours
  for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) for (const j of [i - 1, i + 1]) if (pts[j] && pts[i][1] < pts[j][1] - 11) pts[i][1] = pts[j][1] - 11;
  return pts.map(([x, y, z], i) => {
    const a = pts[i - 1] ?? [px, py, pz], b = pts[i + 1] ?? [px, py, pz], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return { x, y, z, nx: (b[0] - a[0]) / l, nz: (b[2] - a[2]) / l };
  });
}
export const courseLength = (r: Ring[]): number => r.slice(1).reduce((s, q, i) => s + Math.hypot(q.x - r[i].x, q.y - r[i].y, q.z - r[i].z), 0);
/** Ticks for gold and for silver (an untrained dragon covers about 11 blocks a second flat out). */
export const medalTicks = (len: number): { gold: number; silver: number } => ({ gold: Math.round((len / 9.2) * 20), silver: Math.round((len / 6.8) * 20) });
export const medalFor = (ticks: number, len: number): Medal => { const m = medalTicks(len); return ticks <= m.gold ? 'gold' : ticks <= m.silver ? 'silver' : 'bronze'; };
export const showTime = (ticks: number): string => { const s = ticks / 20; return s >= 60 ? `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}` : `${s.toFixed(1)} s`; };
/** Did the step from a to b go through the ring? */
export function through(r: Ring, a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
  const da = (a.x - r.x) * r.nx + (a.z - r.z) * r.nz, db = (b.x - r.x) * r.nx + (b.z - r.z) * r.nz;
  if (da === db || da * db > 0) return false;
  const t = da / (da - db);
  return Math.hypot(a.x + (b.x - a.x) * t - r.x, a.y + (b.y - a.y) * t - r.y, a.z + (b.z - a.z) * t - r.z) < RING_R;
}

const TORUS = new THREE.TorusGeometry(RING_R, 0.32, 8, 28);
export class Races {
  /** Best runs, by "x,y,z:course". */
  best: Record<string, RaceBest> = {};
  readonly group = new THREE.Group();
  post: { x: number; y: number; z: number } | null = null;
  rings: Ring[] = [];
  at = 0;
  course: CourseId | null = null;
  private start = -1;
  private idle = 0;
  private len = 0;
  private track: number[] = [];
  private last: { x: number; y: number; z: number } | null = null;
  private ghost: THREE.Group | null = null;
  private told = 0;
  constructor(private g: Game) {}

  get running(): boolean { return this.start >= 0; }
  get ticks(): number { return this.start < 0 ? 0 : this.g.tickCount - this.start; }
  private key(id: CourseId): string { return `${this.post!.x},${this.post!.y},${this.post!.z}:${id}`; }

  open(x: number, y: number, z: number): void {
    if (this.g.dim !== OVERWORLD) { pushChat('There is no room for a race here: only under the open sky.'); return; }
    if (this.running) { pushChat('The race is off.'); this.clear(); return; }
    this.post = { x, y, z };
    ui.set({ race: { best: Object.fromEntries(COURSES.map((c) => [c.id, this.best[this.key(c.id)] ? { time: showTime(this.best[this.key(c.id)].ticks), medal: this.best[this.key(c.id)].medal } : null])), set: this.course } });
    this.g.engine.openOverlay('race');
  }

  set(id: CourseId): void {
    const p = this.post;
    if (!p) return;
    this.clear();
    this.post = p; this.course = id;
    const n = COURSES.find((c) => c.id === id)!.rings, gen = this.g.world.generator;
    this.rings = layCourse(p.x + 0.5, p.y, p.z + 0.5, n, this.g.world.seed + n * 7919, (x, z) => Math.max(gen.column(x, z).height, this.g.world.isLoaded(x, z) ? this.g.world.highestSolid(x, z) : 0));
    this.len = courseLength(this.rings);
    this.rings.forEach((r, i) => {
      const m = new THREE.Mesh(TORUS, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: true }));
      m.position.set(r.x, r.y, r.z);
      m.rotation.y = Math.atan2(r.nx, r.nz);
      m.userData.i = i;
      this.group.add(m);
    });
    this.paint();
    const t = medalTicks(this.len);
    pushChat(`${n} rings are up. Fly through the gold one to start the clock: ${showTime(t.gold)} for gold, ${showTime(t.silver)} for silver.`);
  }

  private paint(): void {
    for (const o of this.group.children) {
      if (!(o instanceof THREE.Mesh) || o.userData.i === undefined) continue;
      const i = o.userData.i as number, m = o.material as THREE.MeshBasicMaterial;
      o.visible = i >= this.at;
      m.color.set(i === this.at ? 0xffc93c : i === this.at + 1 ? 0xff8a5c : 0xbfd8ff);
      m.opacity = i === this.at ? 0.95 : i === this.at + 1 ? 0.6 : 0.28;
    }
  }

  clear(): void {
    for (const o of [...this.group.children]) { this.group.remove(o); if (o instanceof THREE.Mesh && o.userData.i !== undefined) (o.material as THREE.Material).dispose(); }
    this.ghost = null; this.rings = []; this.at = 0; this.start = -1; this.idle = 0; this.track = []; this.last = null; this.course = null;
  }

  /** A Race Post was taken down: its records go with it. */
  postGone(x: number, y: number, z: number): void {
    for (const c of COURSES) delete this.best[`${x},${y},${z}:${c.id}`];
    if (this.post && this.post.x === x && this.post.y === y && this.post.z === z) this.clear();
  }

  tick(): void {
    if (!this.rings.length) return;
    const g = this.g, p = g.player, here = { x: p.x, y: p.y + 0.9, z: p.z }, was = this.last;
    this.last = here;
    this.idle++;
    if (p.dead || g.dim !== OVERWORLD) { this.clear(); return; }
    if (this.idle > 2400) { pushChat(this.running ? 'The race is off: that took too long.' : 'The rings fade away.'); this.clear(); return; }
    if (this.running && this.ticks % GHOST_EVERY === 0 && this.track.length < GHOST_MAX * 4) this.track.push(Math.round(p.x * 10), Math.round(p.y * 10), Math.round(p.z * 10), Math.round(p.yaw * 100));
    if (!was || !through(this.rings[this.at], was, here)) return;
    if (!(g.riding instanceof Dragon) && !p.gliding) { if (g.tickCount - this.told > 100) { this.told = g.tickCount; pushChat('Fly through on a dragon, or on your own wings.'); } return; }
    const r = this.rings[this.at];
    this.idle = 0;
    g.effect('star', r.x, r.y, r.z, 24);
    if (this.at === 0) { this.start = g.tickCount; this.track = []; this.raiseGhost(); g.sound('bell', p.x, p.y + 1, p.z, 0.7, 1.6); pushChat('Go!'); }
    else g.sound('levelup', p.x, p.y + 1, p.z, 0.35, 1.2 + this.at * 0.04);
    this.at++;
    if (this.at >= this.rings.length) this.finish(); else this.paint();
  }

  private finish(): void {
    const g = this.g, t = this.ticks, id = this.course!, medal = medalFor(t, this.len), old = this.best[this.key(id)], faster = !old || t < old.ticks;
    const prize = Math.max(0, PRIZE[medal] - (old ? PRIZE[old.medal] : 0));
    pushChat(`Finished in ${showTime(t)}: ${medal}!${faster ? (old ? ` A new best, ${showTime(old.ticks - t)} faster.` : ' Your first time on this course.') : ` (Your best is ${showTime(old.ticks)}.)`}`);
    if (faster) this.best[this.key(id)] = { ticks: t, medal: old && PRIZE[old.medal] > PRIZE[medal] ? old.medal : medal, ghost: this.track.slice() };
    if (prize) { const s = makeStack('amber', prize), left = g.giveItem(s); if (left) g.scatter(s, g.player.x, g.player.y, g.player.z); pushChat(`You win ${prize} amber.`); }
    if (g.riding instanceof Dragon) g.riding.gainXp(medal === 'gold' ? 8 : 4);
    g.progress.add('races_finished'); g.progress.grant('race');
    if (medal === 'gold') g.progress.grant('race_gold');
    g.effect('confetti', g.player.x, g.player.y + 1, g.player.z, 40);
    g.sound('levelup', g.player.x, g.player.y + 1, g.player.z, 0.8, 1);
    const p = this.post;
    this.clear(); this.post = p;
  }

  // ---- the ghost of your best flight
  private raiseGhost(): void {
    const b = this.best[this.key(this.course!)];
    if (!b || b.ghost.length < 8) return;
    const m = dragonModel(g0(this.g)).root.clone(true);
    const pale = new THREE.MeshBasicMaterial({ color: 0xdfeaff, transparent: true, opacity: 0.32, depthWrite: false });
    m.traverse((o) => { if (o instanceof THREE.Mesh) { o.material = pale; if (/^(armour|saddle)/.test(o.parent?.name ?? '') || /^(armour|saddle)/.test(o.name)) o.visible = false; } });
    const q = new THREE.Group();
    q.add(m);
    this.ghost = q;
    this.group.add(q);
  }

  /** Each frame: the ghost's place, and a slow turn of light in the next ring. */
  render(alpha: number): void {
    if (!this.ghost || !this.running) return;
    const b = this.best[this.key(this.course!)], f = (this.ticks + alpha) / GHOST_EVERY, i = Math.floor(f) * 4;
    if (!b || i + 7 >= b.ghost.length) { this.ghost.visible = false; return; }
    const k = f - Math.floor(f), v = (n: number) => b.ghost[i + n] + (b.ghost[i + 4 + n] - b.ghost[i + n]) * k;
    this.ghost.visible = true;
    this.ghost.position.set(v(0) / 10, v(1) / 10 - 1.35, v(2) / 10);
    this.ghost.rotation.y = b.ghost[i + 3] / 100 + Math.PI;
    const beat = Math.sin((this.g.tickCount + alpha) * 0.22);
    this.ghost.traverse((o) => { if (o.name === 'wingL') o.rotation.z = 0.15 + beat * 0.55; if (o.name === 'wingR') o.rotation.z = -0.15 - beat * 0.55; });
  }

  /** What the compass at the top of the screen says. */
  hud(): { label: string; text: string; x: number; z: number } | null {
    if (!this.rings.length) return null;
    const r = this.rings[this.at], p = this.g.player, dy = Math.round(r.y - p.y), d = Math.round(Math.hypot(r.x - p.x, r.z - p.z));
    return { label: this.running ? showTime(this.ticks) : 'Dragon race', text: `Ring ${this.at + 1} of ${this.rings.length}: ${d} blocks${dy > 4 ? `, ${dy} up` : dy < -4 ? `, ${-dy} down` : ''}`, x: r.x, z: r.z };
  }

  load(d: unknown): void {
    if (!d || typeof d !== 'object') return;
    for (const [k, v] of Object.entries(d as Record<string, RaceBest>)) if (/^-?\d+,-?\d+,-?\d+:(short|medium|long)$/.test(k) && v && typeof v.ticks === 'number' && v.medal in PRIZE) this.best[k] = { ticks: v.ticks, medal: v.medal, ghost: Array.isArray(v.ghost) ? v.ghost.filter((n) => Number.isFinite(n)) : [] };
  }
  dispose(): void { this.clear(); this.group.removeFromParent(); }
}
const g0 = (g: Game) => (g.riding instanceof Dragon ? g.riding.element : 'air');
