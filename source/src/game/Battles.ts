import { Wildling, WILD_INFO, WILD_KINDS } from '../entities/Wildling';
import { ORB_ELEMENT, isCaptureOrb, orbCatchBonus, type Element } from '../entities/Elements';
import type { Villager } from '../entities/Villager';
import { Mob } from '../entities/Mob';
import { makeStack } from '../inventory/ItemStack';
import { mulberry32 } from '../core/rng';
import { ui, pushChat } from '../ui/uiStore';
import { act, choose, fighter, gain, MOVE_NAME, xpWon, type Fighter, type Move } from './Battle';
import type { EffectKind } from '../render/Effects';
import type { Game } from './Game';

/** A battle in the world (2.40): the real creatures face each other, the screen shows the choices, and turns take their time. */
/** Ticks between one turn and the next. */
const BEAT = 20;
const SPARK: Record<Element, EffectKind> = { fire: 'flame', water: 'splash', grass: 'happy', electric: 'crit', ice: 'star', stone: 'smoke', air: 'poof' };
interface Side { mobs: Wildling[]; team: Fighter[]; at: number }

export class Battles {
  private mine!: Side;
  private foe!: Side;
  private trainer: Villager | null = null;
  private spot: [number, number, number] = [0, 0, 0];
  private fought = new Set<number>();
  private steps: { t: number; f: () => void }[] = [];
  private log: string[] = [];
  private myTurn = false;
  private over: string | null = null;
  active = false;
  constructor(private g: Game) {}

  /** Your caught Wildlings close by that are fit to fight, nearest first (three at most). */
  team(): Wildling[] {
    const p = this.g.player;
    return this.g.entities.list.filter((e): e is Wildling => e instanceof Wildling && e.caught && !e.trainer && e.alive && !e.removed && e.health > e.maxHealth * 0.1 && e.distanceTo(p.x, p.y, p.z) < 24)
      .sort((a, b) => a.distanceTo(p.x, p.y, p.z) - b.distanceTo(p.x, p.y, p.z)).slice(0, 3);
  }

  start(target: Wildling | Villager): boolean {
    const g = this.g, p = g.player;
    if (this.active) return false;
    const mine = this.team();
    if (!mine.length) { pushChat('You need a Wildling of your own close by, and well enough to battle. Catch one with a Capture Orb; an apple or carrot mends it.'); return false; }
    if (g.entities.mobsNear(p.x, p.y, p.z, 10).some((m) => m instanceof Mob && m.alive && m.spec.hostile)) { pushChat('Not now: there are monsters nearby.'); return false; }
    let foes: Wildling[];
    if (target instanceof Wildling) { foes = [target]; this.trainer = null; }
    else {
      const v = target;
      if (v.isChild) { pushChat(`${v.name} is too young to battle.`); return false; }
      const st = g.villages.standing(v.villageId);
      if (st.key === 'distrustful' || st.key === 'hostile') { pushChat(`${v.name} doesn't want to battle you.`); return false; }
      if (v.battledDay === g.dayNight.day) { pushChat(`${v.name}'s Wildlings are resting. Try again tomorrow.`); return false; }
      const rnd = mulberry32(v.seed + g.dayNight.day * 977), best = Math.max(...mine.map((w) => w.level)), n = Math.min(3, mine.length + (rnd() < 0.3 ? 1 : 0));
      foes = [];
      for (let i = 0; i < n; i++) {
        const w = g.entities.spawnMob(WILD_KINDS[Math.floor(rnd() * WILD_KINDS.length)], v.x, v.y, v.z, g) as Wildling;
        w.trainer = true; w.petOfPlayer = true;
        w.level = Math.max(1, Math.min(10, best + Math.floor(rnd() * 3) - 1 - (n > mine.length ? 1 : 0)));
        foes.push(w);
      }
      this.trainer = v;
    }
    const mk = (w: Wildling) => fighter(w.kind, w.nameTag ?? WILD_INFO[w.kind].name, w.level, w.caught && !w.trainer ? w.health / w.maxHealth : 1);
    this.mine = { mobs: mine, team: mine.map(mk), at: 0 };
    this.foe = { mobs: foes, team: foes.map(mk), at: 0 };
    this.active = true; this.over = null; this.steps = []; this.fought.clear(); this.fought.add(0);
    this.stand();
    const f = this.foe.team[0];
    this.log = [this.trainer ? `${this.trainer.name} sends out ${f.name}, level ${f.level}!` : `The wild ${f.name}, level ${f.level}, stands its ground!`, `Go, ${this.mine.team[0].name}!`];
    this.myTurn = true;
    g.sound('bell', p.x, p.y + 1, p.z, 0.4, 1.5);
    g.engine.openOverlay('battle');
    this.show();
    return true;
  }

