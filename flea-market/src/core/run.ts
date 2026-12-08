/**
 * One run: twelve days at the market. Pure game state and actions, no DOM, so it can be tested and played by a bot.
 */
import { ITEMS, ITEM_LIST, STARTING_STOCK } from './items';
import { CUSTOMERS, CUSTOMER_BY_ID, UPGRADES, UPGRADE_BY_ID, scoreShelf, stallSize, type SaleResult } from './rules';

export const DAYS = 12;
/** Rent due at closing time, day 1 to 12. Tuned with the bot in run.test.ts. */
export const RENT = [30, 55, 90, 140, 210, 300, 420, 580, 780, 1050, 1400, 1850];
/** The Minimalist buys at most this many things. */
export const MINIMALIST_MAX = 4;

export interface Offer {
  kind: 'item' | 'upgrade';
  id: string;
  cost: number;
  sold?: boolean;
}

export interface RunState {
  seed: number;
  rng: number;
  day: number;
  phase: 'market' | 'morning' | 'over';
  /** Everything you own (item ids). The supplier restocks it every night. */
  stock: string[];
  /** Today's draw pile (shuffled stock minus what was drawn). */
  pile: string[];
  crate: string[];
  shelf: (string | null)[];
  /** Today's customers, in order; `served` of them have bought. */
  customers: string[];
  served: number;
  takings: number;
  rummagesLeft: number;
  coins: number;
  upgrades: string[];
  offers: Offer[];
  /** The best sale this run (for the score at the end). */
  bestSale: number;
  /** All takings this run. */
  totalTakings: number;
  won: boolean;
}

