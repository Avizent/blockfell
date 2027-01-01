import * as THREE from 'three';
import { BIOMES, BIOME_BADLANDS, BIOME_BEACH, BIOME_BIRCH, BIOME_DESERT, BIOME_MOUNTAINS, BIOME_REEDWOOD, BIOME_SNOWY, BIOME_SWAMP, BIOME_TAIGA } from '../world/BiomeSystem';
import { OVERWORLD } from '../world/dims';
import { Villager } from '../entities/Villager';
import { WanderingTrader } from '../entities/WanderingTrader';
import { MOB_SPECS } from '../entities/Mob';
import type { MobType } from '../entities/mobModels';
import { getItem } from '../inventory/ItemRegistry';
import { makeStack } from '../inventory/ItemStack';
import { compassName } from '../render/mapImage';
import { mulberry32 } from '../core/rng';
import { ui, pushChat } from '../ui/uiStore';
import type { Game } from './Game';

/**
 * QUESTS (2.42): now and then a villager wants something: goods, dangerous creatures seen off, a far place looked at,
 * a parcel carried to a neighbour, or a Wildling battle won. A gold "!" floats over one with a job for you and a "?"
 * over one you can go back to. They pay in Amber, experience and standing in the village.
 */
export type QuestKind = 'fetch' | 'slay' | 'visit' | 'deliver' | 'battle';
export interface Quest {
  id: number; kind: QuestKind;
  /** Who asked: the villager's own seed, name and village. */
  seed: number; giver: string; village: string | null; place: string;
  need: number; have: number;
  item?: string; foe?: MobType | 'any'; biome?: number; x?: number; z?: number; to?: { seed: number; name: string };
  pay: number; rep: number; bonus?: [string, number];
}
export const QUEST_MAX = 3;
/** How likely a villager is to want something on any one day. */
const CHANCE = 0.4;
type Want = [item: string, n: number, pay: number];
const WANTS: Want[] = [
  ['wheat', 12, 3], ['bread', 4, 3], ['log', 16, 3], ['cobblestone', 32, 3], ['wool', 6, 3], ['coal', 10, 3], ['apple', 4, 3], ['carrot', 8, 3], ['potato', 8, 3], ['leather', 4, 4], ['feather', 6, 3],
  ['cooked_trout', 3, 4], ['berries', 8, 4], ['sapling_oak', 4, 4], ['iron_ingot', 6, 6], ['glass', 12, 5], ['bricks', 12, 6], ['pumpkin', 3, 6], ['melon_slice', 10, 5], ['string', 6, 4], ['bone', 6, 4], ['arrow', 16, 5], ['bamboo', 10, 5],
  ['honey', 2, 7], ['honeycomb', 4, 7], ['gold_ingot', 3, 9], ['rune_shard', 4, 8], ['tide_shard', 2, 9], ['lantern', 2, 6], ['diamond', 1, 14],
];
const FOES: [MobType | 'any', number, number][] = [['shambler', 4, 6], ['skeleton', 3, 7], ['crawler', 3, 6], ['powderbug', 2, 7], ['any', 6, 8]];
const PLACES = [BIOME_DESERT, BIOME_SNOWY, BIOME_SWAMP, BIOME_REEDWOOD, BIOME_TAIGA, BIOME_BIRCH, BIOME_BADLANDS, BIOME_BEACH, BIOME_MOUNTAINS];
const BONUS: [string, number][] = [['rune_shard', 3], ['name_tag', 1], ['capture_orb', 2], ['pumpkin_seeds', 3], ['melon_seeds', 3], ['sapling_birch', 2], ['firework', 4], ['sky_rocket', 3], ['redstone', 8], ['bone_meal', 8]];
/** "a Pumpkin", "4 Apples", "12 Wheat". */
const many = (n: number, one: string) => { const mass = /s$|wool|wheat|bread|glass|coal|string|leather|bamboo|cobblestone|trout/i.test(one); return n === 1 && !mass ? `${/^[aeiou]/i.test(one) ? 'an' : 'a'} ${one}` : `${n} ${mass ? one : one + 's'}`; };