  /** Puts the two that are fighting face to face in front of you, and the rest out of the way. */
  private stand(): void {
    const g = this.g, p = g.player, me = this.mine.mobs[this.mine.at], it = this.foe.mobs[this.foe.at];
    const at = this.trainer ?? it, yaw = Math.atan2(-(at.x - p.x), -(at.z - p.z)), fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const put = (w: Mob, ahead: number, side: number) => {
      const x = p.x + fx * ahead - fz * side, z = p.z + fz * ahead + fx * side;
      for (const dy of [0, 1, -1, 2, -2]) {
        const y = Math.floor(p.y) + dy, X = Math.floor(x), Z = Math.floor(z);
        if (g.solidAt(X, y - 1, Z) && !g.solidAt(X, y, Z) && !g.solidAt(X, y + 1, Z)) { w.setPos(x, y, z); return; }
      }
      w.setPos(p.x + fx * 1.2, p.y, p.z + fz * 1.2);
    };
    put(me, 3, -1.25); put(it, 4, 1.25);
    if (this.trainer) { put(this.trainer, 6, 0.2); this.spot = [this.trainer.x, this.trainer.y, this.trainer.z]; }
    for (const w of [...this.mine.mobs, ...this.foe.mobs]) { w.battling = true; w.vx = w.vz = 0; w.object.visible = true; }
    this.foe.mobs.forEach((w, i) => { if (w.trainer && i !== this.foe.at) w.setPos(at.x, at.y, at.z), w.object.visible = false; });
    me.yaw = Math.atan2(-(it.x - me.x), -(it.z - me.z)); it.yaw = Math.atan2(-(me.x - it.x), -(me.z - it.z));
    for (const w of this.mine.mobs) if (w !== me) { put(w, -1.6, w === this.mine.mobs[0] ? -0.8 : 0.8); w.yaw = me.yaw; }
    p.yaw = yaw; p.pitch = -0.28;
  }

  /** The best orb in your bags for this creature. */
  private orb(): { slot: number; id: string } | null {
    if (this.trainer) return null;
    const el = this.foe.team[0].element;
    let best: { slot: number; id: string } | null = null, top = -1;
    this.g.inventory.slots.forEach((s, slot) => { if (!s || !isCaptureOrb(s.id)) return; const b = orbCatchBonus(ORB_ELEMENT[s.id] ?? null, el); if (b > top) { top = b; best = { slot, id: s.id }; } });
    return best;
  }

  private show(): void {
    const view = (f: Fighter) => ({ name: f.name, kind: f.kind, element: f.element, level: f.level, hp: f.hp, max: f.max, braced: f.braced, sharp: f.sharp });
    const m = this.mine.team[this.mine.at];
    ui.set({ battle: { mine: view(m), foe: view(this.foe.team[this.foe.at]), foesLeft: this.foe.team.length - this.foe.at - 1, move: MOVE_NAME[m.kind], log: this.log.slice(-3), turn: this.myTurn && !this.over, over: this.over, orb: this.orb()?.id ?? null, wild: !this.trainer, team: this.mine.team.map((f, i) => ({ i, name: f.name, level: f.level, hp: f.hp, max: f.max, element: f.element, out: i === this.mine.at })) } });
  }
  private say(s: string): void { this.log.push(s); this.show(); }
  private after(n: number, f: () => void): void { this.steps.push({ t: this.g.tickCount + n, f }); }

  tick(): void {
    if (!this.active) return;
    if (this.trainer) { const v = this.trainer; v.setPos(...this.spot); v.vx = v.vz = 0; v.yaw = Math.atan2(-(this.g.player.x - v.x), -(this.g.player.z - v.z)); }
    const due = this.steps.filter((s) => s.t <= this.g.tickCount);
    if (due.length) { this.steps = this.steps.filter((s) => s.t > this.g.tickCount); for (const s of due) if (this.active) s.f(); }
    if (this.active && ui.get().overlay !== 'battle') this.finish();
  }