/** Small seeded random numbers (mulberry32), so a run can be replayed and tested. */
function next(state: { rng: number }): number {
  let t = (state.rng += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function shuffle<T>(state: { rng: number }, list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newRun(seed: number): RunState {
  const state: RunState = {
    seed,
    rng: seed,
    day: 1,
    phase: 'market',
    stock: [...STARTING_STOCK],
    pile: [],
    crate: [],
    shelf: [],
    customers: [],
    served: 0,
    takings: 0,
    rummagesLeft: 0,
    coins: 0,
    upgrades: [],
    offers: [],
    bestSale: 0,
    totalTakings: 0,
    won: false,
  };
  startDay(state);
  return state;
}

export function rentToday(state: RunState): number {
  return RENT[Math.min(state.day, DAYS) - 1];
}

/** Opens the stall: shuffle the stock, fill the crate, line up today's customers. */
export function startDay(state: RunState): void {
  const size = stallSize(state.upgrades);
  state.phase = 'market';
  state.pile = shuffle(state, state.stock);
  state.crate = [];
  state.shelf = Array(size.rows * size.cols).fill(null);
  state.takings = 0;
  state.served = 0;
  state.rummagesLeft = size.rummages;
  // The first day only plain shoppers; later days anyone who has started coming to the market.
  const pool = CUSTOMERS.filter((c) => c.fromDay <= state.day && (state.day === 1 || c.id !== 'browser'));
  state.customers = Array.from({ length: size.customers }, () => pool[Math.floor(next(state) * pool.length)].id);
  refill(state);
}

function refill(state: RunState): void {
  const size = stallSize(state.upgrades);
  const onShelf = state.shelf.filter(Boolean).length;
  while (state.crate.length + onShelf < size.crate && state.pile.length) state.crate.push(state.pile.pop()!);
}

/** Moves crate item `crateIndex` to shelf spot `spot` (swapping with whatever stood there). */
export function place(state: RunState, crateIndex: number, spot: number): boolean {
  if (state.phase !== 'market' || crateIndex < 0 || crateIndex >= state.crate.length || spot < 0 || spot >= state.shelf.length) return false;
  const id = state.crate[crateIndex];
  const there = state.shelf[spot];
  state.shelf[spot] = id;
  if (there) state.crate[crateIndex] = there;
  else state.crate.splice(crateIndex, 1);
  return true;
}

/** Takes the item on shelf spot `spot` back into the crate. */
export function unplace(state: RunState, spot: number): boolean {
  const id = state.shelf[spot];
  if (state.phase !== 'market' || !id) return false;
  state.shelf[spot] = null;
  state.crate.push(id);
  return true;
}

/** Moves an item from one shelf spot to another (swapping). */
export function move(state: RunState, from: number, to: number): boolean {
  if (state.phase !== 'market' || !state.shelf[from] || to < 0 || to >= state.shelf.length) return false;
  [state.shelf[from], state.shelf[to]] = [state.shelf[to], state.shelf[from]];
  return true;
}

/** Puts the chosen crate items back and draws as many new ones. */
export function rummage(state: RunState, crateIndexes: number[]): boolean {
  const picked = [...new Set(crateIndexes)].filter((i) => i >= 0 && i < state.crate.length).sort((a, b) => b - a);
  if (state.phase !== 'market' || !picked.length || state.rummagesLeft <= 0) return false;
  for (const i of picked) state.crate.splice(i, 1);
  state.rummagesLeft -= 1;
  refill(state);
  return true;
}

export function currentCustomer(state: RunState): string {
  return state.customers[state.served] ?? 'browser';
}

/** What the shelf would sell for to the current customer (for the preview while arranging). */
export function preview(state: RunState): SaleResult {
  return scoreShelf(state.shelf, stallSize(state.upgrades).cols, currentCustomer(state), state.upgrades);
}

/** Why the bell cannot be rung now, or null. */
export function sellProblem(state: RunState): string | null {
  if (state.phase !== 'market') return 'The market is closed.';
  const n = state.shelf.filter(Boolean).length;
  if (!n) return 'Put something on the shelf first.';
  if (currentCustomer(state) === 'minimalist' && n > MINIMALIST_MAX) return `The Minimalist buys at most ${MINIMALIST_MAX} things.`;
  return null;
}

/** The customer buys the whole shelf. Returns the sale, or null when it cannot happen. */
export function sell(state: RunState): SaleResult | null {
  if (sellProblem(state)) return null;
  const sale = preview(state);
  state.takings += sale.total;
  state.totalTakings += sale.total;
  state.bestSale = Math.max(state.bestSale, sale.total);
  state.shelf = state.shelf.map(() => null);
  state.served += 1;
  if (state.served >= state.customers.length) closeDay(state);
  else refill(state);
  return sale;
}

/** Wage for the day: a base, a bonus for beating the rent well, and one for every rummage left. */
export function wage(state: RunState): number {
  const rent = rentToday(state);
  return 4 + (state.takings >= rent * 2 ? 2 : 0) + state.rummagesLeft;
}

function closeDay(state: RunState): void {
  if (state.takings < rentToday(state)) {
    state.phase = 'over';
    return;
  }
  state.coins += wage(state);
  if (state.day >= DAYS) {
    state.phase = 'over';
    state.won = true;
    return;
  }
  state.phase = 'morning';
  state.offers = rollOffers(state);
}

const RARITY_WEIGHT = { common: 3, uncommon: 2, rare: 1 } as const;

/** The morning market: four items and two upgrades you don't have yet. */
export function rollOffers(state: RunState): Offer[] {
  const items: Offer[] = [];
  const bag = ITEM_LIST.flatMap((d) => Array(RARITY_WEIGHT[d.rarity]).fill(d.id) as string[]);
  while (items.length < 4) {
    const id = bag[Math.floor(next(state) * bag.length)];
    if (items.some((o) => o.id === id)) continue;
    items.push({ kind: 'item', id, cost: Math.max(1, Math.ceil(ITEMS[id].price / 1.5)) });
  }
  const free = UPGRADES.filter((u) => !state.upgrades.includes(u.id));
  const ups = shuffle(state, free).slice(0, 2).map((u): Offer => ({ kind: 'upgrade', id: u.id, cost: u.cost }));
  return [...items, ...ups];
}

/** Buys morning offer `index`. */
export function buy(state: RunState, index: number): boolean {
  const offer = state.offers[index];
  if (state.phase !== 'morning' || !offer || offer.sold || state.coins < offer.cost) return false;
  state.coins -= offer.cost;
  offer.sold = true;
  if (offer.kind === 'item') state.stock.push(offer.id);
  else state.upgrades.push(offer.id);
  return true;
}

/** Sells one thing from your stock back to the dealer (1 coin), to thin it out. Not below 8 things. */
export function sellOff(state: RunState, stockIndex: number): boolean {
  if (state.phase !== 'morning' || stockIndex < 0 || stockIndex >= state.stock.length || state.stock.length <= 8) return false;
  state.stock.splice(stockIndex, 1);
  state.coins += 1;
  return true;
}

/** On to the next day at the market. */
export function nextDay(state: RunState): boolean {
  if (state.phase !== 'morning') return false;
  state.day += 1;
  startDay(state);
  return true;
}

export { CUSTOMER_BY_ID, UPGRADE_BY_ID };