export class Quests {
  active: Quest[] = [];
  /** The last day each villager (by seed) had a quest finished or turned down. */
  done: Record<number, number> = {};
  private made = new Map<number, { day: number; q: Quest | null }>();
  private marks = new Map<Villager, { sprite: THREE.Sprite; text: string }>();
  private nextId = 1;
  talking: Villager | null = null;
  constructor(private g: Game) {}

  /** What this villager would like today (null = nothing). The same answer all day. */
  offer(v: Villager): Quest | null {
    const g = this.g, day = g.dayNight.day;
    if (v.isChild || v.companion || v instanceof WanderingTrader || v.mobType !== 'villager' || g.dim !== OVERWORLD || this.done[v.seed] === day) return null;
    const c = this.made.get(v.seed);
    if (c && c.day === day) return c.q;
    const rnd = mulberry32(v.seed * 31 + day * 1009), q = rnd() < CHANCE ? this.make(v, rnd) : null;
    this.made.set(v.seed, { day, q });
    return q;
  }

  private make(v: Villager, rnd: () => number): Quest | null {
    const g = this.g, pick = <T>(a: T[]): T => a[Math.floor(rnd() * a.length)];
    const base = { id: 0, seed: v.seed, giver: v.name, village: v.villageId, place: v.villageId ? g.villages.name(v.villageId) : '', have: 0 };
    const kinds: QuestKind[] = ['fetch', 'fetch', 'fetch', 'visit', 'deliver'];
    if (g.difficulty !== 'peaceful') kinds.push('slay', 'slay');
    if ((g.progress.stats.wildlings_caught ?? 0) > 0) kinds.push('battle');
    const kind = pick(kinds), bonus = rnd() < 0.3 ? { bonus: pick(BONUS) } : {};
    if (kind === 'slay') { const [foe, need, pay] = pick(FOES); return { ...base, kind, foe, need, pay, rep: 8, ...bonus }; }
    if (kind === 'battle') return { ...base, kind, need: 1, pay: 5, rep: 5, ...bonus };
    if (kind === 'deliver') {
      const near = g.entities.list.filter((e): e is Villager => e instanceof Villager && !(e instanceof WanderingTrader) && e !== v && e.alive && !e.removed && !e.isChild && e.seed !== v.seed && e.villageId === v.villageId && e.mobType === 'villager');
      if (near.length) { const t = pick(near); return { ...base, kind, need: 1, to: { seed: t.seed, name: t.name }, pay: 3, rep: 6, ...bonus }; }
    }
    if (kind === 'visit') {
      const spot = this.findPlace(v.x, v.z, rnd);
      if (spot) return { ...base, kind, need: 1, biome: spot.biome, x: spot.x, z: spot.z, pay: Math.min(12, 4 + Math.floor(spot.d / 90)), rep: 6, ...bonus };
    }
    const [item, need, pay] = pick(WANTS.filter((w) => getItem(w[0]) && !(w[0] === 'bamboo' && g.world.genVersion < 12)));
    return { ...base, kind: 'fetch', item, need, pay, rep: 6, ...bonus };
  }

  /** A different sort of country within a good walk. */
  private findPlace(x: number, z: number, rnd: () => number): { biome: number; x: number; z: number; d: number } | null {
    const gen = this.g.world.generator, home = gen.column(Math.floor(x), Math.floor(z)).biome, a0 = rnd() * Math.PI * 2, found = new Map<number, { biome: number; x: number; z: number; d: number }>();
    for (let d = 140; d <= 800; d += 60) for (let i = 0; i < 14; i++) {
      const a = a0 + (i / 14) * Math.PI * 2, px = Math.floor(x + Math.cos(a) * d), pz = Math.floor(z + Math.sin(a) * d), b = gen.column(px, pz).biome;
      if (b !== home && PLACES.includes(b) && !found.has(b)) found.set(b, { biome: b, x: px, z: pz, d });
    }
    const all = [...found.values()];
    return all.length ? all[Math.floor(rnd() * all.length)] : null;
  }