  private blow(a: Side, d: Side, move: Move): void {
    const A = a.team[a.at], D = d.team[d.at], am = a.mobs[a.at], dm = d.mobs[d.at], b = act(A, D, move), g = this.g;
    am.vy = 0.24;
    const who = (s: Side, f: Fighter) => (s === this.mine ? f.name : this.trainer ? `${this.trainer.name}'s ${f.name}` : `The wild ${f.name}`);
    if (move === 'brace') { g.effect('happy', am.x, am.y + 0.5, am.z, 4); g.sound(am.spec.sound, am.x, am.y, am.z, 0.5, 0.8); this.say(`${who(a, A)} braces itself and gathers its strength.`); return; }
    const name = move === 'knock' ? 'Headbutt' : MOVE_NAME[A.kind];
    g.sound(am.spec.sound, am.x, am.y, am.z, 0.7, 1.3);
    if (!b.hit) { g.sound('throw', dm.x, dm.y, dm.z, 0.4, 1.2); this.say(`${who(a, A)} uses ${name}, but misses!`); return; }
    const k = Math.hypot(dm.x - am.x, dm.z - am.z) || 1;
    dm.vx = ((dm.x - am.x) / k) * 0.12; dm.vz = ((dm.z - am.z) / k) * 0.12; dm.hurtTime = 10;
    g.effect(move === 'knock' ? 'crit' : SPARK[A.element], dm.x, dm.y + dm.height / 2, dm.z, 8 + b.damage);
    g.sound('hurt', dm.x, dm.y, dm.z, 0.5, 1.4);
    this.say(`${who(a, A)} uses ${name}: ${b.damage} damage.${move === 'element' && b.strength > 1 ? ' A strong hit!' : move === 'element' && b.strength < 1 ? ' It barely works.' : ''}`);
  }

  // ---- your choices
  move(m: Move): void {
    if (!this.myTurn || this.over) return;
    this.myTurn = false;
    this.blow(this.mine, this.foe, m);
    this.after(BEAT, () => this.foe.team[this.foe.at].hp > 0 ? this.reply() : this.foeDown());
  }

  swap(i: number): void {
    if (!this.myTurn || this.over || i === this.mine.at || !(this.mine.team[i]?.hp > 0)) return;
    this.myTurn = false;
    this.send(i);
    this.after(BEAT, () => this.reply());
  }

  throwOrb(): void {
    const o = this.orb(), g = this.g;
    if (!this.myTurn || this.over || !o) return;
    this.myTurn = false;
    const w = this.foe.mobs[0], f = this.foe.team[0];
    if (!g.player.creative) { const s = g.inventory.get(o.slot)!; g.inventory.set(o.slot, s.count > 1 ? { ...s, count: s.count - 1 } : null); g.inventory.changed(); }
    g.sound('throw', g.player.x, g.player.y + 1, g.player.z, 0.6, 1); g.effect('star', w.x, w.y + 0.4, w.z, 12);
    const chance = Math.max(0.05, Math.min(0.95, 0.25 + 0.65 * (1 - f.hp / f.max) + orbCatchBonus(ORB_ELEMENT[o.id] ?? null, f.element)));
    this.say('You throw an orb...');
    this.after(BEAT, () => {
      if (Math.random() < chance) {
        w.catchNow(g); g.orbCaught(w); w.health = Math.max(2, w.maxHealth * (f.hp / f.max));
        this.reward(xpWon(f.level)); this.end(`Caught! ${f.name} is yours, at level ${f.level}.`);
      } else { g.effect('smoke', w.x, w.y + 0.4, w.z, 6); this.say(`${f.name} breaks free!`); this.after(BEAT, () => this.reply()); }
    });
  }

  run(): void {
    if (this.over) { this.g.engine.closeOverlay(); return; }
    this.log.push('You call it a day.');
    this.g.engine.closeOverlay();
  }

