import { WanderingTrader } from './WanderingTrader';
import type { EntityHost } from './Entity';
import { clausTrades } from './Trades';

/** How long Claus stays: 10 minutes (20 ticks a second). */
export const CLAUS_STAY = 12000;
/** Ticks between his visits: 30 minutes. */
export const CLAUS_EVERY = 36000;

/**
 * CLAUS (2.28) - Father Christmas
 * -------------------------------
 * A Wandering Trader in a red coat and cap who visits the snowy lands now and then. He
 * stays about ten minutes and sells festive goods (candy canes, stockings, gift boxes,
 * snow globes and the Santa Hat) for Amber. He is a visitor like the trader: no bed,
 * no workstation, no village. ORIGINAL design.
 */
export class Claus extends WanderingTrader {
  constructor(host?: EntityHost) {
    super(host, 'claus');
    this.stay = CLAUS_STAY;
    this.setVariant('santa');
    this.trades = clausTrades();
  }

  get name(): string { return 'Claus'; }
  get fullName(): string { return 'Claus'; }
  get label(): string { return 'Father Christmas'; }
  protected get departLine(): string { return 'Claus heads back up the chimney of the snow.'; }
}
