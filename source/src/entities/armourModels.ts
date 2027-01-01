import * as THREE from 'three';
import { BuiltModel, FacePainter, PartDef, buildModel, instantiate } from './BoxModel';
import type { Slot } from '../inventory/ItemStack';

/**
 * Worn armour (2.1): ORIGINAL box shells drawn around a humanoid's head, body,
 * arms and legs, for armour stands and the player picture in the inventory.
 * Each piece is built on the same pivots as the body part it covers, so it moves
 * with that part. Iron is painted grey metal; leather is painted near-white and
 * tinted by its colour (plain leather brown, or the dye it was crafted with).
 */

/** The colour plain (undyed) leather is tinted with. */
export const LEATHER_TINT = 0xa66a3e;

type Mat = 'leather' | 'iron' | 'wings' | 'moth' | 'party' | 'santa' | 'shell';
/** The colour a Party Hat is tinted with when it hasn't been dyed. */
export const PARTY_TINT = 0xa862e8;
/** One box of a piece: which humanoid part it sits on, its box, and how much bigger than the part it is drawn. */
interface Shell { on: string; def: PartDef; grow: number }

const IRON = { base: '#c3c3c9', light: '#e6e6ec', dark: '#8c8c93', deep: '#6c6c72' };
const HIDE = { base: '#ece6df', light: '#f8f4ef', dark: '#c2b8ad', deep: '#9e9286' };

const SIDES = ['front', 'back', 'left', 'right'] as const;

/** 2.2: Starwings - two violet, star-speckled wings on the back, edged with pale bone. */
function wingShells(moth = false): Shell[] {
  const wing = (name: string, x0: number): Shell => ({ on: 'body', grow: 1, def: { name, size: [10, 14, 1], pivot: [0, 11, -2.6], from: [x0, -13, -0.5], base: moth ? '#b4a8d6' : '#5b3f92', noise: 0.08,
    paint: (p) => {
      for (const f of ['front', 'back'] as const) {
        for (let i = 0; i < 9; i++) p.px(f, (i * 7 + 3) % 10, (i * 5 + 2) % 14, moth ? '#f6f2ff' : '#ece6ff');
        p.px(f, x0 < 0 ? 0 : 9, 0, '#ddd6c6', 1, 14); p.px(f, 0, 0, '#ddd6c6', 10, 1);
      }
    } } });
  return [wing('a_wingL', 0.5), wing('a_wingR', -10.5)];
}

/** 2.4: a Party Hat - a stepped cone of three bands on the head, with a golden pompom. */
function partyShells(): Shell[] {
  const tier = (name: string, size: [number, number, number], from: [number, number, number], stripe: boolean): Shell => ({
    on: 'head', grow: 1,
    def: { name, size, pivot: [0, 0, 0], from, base: HIDE.base, noise: 0.04,
      paint: (p) => {
        p.clear('bottom');
        if (stripe) for (const f of SIDES) p.px(f, 0, 1, HIDE.deep, f === 'front' || f === 'back' ? size[0] : size[2], 1);
      } },
  });
  return [
    tier('a_hat1', [6, 3, 6], [-3, 8, -3], true),
    tier('a_hat2', [4, 3, 4], [-2, 11, -2], false),
    tier('a_hat3', [2, 3, 2], [-1, 14, -1], false),
    { on: 'head', grow: 1, def: { name: 'a_pom', size: [2, 2, 2], pivot: [0, 0, 0], from: [-1, 17, -1], base: '#ffffff', noise: 0.03, paint: () => { /* plain */ } } },
  ];
}

/** 2.27: the Santa Hat - a red cone of three bands with a white brim and a white pompom. */
function santaShells(): Shell[] {
  const band = (name: string, size: [number, number, number], from: [number, number, number], trim: boolean): Shell => ({
    on: 'head', grow: 1,
    def: { name, size, pivot: [0, 0, 0], from, base: '#c8242c', noise: 0.04,
      paint: (p) => {
        p.clear('bottom');
        if (trim) for (const f of SIDES) p.px(f, 0, 1, '#f2f2ee', f === 'front' || f === 'back' ? size[0] : size[2], 1);
      } },
  });
  return [
    band('a_santa1', [8, 3, 8], [-4, 8, -4], true),
    band('a_santa2', [6, 3, 6], [-3, 11, -3], false),
    band('a_santa3', [3, 3, 3], [-1.5, 14, -1.5], false),
    { on: 'head', grow: 1, def: { name: 'a_santa_pom', size: [2, 2, 2], pivot: [0, 0, 0], from: [-1, 17, -1], base: '#ffffff', noise: 0.03, paint: () => { /* white */ } } },
  ];
}