  // ---- words
  ask(q: Quest): string {
    switch (q.kind) {
      case 'fetch': return `Could you bring me ${many(q.need, getItem(q.item!).name)}?`;
      case 'slay': return q.foe === 'any' ? `The nights are not safe. Would you see off ${q.need} hostile creatures?` : `Would you see off ${many(q.need, MOB_SPECS[q.foe as MobType].name)} for us?`;
      case 'visit': return `I have always wondered about the ${BIOMES[q.biome!].name.toLowerCase()} to the ${this.way(q)}. Would you go and look, and tell me about it?`;
      case 'deliver': return `Would you take this parcel to ${q.to!.name}?`;
      case 'battle': return 'I love a good Wildling battle! Win one, and come and tell me all about it.';
    }
  }
  /** One line for the list. */
  line(q: Quest): string {
    if (this.ready(q)) return q.kind === 'deliver' ? `Take the parcel to ${q.to!.name}` : `Go back to ${q.giver}`;
    switch (q.kind) {
      case 'fetch': return `${getItem(q.item!).name}: ${Math.min(q.need, this.g.inventory.countItem(q.item!))} of ${q.need}`;
      case 'slay': return `${q.foe === 'any' ? 'Hostile creatures' : MOB_SPECS[q.foe as MobType].name}: ${q.have} of ${q.need}`;
      case 'visit': { const p = this.g.player, d = Math.round(Math.hypot(q.x! - p.x, q.z! - p.z)); return `${BIOMES[q.biome!].name}: ${d > 30 ? `${d} blocks ${compassName(q.x! - p.x, q.z! - p.z)}` : 'somewhere here'}`; }
      case 'deliver': return `Parcel for ${q.to!.name}`;
      case 'battle': return 'Win a Wildling battle';
    }
  }
  private way(q: Quest): string { const p = this.g.player, d = Math.round(Math.hypot(q.x! - p.x, q.z! - p.z) / 10) * 10; return `${compassName(q.x! - p.x, q.z! - p.z)}, about ${d} blocks away`; }
  reward(q: Quest): string { return `${q.pay} amber, ${q.rep} standing${q.place ? ` in ${q.place}` : ''}${q.bonus ? `, and ${q.bonus[1]} ${getItem(q.bonus[0]).name}` : ''}`; }
  ready(q: Quest): boolean { return q.kind === 'fetch' ? this.g.inventory.countItem(q.item!) >= q.need : q.kind === 'deliver' ? this.g.inventory.countItem('parcel') > 0 : q.have >= q.need; }

  // ---- talking
  /** The quest to talk about with this villager: to hand in, in hand, or on offer. */
  private about(v: Villager): { q: Quest; state: 'offer' | 'doing' | 'ready' } | null {
    const to = this.active.find((q) => q.kind === 'deliver' && q.to!.seed === v.seed && this.ready(q));
    if (to) return { q: to, state: 'ready' };
    const mine = this.active.find((q) => q.seed === v.seed);
    if (mine) return { q: mine, state: mine.kind !== 'deliver' && this.ready(mine) ? 'ready' : 'doing' };
    const o = this.offer(v);
    return o && this.active.length < QUEST_MAX ? { q: o, state: 'offer' } : null;
  }

  /** Right-click on a villager. Returns true if it opened the quest page. */
  talk(v: Villager, canTrade: boolean): boolean {
    const a = this.about(v), st = this.g.villages.standing(v.villageId).key;
    if (!a || st === 'distrustful' || st === 'hostile') return false;
    if (a.state === 'doing' && a.q.kind === 'deliver' && this.g.inventory.countItem('parcel') === 0) { this.parcel(); pushChat(`${v.name} gives you another parcel. Do take care of this one!`); }
    this.talking = v;
    v.tradingWith = true;
    const giving = a.q.kind === 'deliver' && a.q.to!.seed === v.seed;
    ui.set({ quest: { name: v.name, state: a.state, text: a.state === 'offer' ? this.ask(a.q) : a.state === 'ready' ? (giving ? `A parcel from ${a.q.giver}? How kind of you to bring it!` : a.q.kind === 'visit' ? `So that is what the ${BIOMES[a.q.biome!].name.toLowerCase()} is like! Thank you.` : a.q.kind === 'fetch' ? 'You have everything I asked for!' : 'You did it! Thank you.') : this.ask(a.q), progress: a.state === 'doing' ? this.line(a.q) : '', reward: this.reward(a.q), trade: canTrade } });
    this.g.sound('villager', v.x, v.y + 1.6, v.z, 0.7, a.state === 'offer' ? 1.2 : 1);
    this.g.engine.openOverlay('quest');
    return true;
  }
  close(): void { if (this.talking) this.talking.tradingWith = false; this.talking = null; ui.set({ quest: null }); }