  // ---- the other side
  private reply(): void {
    const f = this.foe.team[this.foe.at], m = this.mine.team[this.mine.at];
    this.blow(this.foe, this.mine, choose(f, m));
    this.after(BEAT, () => {
      if (m.hp > 0) { this.myTurn = true; this.show(); return; }
      this.say(`${m.name} is worn out.`);
      const next = this.mine.team.findIndex((q) => q.hp > 0);
      if (next < 0) { this.end(this.trainer ? `${this.trainer.name} wins this time. Well fought!` : `The wild ${f.name} wins this time.`); return; }
      this.after(BEAT, () => { this.send(next); this.myTurn = true; this.show(); });
    });
  }

  private send(i: number): void {
    this.mine.team[this.mine.at].braced = false;
    this.mine.at = i; this.fought.add(i);
    this.stand();
    const w = this.mine.mobs[i];
    this.g.effect('poof', w.x, w.y + 0.3, w.z, 6);
    this.say(`Go, ${this.mine.team[i].name}!`);
  }

  private foeDown(): void {
    const f = this.foe.team[this.foe.at], g = this.g;
    this.say(`${this.trainer ? `${this.trainer.name}'s` : 'The wild'} ${f.name} is worn out!`);
    this.reward(xpWon(f.level));
    if (this.foe.at + 1 < this.foe.team.length) {
      this.after(BEAT, () => {
        const w = this.foe.mobs[this.foe.at]; this.foe.at++;
        this.stand(); w.setPos(this.trainer!.x, this.trainer!.y, this.trainer!.z);
        const n = this.foe.team[this.foe.at];
        this.say(`${this.trainer!.name} sends out ${n.name}, level ${n.level}!`);
        this.myTurn = true; this.show();
      });
      return;
    }
    g.quests.battleWon();
    g.progress.grant('battle_win'); g.progress.add('battles_won');
    if (this.trainer) {
      const top = Math.max(...this.foe.team.map((q) => q.level)), n = 1 + this.foe.team.length + Math.floor(top / 2);
      g.progress.grant('battle_trainer');
      const s = makeStack('amber', n), left = g.giveItem(s);
      if (left) g.scatter(s, g.player.x, g.player.y + 0.5, g.player.z);
      this.end(`You win! ${this.trainer.name} gives you ${n} amber.`);
    } else { const w = this.foe.mobs[0]; w.daze = 300; w.health = Math.max(1, w.maxHealth * 0.15); this.end(`You win! The ${f.name} is too tired to run: a good time for a Capture Orb.`); }
  }

  /** Everyone who came out shares in the experience. */
  private reward(xp: number): void {
    for (const i of this.fought) {
      const f = this.mine.team[i], w = this.mine.mobs[i];
      if (f.hp <= 0) continue;
      const up = gain(w, xp);
      if (!up) { this.log.push(`${f.name} gains ${xp} experience.`); continue; }
      const old = f.max, n = fighter(f.kind, f.name, w.level);
      f.level = w.level; f.max = n.max; f.hp += n.max - old;
      this.log.push(`${f.name} grows to level ${w.level}!`);
      this.g.effect('heart', w.x, w.y + w.height + 0.3, w.z, 8);
      this.g.sound('levelup', w.x, w.y, w.z, 0.7, 1.2);
      if (w.level >= 5) this.g.progress.grant('wild_five');
    }
  }

  private end(text: string): void {
    this.over = text; this.myTurn = false;
    if (this.trainer) this.trainer.battledDay = this.g.dayNight.day;
    this.say(text);
  }

  /** Something in the world broke in (you were hurt, or had to leave). */
  interrupt(): void { if (this.active) { pushChat('The battle is broken off!'); this.g.engine.closeOverlay(); } }

  /** Puts everything back as it was. */
  finish(): void {
    if (!this.active) return;
    this.active = false; this.steps = [];
    this.mine.mobs.forEach((w, i) => { const f = this.mine.team[i]; w.battling = false; if (!this.fought.has(i)) return; w.health = Math.max(1, w.maxHealth * (f.hp / f.max)); if (f.hp <= 0) w.sitting = true; });
    for (const w of this.foe.mobs) { w.battling = false; if (w.trainer) { w.removed = true; this.g.effect('poof', w.x, w.y + 0.3, w.z, 5); } }
    if (this.over) pushChat(this.over);
    this.trainer = null;
    ui.set({ battle: null });
  }
}