/** 2.43: the Shell Cap - a low teal dome with a pale rim. */
function shellCap(): Shell[] {
  const part = (name: string, size: [number, number, number], from: [number, number, number], base: string): Shell => ({ on: 'head', grow: 1, def: { name, size, pivot: [0, 0, 0], from, base, noise: 0.07, paint: (p) => { p.px('top', 1, 1, '#5cc0a0', 2, 2); p.px('top', size[0] - 3, 1, '#5cc0a0', 2, 2); p.px('top', 3, size[2] - 4, '#5cc0a0', 2, 2); } } });
  return [part('a_shell_rim', [10, 1, 10], [-5, 6, -5], '#d8c48a'), part('a_shell1', [9, 2, 9], [-4.5, 7, -4.5], '#2f8a78'), part('a_shell2', [6, 1, 6], [-3, 9, -3], '#2f8a78')];
}

function shells(mat: Mat, slot: number): Shell[] {
  if (mat === 'shell') return shellCap();
  if (mat === 'santa') return santaShells();
  if (mat === 'wings') return wingShells();
  if (mat === 'moth') return wingShells(true);
  if (mat === 'party') return partyShells();
  const c = mat === 'iron' ? IRON : HIDE;
  const iron = mat === 'iron';
  const box = (name: string, on: string, size: [number, number, number], from: [number, number, number], grow: number, paint: (p: FacePainter) => void): Shell =>
    ({ on, grow, def: { name, size, pivot: [0, 0, 0], from, base: c.base, noise: iron ? 0.05 : 0.07, paint } });
  switch (slot) {
    case 0: // helmet / cap
      return [box('a_helmet', 'head', [8, 8, 8], [-4, 0, -4], 1.15, (p) => {
        p.clear('bottom');
        if (iron) {
          p.fill('top', c.base, 0.05, 41);
          p.px('top', 3, 0, c.light, 2, 8);                                   // a ridge front to back
          for (const f of SIDES) { p.px(f, 0, 7, c.dark, 8, 1); p.px(f, 0, 2, c.dark, 8, 1); }
          p.clear('front', 1, 3, 6, 5);                                       // the face shows through
          p.px('front', 3, 3, c.dark, 2, 3);                                  // nose guard
          p.px('left', 1, 4, c.deep); p.px('left', 6, 4, c.deep); p.px('right', 1, 4, c.deep); p.px('right', 6, 4, c.deep); // rivets
        } else {
          for (const f of SIDES) p.px(f, 0, 2, c.dark, 8, 1);                // brim stitching
          p.px('top', 1, 3, c.dark, 6, 1); p.px('top', 3, 1, c.dark, 1, 6);  // seams on the crown
          p.clear('front', 0, 3, 8, 5);
          p.clear('left', 0, 5, 8, 3); p.clear('right', 0, 5, 8, 3);
          p.px('back', 0, 7, c.deep, 8, 1);
        }
      })];
    case 1: { // chestplate / tunic, with shoulder pieces
      const sleeve = (name: string, on: string) => box(name, on, [4, 6, 4], [-2, -4, -2], 1.2, (p) => {
        p.clear('bottom');
        for (const f of SIDES) p.px(f, 0, 5, iron ? c.deep : c.dark, 4, 1);
        if (iron) { p.px('top', 0, 0, c.light, 4, 1); p.px('front', 1, 1, c.deep); p.px('back', 2, 1, c.deep); }
      });
      return [
        box('a_chest', 'body', [8, 12, 4], [-4, 0, -2], 1.12, (p) => {
          p.clear('bottom');
          p.clear('top', 3, 1, 2, 2);                                         // neck hole
          if (iron) {
            p.px('front', 3, 1, c.light, 2, 9);                               // breastplate ridge
            p.px('front', 0, 0, c.dark, 8, 1); p.px('front', 1, 10, c.dark, 6, 1);
            p.px('front', 1, 2, c.deep); p.px('front', 6, 2, c.deep); p.px('front', 1, 8, c.deep); p.px('front', 6, 8, c.deep);
            p.px('back', 0, 0, c.dark, 8, 1); p.px('back', 3, 2, c.dark, 2, 8);
          } else {
            p.px('front', 2, 0, c.dark, 4, 2);                                // collar
            for (let y = 2; y < 9; y += 2) { p.px('front', 3, y, c.deep); p.px('front', 4, y + 1, c.deep); } // lacing
            p.px('front', 0, 10, c.dark, 8, 1); p.px('back', 0, 10, c.dark, 8, 1);
            p.px('left', 0, 10, c.dark, 4, 1); p.px('right', 0, 10, c.dark, 4, 1);
          }
        }),
        sleeve('a_sleeveL', 'armL'), sleeve('a_sleeveR', 'armR'),
      ];
    }
    case 2: { // leggings / pants: a belt and the upper legs
      const leg = (name: string, on: string) => box(name, on, [4, 9, 4], [-2, -9, -2], 1.12, (p) => {
        p.clear('top'); p.clear('bottom');
        for (const f of SIDES) p.px(f, 0, 8, c.dark, 4, 1);
        if (iron) { p.px('front', 1, 3, c.light, 2, 2); p.px('front', 1, 4, c.deep, 2, 1); }   // knee plate
        else p.px('left', 1, 0, c.deep, 1, 8);                                                     // side seam
      });
      return [
        box('a_belt', 'body', [8, 3, 4], [-4, 0, -2], 1.1, (p) => {
          p.clear('top'); p.clear('bottom');
          for (const f of SIDES) p.px(f, 0, 0, iron ? c.deep : c.dark, f === 'front' || f === 'back' ? 8 : 4, 1);
          p.px('front', 3, 1, iron ? c.light : c.deep, 2, 1);                                      // buckle
        }),
        leg('a_legL', 'legL'), leg('a_legR', 'legR'),
      ];
    }
    default: { // boots
      const boot = (name: string, on: string) => box(name, on, [4, 4, 4], [-2, -12, -2], 1.16, (p) => {
        p.clear('top');
        p.fill('bottom', iron ? c.deep : c.dark, 0.05, 5);
        for (const f of SIDES) p.px(f, 0, 3, iron ? c.deep : c.dark, 4, 1);                      // sole
        p.px('front', 0, 0, iron ? c.light : c.dark, 4, 1);                                        // cuff
        if (iron) p.px('front', 1, 1, c.dark, 2, 2);
      });
      return [boot('a_bootL', 'legL'), boot('a_bootR', 'legR')];
    }
  }
}