  private parcel(): void { const s = makeStack('parcel'), left = this.g.giveItem(s); if (left) this.g.scatter(s, this.g.player.x, this.g.player.y + 0.5, this.g.player.z); }

  accept(): void {
    const v = this.talking, q = v && this.offer(v);
    if (!v || !q || this.active.length >= QUEST_MAX) return;
    this.active.push({ ...q, id: this.nextId++ });
    this.done[v.seed] = this.g.dayNight.day;
    if (q.kind === 'deliver') this.parcel();
    this.g.sound('villager_yes', v.x, v.y + 1.6, v.z, 0.7, 1.1);
    pushChat(`New quest from ${q.giver}: ${this.line(q)}. Your quests are on the game menu.`);
    this.show();
  }
  decline(): void { const v = this.talking; if (v && this.offer(v)) this.done[v.seed] = this.g.dayNight.day; }

  /** Hands in, and is paid. */
  finish(): boolean {
    const v = this.talking, a = v && this.about(v), g = this.g;
    if (!v || !a || a.state !== 'ready') return false;
    const q = a.q;
    if (q.kind === 'fetch' && !g.inventory.consumeItem(q.item!, q.need)) return false;
    if (q.kind === 'deliver' && !g.inventory.consumeItem('parcel', 1)) return false;
    g.inventory.changed();
    this.active = this.active.filter((o) => o.id !== q.id);
    this.done[q.seed] = g.dayNight.day;
    for (const [id, n] of [['amber', q.pay] as [string, number], ...(q.bonus ? [q.bonus] : [])]) { const s = makeStack(id, n), left = g.giveItem(s); if (left) g.scatter(s, g.player.x, g.player.y + 0.5, g.player.z); }
    g.spawnXp(q.pay * 2, g.player.x, g.player.y + 0.5, g.player.z);
    g.villages.addRep(q.village, q.rep);
    g.progress.add('quests_done'); g.progress.grant('quest');
    if ((g.progress.stats.quests_done ?? 0) >= 10) g.progress.grant('quest_ten');
    g.effect('happy', v.x, v.y + 2, v.z, 12);
    g.sound('levelup', g.player.x, g.player.y + 1, g.player.z, 0.6, 1.1);
    pushChat(`Quest done! ${this.reward(q)}.`);
    this.show();
    return true;
  }
  abandon(id: number): void {
    const q = this.active.find((o) => o.id === id);
    if (!q) return;
    this.active = this.active.filter((o) => o !== q);
    if (q.kind === 'deliver') { this.g.inventory.consumeItem('parcel', 1); this.g.inventory.changed(); }
    this.show();
  }

  // ---- what happens in the world
  killed(type: string): void { for (const q of this.active) if (q.kind === 'slay' && q.have < q.need && (q.foe === type || (q.foe === 'any' && MOB_SPECS[type as MobType]?.hostile))) this.step(q); }
  battleWon(): void { for (const q of this.active) if (q.kind === 'battle' && q.have < 1) this.step(q); }
  private step(q: Quest): void {
    q.have++;
    if (q.have >= q.need) { pushChat(`That's what ${q.giver} wanted! Go back and tell them.`); this.g.sound('levelup', this.g.player.x, this.g.player.y + 1, this.g.player.z, 0.4, 1.4); }
    this.show();
  }

