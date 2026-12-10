import * as THREE from 'three';
import type { World } from '../world/World';
import { UNLOADED } from '../world/World';
import * as B from '../world/BlockRegistry';

/** 2.27: how far from the camera a Christmas Tree's ornaments are drawn. */
const RANGE = 56;
const SLOTS = 28;
/** Ornament colours by item id suffix (ornament_<colour>). */
const COLOURS: Record<string, number> = {
  red: 0xd02a2a, green: 0x2f9a3a, blue: 0x2f5fd0, yellow: 0xe8c02a, white: 0xf2f2ee, purple: 0x8a3ac8,
};

/**
 * The 28 ornament positions on a Christmas Tree, in 1/16 block units from its corner.
 * Four tiers of the model (see BlockRegistry CHRISTMAS_TREE): 12 on the bottom tier, 8 on the second,
 * 5 on the third and 3 on the top. Each sits just outside the foliage.
 */
export const ORNAMENT_SLOTS: [number, number, number][] = (() => {
  const rings: [number, number, number][] = [[12, 6.5, 2.5], [8, 5.5, 7.5], [5, 4.5, 12], [3, 2.5, 15.5]];
  const out: [number, number, number][] = [];
  for (const [n, r, y] of rings) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + y * 0.37;
      out.push([8 + Math.cos(a) * r, y, 8 + Math.sin(a) * r]);
    }
  }
  return out;
})();

interface TreeView {
  obj: THREE.Group;
  meshes: THREE.Mesh[];
  mats: Map<string, THREE.MeshBasicMaterial>;
}

/**
 * Draws the ornaments hanging on each Christmas Tree near the camera: a small ball at each filled slot.
 * Like the sign renderer, the tree's ornaments live in its block entity; this only mirrors them,
 * and rescans on a timer (and when refreshed).
 */
export class TreeOrnaments {
  readonly group = new THREE.Group();
  private views = new Map<string, TreeView>();
  private readonly geo = new THREE.SphereGeometry(0.05, 6, 4);
  private frame = 0;
  private dirty = true;

  constructor() { this.group.name = 'tree-ornaments'; }

  get count(): number { return this.views.size; }

  refresh(): void { this.dirty = true; }

  update(world: World, cam: THREE.Vector3, light: (x: number, y: number, z: number) => number): void {
    if (!this.dirty && ++this.frame % 20 !== 0) return;
    this.dirty = false;
    const seen = new Set<string>();
    for (const [k, be] of world.blockEntities) {
      if (be.type !== 'tree') continue;
      const [x, y, z] = k.split(',').map(Number);
      if (Math.abs(x + 0.5 - cam.x) > RANGE || Math.abs(z + 0.5 - cam.z) > RANGE || Math.abs(y - cam.y) > RANGE) continue;
      if (world.getBlock(x, y, z) === UNLOADED || world.getBlock(x, y, z) !== B.CHRISTMAS_TREE) continue;
      seen.add(k);
      let v = this.views.get(k);
      if (!v) v = this.create(x, y, z);
      const l = light(x + 0.5, y + 0.5, z + 0.5);
      for (let i = 0; i < SLOTS; i++) {
        const s = be.items[i];
        const mesh = v.meshes[i];
        const c = s && s.id.startsWith('ornament_') ? s.id.slice('ornament_'.length) : null;
        if (!c || !(c in COLOURS)) { mesh.visible = false; continue; }
        mesh.visible = true;
        let mat = v.mats.get(c);
        if (!mat) { mat = new THREE.MeshBasicMaterial({ color: COLOURS[c] }); v.mats.set(c, mat); }
        mesh.material = mat;
        mat.color.set(COLOURS[c]).multiplyScalar(l);
      }
    }
    for (const k of [...this.views.keys()]) if (!seen.has(k)) this.remove(k);
  }

  private create(x: number, y: number, z: number): TreeView {
    const obj = new THREE.Group();
    obj.position.set(x, y, z);
    const meshes: THREE.Mesh[] = [];
    for (const [ox, oy, oz] of ORNAMENT_SLOTS) {
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      m.position.set(ox / 16, oy / 16, oz / 16);
      m.visible = false;
      obj.add(m);
      meshes.push(m);
    }
    this.group.add(obj);
    const v: TreeView = { obj, meshes, mats: new Map() };
    this.views.set(`${x},${y},${z}`, v);
    return v;
  }

  private remove(k: string): void {
    const v = this.views.get(k);
    if (!v) return;
    v.obj.removeFromParent();
    for (const m of v.meshes) m.material instanceof THREE.Material && m.material.dispose();
    for (const mat of v.mats.values()) mat.dispose();
    this.views.delete(k);
  }

  dispose(): void {
    for (const k of [...this.views.keys()]) this.remove(k);
    this.group.removeFromParent();
    this.geo.dispose();
  }
}
