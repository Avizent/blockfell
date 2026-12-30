import { WanderingTrader, TRADER_STAY } from './WanderingTrader';
import type { EntityHost } from './Entity';
import { dragonTrades } from './Trades';
import { mulberry32 } from '../core/rng';

/** A keeper's stock is renewed this often (one day). */
const RESTOCK = 24000;

/**
 * DRAGON TRADER (2.36)
 * --------------------
 * A weathered trader in a horned hood of dragon scales. As a VISITOR he turns up in
 * any land for a while, like the Wandering Trader, with two eggs for sale. As a KEEPER he lives at a Dragon
 * Roost: he stays by the nest, always has three eggs, and has new stock every day. ORIGINAL design.
 */
export class DragonTrader extends WanderingTrader {
  /** Where he keeps a Roost (null: only visiting). */
  post: { x: number; y: number; z: number } | null = null;
  private restockIn = RESTOCK;

  constructor(host?: EntityHost) {
    super(host, 'dragontrader');
    this.setVariant('dragon');
    this.trades = dragonTrades(mulberry32(this.seed), 2);
  }

  /** Makes him the keeper of the Roost whose nest is here. */
  keep(x: number, y: number, z: number): void {
    this.post = { x, y, z };
    this.trades = dragonTrades(mulberry32(this.seed), 3);
  }

  get name(): string { return 'Dragon Trader'; }
  get fullName(): string { return 'the Dragon Trader'; }
  get title(): string { return this.post ? 'keeper of the Roost' : super.title; }
  get label(): string { return 'Dragon Trader'; }
  protected get departLine(): string { return 'The Dragon Trader whistles, and is gone.'; }

  tick(host: EntityHost): void {
    const h = this.post;
    if (h) {
      this.stay = TRADER_STAY;
      if (!this.tradingWith && --this.restockIn <= 0) {
        this.restockIn = RESTOCK;
        this.seed = (this.seed * 31 + 17) | 0;
        this.trades = dragonTrades(mulberry32(this.seed), 3);
      }
      // he never strays off the terrace
      if (this.alive && (Math.hypot(this.x - h.x - 0.5, this.z - h.z - 2.5) > 5.5 || Math.abs(this.y - h.y) > 3)) {
        this.setPos(h.x + 0.5, h.y, h.z + 3.5);
        this.vx = this.vy = this.vz = 0;
      }
    }
    super.tick(host);
  }

  serialize(): Record<string, unknown> | null {
    const s = super.serialize();
    return s ? { ...s, v: { ...(s.v as Record<string, unknown>), post: this.post, restock: this.restockIn } } : null;
  }

  restore(v: Record<string, unknown>): void {
    super.restore(v);
    const h = v.post as { x?: unknown; y?: unknown; z?: unknown } | null | undefined;
    if (h && [h.x, h.y, h.z].every((n) => typeof n === 'number')) this.post = h as { x: number; y: number; z: number };
    if (typeof v.restock === 'number') this.restockIn = v.restock;
  }
}