  tick(): void {
    const g = this.g, p = g.player;
    if (g.tickCount % 20 !== 0) return;
    if (g.dim === OVERWORLD && !p.dead) {
      const b = g.world.generator.column(Math.floor(p.x), Math.floor(p.z)).biome;
      for (const q of this.active) if (q.kind === 'visit' && q.have < 1 && q.biome === b && Math.hypot(p.x - q.x!, p.z - q.z!) < 90) this.step(q);
    }
    this.show();
    this.mark();
  }

  private mark(): void {
    const g = this.g, p = g.player, seen = new Set<Villager>();
    for (const e of g.entities.list) {
      if (!(e instanceof Villager) || e.removed || !e.alive || e.distanceTo(p.x, p.y, p.z) > 40) continue;
      const a = this.about(e), text = !a || e.sleeping ? '' : a.state === 'offer' ? '!' : a.state === 'ready' ? '?' : '';
      if (!text) continue;
      seen.add(e);
      const old = this.marks.get(e);
      if (old?.text === text) continue;
      if (old) { old.sprite.removeFromParent(); old.sprite.material.dispose(); }
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(text), transparent: true, depthWrite: false }));
      sprite.scale.set(0.4, 0.52, 1); sprite.position.y = 2.5;
      e.object.add(sprite);
      this.marks.set(e, { sprite, text });
    }
    for (const [v, m] of this.marks) if (!seen.has(v)) { m.sprite.removeFromParent(); m.sprite.material.dispose(); this.marks.delete(v); }
  }

  private shown = '';
  show(): void {
    const rows = this.active.map((q) => ({ id: q.id, giver: q.giver, place: q.place, line: this.line(q), ready: this.ready(q), ask: this.ask(q), reward: this.reward(q) })), k = JSON.stringify(rows);
    if (k !== this.shown) { this.shown = k; ui.set({ quests: rows }); }
  }

  save(): unknown {
    const day = this.g.dayNight.day;
    return { active: this.active, done: Object.fromEntries(Object.entries(this.done).filter(([, d]) => d >= day - 1)), next: this.nextId };
  }
  load(d: unknown): void {
    const s = d as { active?: Quest[]; done?: Record<number, number>; next?: number } | null;
    if (!s || typeof s !== 'object') return;
    if (Array.isArray(s.active)) this.active = s.active.filter((q) => q && ['fetch', 'slay', 'visit', 'deliver', 'battle'].includes(q.kind) && typeof q.need === 'number' && typeof q.pay === 'number'
      && (q.kind !== 'deliver' || !!q.to) && (q.kind !== 'fetch' || typeof q.item === 'string') && (q.kind !== 'visit' || !!BIOMES[q.biome!]) && (q.kind !== 'slay' || q.foe === 'any' || !!MOB_SPECS[q.foe as MobType])).slice(0, QUEST_MAX);
    this.done = { ...(s.done ?? {}) };
    this.nextId = Math.max(1, Number(s.next) || 1, ...this.active.map((q) => q.id + 1));
  }
  dispose(): void { for (const m of this.marks.values()) { m.sprite.removeFromParent(); m.sprite.material.dispose(); } this.marks.clear(); ui.set({ quests: [], quest: null }); }
}

const signs = new Map<string, THREE.CanvasTexture>();
function signTexture(text: string): THREE.CanvasTexture {
  let t = signs.get(text);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = 20; c.height = 26;
  const x = c.getContext('2d')!;
  const px = text === '!' ? ['..####..', '..####..', '..####..', '..####..', '...##...', '........', '..####..', '..####..'] : ['.######.', '##....##', '......##', '...####.', '...##...', '........', '...##...', '...##...'];
  for (const [ox, oy, col] of [[-1, 0, '#3a2400'], [1, 0, '#3a2400'], [0, -1, '#3a2400'], [0, 1, '#3a2400'], [0, 0, '#ffd23c']] as const) px.forEach((r, j) => [...r].forEach((q, i) => { if (q === '#') { x.fillStyle = col; x.fillRect(i * 2 + 2 + ox, j * 3 + 1 + oy, 2, 3); } }));
  t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  signs.set(text, t);
  return t;
}
