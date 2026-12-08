/**
 * The rules of a sale: customers and what they want, stall upgrades, and how a full shelf is scored.
 * Score = (sum of prices) × multiplier. Neighbours that share a kind add +1 multiplier per pair; a complete set
 * doubles the sale; the customer's wish and the stall's upgrades change prices and multipliers.
 */
import { ITEMS, KIND_NAMES, SETS, type Kind, type SetId } from './items';

export interface CustomerDef {
  id: string;
  name: string;
  /** What they want, in a few words for the player. */
  wish: string;
  /** From which day they may turn up (the first day only brings plain shoppers). */
  fromDay: number;
  price?: (itemId: string, price: number) => number;
  mult?: (shelf: (string | null)[]) => number;
}

const has = (id: string, kind: Kind) => ITEMS[id].kinds.includes(kind);

export const CUSTOMERS: CustomerDef[] = [
  { id: 'browser', name: 'Browser', wish: 'Just looking.', fromDay: 1 },
  { id: 'collector', name: 'Collector', wish: 'Old things sell for double.', fromDay: 2, price: (id, p) => (has(id, 'old') ? p * 2 : p) },
  { id: 'kid', name: 'Kid with pocket money', wish: '+1 multiplier for every toy.', fromDay: 2, mult: (s) => s.filter((id) => id && has(id, 'toy')).length },
  { id: 'magpie', name: 'Magpie', wish: 'Shiny things +3 each.', fromDay: 2, price: (id, p) => (has(id, 'shiny') ? p + 3 : p) },
  { id: 'tinkerer', name: 'Tinkerer', wish: 'Broken things sell at triple.', fromDay: 3, price: (id, p) => (has(id, 'broken') ? p * 3 : p) },
  { id: 'tidyAunt', name: 'Tidy aunt', wish: '+3 multiplier if nothing is broken.', fromDay: 3, mult: (s) => (s.some((id) => id && has(id, 'broken')) ? 0 : 3) },
  { id: 'bookworm', name: 'Bookworm', wish: 'Books sell for double.', fromDay: 3, price: (id, p) => (has(id, 'book') ? p * 2 : p) },
  { id: 'dj', name: 'DJ', wish: '+2 multiplier for every music item.', fromDay: 4, mult: (s) => 2 * s.filter((id) => id && has(id, 'music')).length },
  { id: 'minimalist', name: 'Minimalist', wish: '+4 multiplier, but buys at most 4 things.', fromDay: 4, mult: () => 4 },
];

export const CUSTOMER_BY_ID: Record<string, CustomerDef> = Object.fromEntries(CUSTOMERS.map((c) => [c.id, c]));

export interface UpgradeDef {
  id: string;
  name: string;
  text: string;
  cost: number;
  price?: (itemId: string, price: number) => number;
  mult?: (shelf: (string | null)[]) => number;
  /** Changes to the stall itself (shelf rows, crate size, rummages, customers). */
  stall?: Partial<StallSize>;
  /** Each matching pair of neighbours counts this many times more. */
  pairBonus?: number;
}

export interface StallSize {
  rows: number;
  cols: number;
  crate: number;
  rummages: number;
  customers: number;
}

export const BASE_STALL: StallSize = { rows: 2, cols: 4, crate: 7, rummages: 2, customers: 3 };