const cache = new Map<string, { model: BuiltModel; on: Map<string, string> }>();

function pieceModel(mat: Mat, slot: number): { model: BuiltModel; on: Map<string, string> } {
  const key = `${mat}:${slot}`;
  let m = cache.get(key);
  if (m) return m;
  const list = shells(mat, slot);
  const model = buildModel(list.map((s) => s.def), 64, 32, 300 + slot * 7 + (mat === 'iron' ? 1 : 0));
  const on = new Map<string, string>();
  for (const s of list) {
    on.set(s.def.name, s.on);
    // drawn a little bigger than the body part, around its own centre
    const pivot = model.parts.get(s.def.name)!;
    pivot.children[0].scale.setScalar(s.grow);
    // the wings spread a little outwards and back
    if (s.def.name === 'a_wingL') { pivot.rotation.z = 0.32; pivot.rotation.y = -0.25; }
    if (s.def.name === 'a_wingR') { pivot.rotation.z = -0.32; pivot.rotation.y = 0.25; }
  }
  m = { model, on };
  cache.set(key, m);
  return m;
}

/** Which armour material an item is made of (null: not armour this can show). */
function materialOf(id: string): Mat | null {
  if (id === 'star_wings') return 'wings';
  if (id === 'moth_wings') return 'moth';
  if (id === 'party_hat') return 'party';
  if (id === 'santa_hat') return 'santa';
  if (id === 'shell_cap') return 'shell';
  if (id.startsWith('leather_')) return 'leather';
  if (id.startsWith('iron_')) return 'iron';
  return null;
}

interface Worn { key: string; objs: THREE.Object3D[]; material: THREE.MeshLambertMaterial; tint: THREE.Color }

/** Dresses a humanoid model (its head/body/arm/leg pivots) in up to four armour pieces. */
export class ArmourDresser {
  private worn: (Worn | null)[] = [null, null, null, null];
  private level = 1;

  constructor(private parts: Map<string, THREE.Object3D>) {}

  /** Shows the armour in `slots` (head, chest, legs, feet); cheap when nothing changed. */
  set(slots: Slot[]): void {
    for (let i = 0; i < 4; i++) {
      const s = slots[i] ?? null;
      const mat = s ? materialOf(s.id) : null;
      const key = s && mat ? `${s.id}#${s.color ?? ''}` : '';
      if ((this.worn[i]?.key ?? '') === key) continue;
      this.take(i);
      if (!s || !mat) continue;
      const { model, on } = pieceModel(mat, i);
      const inst = instantiate(model);
      const objs: THREE.Object3D[] = [];
      for (const pivot of [...inst.root.children]) {
        const target = this.parts.get(on.get(pivot.name) ?? '');
        if (!target) continue;
        target.add(pivot);
        objs.push(pivot);
      }
      const tint = new THREE.Color(mat === 'leather' ? (s.color ?? LEATHER_TINT) : mat === 'party' ? (s.color ?? PARTY_TINT) : 0xffffff);
      this.worn[i] = { key, objs, material: inst.material, tint };
    }
    this.light(this.level);
  }

  /** World brightness 0..1, applied with each piece's colour. */
  light(b: number): void {
    this.level = b;
    for (const w of this.worn) if (w) w.material.color.copy(w.tint).multiplyScalar(b);
  }

  /** Is anything shown in this slot? */
  wearing(i: number): boolean {
    return !!this.worn[i];
  }

  private take(i: number): void {
    const w = this.worn[i];
    if (!w) return;
    for (const o of w.objs) o.removeFromParent();
    w.material.dispose();
    this.worn[i] = null;
  }

  dispose(): void {
    for (let i = 0; i < 4; i++) this.take(i);
  }
}