export const UPGRADES: UpgradeDef[] = [
  { id: 'fairyLights', name: 'Fairy lights', text: 'Shiny things +2 each.', cost: 5, price: (id, p) => (has(id, 'shiny') ? p + 2 : p) },
  { id: 'priceTags', name: 'Hand-written price tags', text: 'Every item +1.', cost: 6, price: (_id, p) => p + 1 },
  { id: 'thirdRow', name: 'A third shelf', text: 'One more row on the shelf.', cost: 8, stall: { rows: 3 } },
  { id: 'biggerCrate', name: 'Bigger crate', text: 'Two more items in your crate.', cost: 5, stall: { crate: 2 } },
  { id: 'secondHand', name: 'Second-hand bell', text: 'One more customer each day.', cost: 7, stall: { customers: 1 } },
  { id: 'rummageBox', name: 'Rummage box', text: 'One more rummage each day.', cost: 3, stall: { rummages: 1 } },
  { id: 'glue', name: 'Pot of glue', text: 'Broken things +3 each.', cost: 4, price: (id, p) => (has(id, 'broken') ? p + 3 : p) },
  { id: 'chalkboard', name: 'Chalkboard sign', text: 'Matching neighbours count double.', cost: 8, pairBonus: 1 },
  { id: 'horseshoe', name: 'Lucky horseshoe', text: '+2 multiplier on every sale.', cost: 6, mult: () => 2 },
  { id: 'tablecloth', name: 'Lace tablecloth', text: '+1 multiplier for every old thing.', cost: 7, mult: (s) => s.filter((id) => id && has(id, 'old')).length },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** The stall's size with its upgrades. */
export function stallSize(upgrades: string[]): StallSize {
  const s = { ...BASE_STALL };
  for (const id of upgrades) {
    const st = UPGRADE_BY_ID[id]?.stall;
    if (!st) continue;
    for (const k of Object.keys(st) as (keyof StallSize)[]) s[k] += st[k] ?? 0;
  }
  return s;
}

export interface SaleLine {
  text: string;
  /** What it added: '+3' coins of price, '+1' multiplier, '×2' multiplier. */
  effect: string;
}

export interface SaleResult {
  total: number;
  prices: number;
  mult: number;
  lines: SaleLine[];
  /** Neighbour pairs that matched (shelf indexes). */
  pairs: [number, number][];
  sets: SetId[];
}

/** Shared kinds of two items. */
function shared(a: string, b: string): Kind[] {
  return ITEMS[a].kinds.filter((k) => ITEMS[b].kinds.includes(k));
}

/**
 * Scores a shelf (row by row, `cols` wide; null = empty spot) for a customer, with the stall's upgrades.
 */
export function scoreShelf(shelf: (string | null)[], cols: number, customerId: string, upgrades: string[]): SaleResult {
  const customer = CUSTOMER_BY_ID[customerId];
  const ups = upgrades.map((id) => UPGRADE_BY_ID[id]).filter(Boolean);
  const lines: SaleLine[] = [];

  // Prices: the item's own, then the customer's wish, then upgrades.
  let prices = 0;
  for (const id of shelf) {
    if (!id) continue;
    let p = ITEMS[id].price;
    if (customer?.price) p = customer.price(id, p);
    for (const u of ups) if (u.price) p = u.price(id, p);
    prices += p;
  }
  lines.push({ text: 'Prices', effect: `${prices}` });

  // Neighbours: right and below.
  let mult = 1;
  const pairs: [number, number][] = [];
  const pairWorth = 1 + ups.reduce((n, u) => n + (u.pairBonus ?? 0), 0);
  for (let i = 0; i < shelf.length; i++) {
    const a = shelf[i];
    if (!a) continue;
    const right = (i + 1) % cols !== 0 ? i + 1 : -1;
    for (const j of [right, i + cols]) {
      const b = j >= 0 ? shelf[j] : null;
      if (!b) continue;
      const kinds = shared(a, b);
      if (kinds.length) pairs.push([i, j]);
    }
  }
  if (pairs.length) {
    mult += pairs.length * pairWorth;
    lines.push({ text: `${pairs.length} matching neighbour${pairs.length === 1 ? '' : 's'}`, effect: `+${pairs.length * pairWorth}` });
  }

  if (customer?.mult) {
    const m = customer.mult(shelf);
    if (m) {
      mult += m;
      lines.push({ text: customer.name, effect: `+${m}` });
    }
  }
  for (const u of ups) {
    if (!u.mult) continue;
    const m = u.mult(shelf);
    if (m) {
      mult += m;
      lines.push({ text: u.name, effect: `+${m}` });
    }
  }

  // Sets: every complete set on the shelf doubles the sale.
  const on = new Set(shelf.filter((x): x is string => !!x));
  const sets = (Object.keys(SETS) as SetId[]).filter((s) => SETS[s].items.every((id) => on.has(id)));
  for (const s of sets) {
    mult *= 2;
    lines.push({ text: SETS[s].name, effect: '×2' });
  }

  return { total: prices * mult, prices, mult, lines, pairs, sets };
}

/** A short explanation of why two neighbours match ("Kitchen"). */
export function matchName(a: string, b: string): string {
  return shared(a, b).map((k) => KIND_NAMES[k]).join(', ');
}
