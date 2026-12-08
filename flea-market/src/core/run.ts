/**
 * One run: twelve days at the market. Pure game state and actions, no DOM, so it can be tested and played by a bot.
 */
import { ITEMS, ITEM_LIST, STARTING_STOCK } from './items';
import {
  CUSTOMERS,
  CUSTOMER_BY_ID,
  EDITIONS,
  FINDS,
  FIND_BY_ID,
  FIND_COST,
  MAX_FINDS,
  NOTES,
  NOTE_BY_ID,
  SPECIALS,
  SPECIAL_BY_ID,
  SPECIAL_DAYS,
  dealChance,
  scoreShelf,
  stallSize,
  type Edition,
  type Item,
  type SaleResult,
  type Shelf,
} from './rules';

export const DAYS = 12;
/** After day 12 the run may go on without end; the rent grows by this much each day. */
export const ENDLESS_GROWTH = 1.45;

/** The stalls a run can start with: their own stock and a find to begin with. More are unlocked by playing. */
export interface StallDef {
  id: string;
  name: string;
  text: string;
  stock: string[];
  finds: string[];
  /** How to unlock it (shown while locked). */
  unlock?: string;
}

export const STALLS: StallDef[] = [
  { id: 'mixed', name: 'Odds and ends', text: 'A bit of everything. The classic start.', stock: STARTING_STOCK, finds: [] },
  {
    id: 'granny',
    name: "Granny's attic",
    text: 'Old things and a lace tablecloth that loves them.',
    stock: ['teacup', 'teacup', 'postcards', 'postcards', 'hat', 'teddy', 'cookbook', 'cookbook', 'scarf', 'spoons', 'mug', 'paperback'],
    finds: ['tablecloth'],
    unlock: 'Reach day 5.',
  },
  {
    id: 'toyswap',
    name: 'Toy swap',
    text: "Toys galore and a kids' corner.",
    stock: ['teddy', 'teddy', 'marbles', 'marbles', 'buildingBlocks', 'buildingBlocks', 'ragDoll', 'jigsaw', 'jigsaw', 'sneakers', 'paperback', 'cassette'],
    finds: ['kidsCorner'],
    unlock: 'Sell a complete set.',
  },
  {
    id: 'junk',
    name: 'Junk and gadgets',
    text: 'Broken gadgets and a pot of glue.',
    stock: ['cables', 'cables', 'radio', 'radio', 'calculator', 'calculator', 'cassette', 'cassette', 'umbrella', 'jigsaw', 'mug', 'mug'],
    finds: ['glue'],
    unlock: 'Reach day 9.',
  },
];
/** Rent due at closing time, day 1 to 12, before a special day's change. Tuned with the bot in run.test.ts. */
export const RENT = [25, 70, 120, 190, 290, 420, 600, 840, 1150, 1550, 2100, 2800];

export type HaggleOutcome = 'deal' | 'noDeal' | 'walked';

export interface Offer {
  kind: 'item' | 'find' | 'service' | 'note';
  id: string;
  ed?: Edition;
  cost: number;
  sold?: boolean;
}

export interface RunState {
  seed: number;
  rng: number;
  day: number;
  phase: 'market' | 'morning' | 'over';
  nextUid: number;
  stock: Item[];
  pile: Item[];
  crate: Item[];
  shelf: Shelf;
  customers: string[];
  served: number;
  /** Sales actually made today (a customer who walked off is not one). */
  salesToday: number;
  takings: number;
  rummagesLeft: number;
  coins: number;
  finds: string[];
  /** What growing finds have built up. */
  counters: Record<string, number>;
  /** Market notes held, to use once. */
  notes: string[];
  /** The next sale counts this much more ("SALE!" sign). */
  boost: number;
  /** The next haggle cannot fail (sweet talk). */
  sureDeal: boolean;
  /** Going on past day 12. */
  endless: boolean;
  stall: string;
  /** Complete sets sold this run (for unlocks). */
  setsSold: number;
  /** Every find this run has had, sold ones too (for the collection). */
  everFinds: string[];
  special?: string;
  /** The haggle result for the current customer (once per customer). */
  haggle: number | null;
  offers: Offer[];
  bestSale: number;
  totalTakings: number;
  won: boolean;
}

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

function makeItem(state: RunState, id: string, ed?: Edition): Item {
  return ed ? { id, uid: state.nextUid++, ed } : { id, uid: state.nextUid++ };
}

export function newRun(seed: number, stallId = 'mixed'): RunState {
  const stall = STALLS.find((st) => st.id === stallId) ?? STALLS[0];
  const state: RunState = {
    seed,
    rng: seed,
    day: 1,
    phase: 'market',
    nextUid: 1,
    stock: [],
    pile: [],
    crate: [],
    shelf: [],
    customers: [],
    served: 0,
    salesToday: 0,
    takings: 0,
    rummagesLeft: 0,
    coins: 0,
    finds: [...stall.finds],
    counters: {},
    notes: [],
    boost: 1,
    sureDeal: false,
    endless: false,
    stall: stall.id,
    setsSold: 0,
    everFinds: [...stall.finds],
    haggle: null,
    offers: [],
    bestSale: 0,
    totalTakings: 0,
    won: false,
  };
  state.stock = stall.stock.map((id) => makeItem(state, id));
  startDay(state);
  return state;
}

export function rentToday(state: RunState): number {
  const base = state.day <= DAYS ? RENT[state.day - 1] : Math.round(RENT[DAYS - 1] * ENDLESS_GROWTH ** (state.day - DAYS));
  return Math.round(base * (state.special ? (SPECIAL_BY_ID[state.special]?.rent ?? 1) : 1));
}

export function size(state: RunState) {
  return stallSize(state.finds, state.special);
}

/** Opens the stall: today's special, shuffle the stock, fill the crate, line up today's customers. */
export function startDay(state: RunState): void {
  state.phase = 'market';
  // The first special (day 3) is never the bank holiday: a heavier rent that early ends too many runs.
  const specials = SPECIALS.filter((sp) => state.day > 3 || !sp.rent);
  const isSpecial = SPECIAL_DAYS.includes(state.day) || (state.day > DAYS && state.day % 3 === 0);
  state.special = isSpecial ? specials[Math.floor(next(state) * specials.length)].id : undefined;
  const sz = size(state);
  state.pile = shuffle(state, state.stock);
  state.crate = [];
  state.shelf = Array(sz.rows * sz.cols).fill(null);
  state.takings = 0;
  state.served = 0;
  state.salesToday = 0;
  state.haggle = null;
  state.boost = 1;
  state.sureDeal = false;
  state.rummagesLeft = sz.rummages;
  const pool = CUSTOMERS.filter((c) => c.fromDay <= state.day && (state.day === 1 || c.id !== 'browser'));
  state.customers = Array.from({ length: sz.customers }, () => pool[Math.floor(next(state) * pool.length)].id);
  refill(state);
}

function refill(state: RunState): void {
  const onShelf = state.shelf.filter(Boolean).length;
  while (state.crate.length + onShelf < size(state).crate && state.pile.length) state.crate.push(state.pile.pop()!);
}

export function place(state: RunState, crateIndex: number, spot: number): boolean {
  if (state.phase !== 'market' || crateIndex < 0 || crateIndex >= state.crate.length || spot < 0 || spot >= state.shelf.length) return false;
  const it = state.crate[crateIndex];
  const there = state.shelf[spot];
  state.shelf[spot] = it;
  if (there) state.crate[crateIndex] = there;
  else state.crate.splice(crateIndex, 1);
  return true;
}

export function unplace(state: RunState, spot: number): boolean {
  const it = state.shelf[spot];
  if (state.phase !== 'market' || !it) return false;
  state.shelf[spot] = null;
  state.crate.push(it);
  return true;
}

export function move(state: RunState, from: number, to: number): boolean {
  if (state.phase !== 'market' || !state.shelf[from] || to < 0 || to >= state.shelf.length) return false;
  [state.shelf[from], state.shelf[to]] = [state.shelf[to], state.shelf[from]];
  return true;
}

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

export function preview(state: RunState): SaleResult {
  return scoreShelf(state.shelf, {
    cols: size(state).cols,
    customer: currentCustomer(state),
    finds: state.finds,
    special: state.special,
    index: state.served,
    customers: state.customers.length,
    salesToday: state.salesToday,
    haggle: state.haggle ?? 1,
    counters: state.counters,
    boost: state.boost,
  });
}

export function sellProblem(state: RunState): string | null {
  if (state.phase !== 'market') return 'The market is closed.';
  const n = state.shelf.filter(Boolean).length;
  if (!n) return 'Put something on the shelf first.';
  const max = CUSTOMER_BY_ID[currentCustomer(state)]?.max;
  if (max && n > max) return `This customer buys at most ${max} things.`;
  return null;
}

/** On to the next customer; when nobody is left, or nothing is left to sell, the day closes. */
function nextCustomer(state: RunState): void {
  state.served += 1;
  state.haggle = null;
  refill(state);
  const nothingLeft = !state.crate.length && !state.pile.length && !state.shelf.some(Boolean);
  if (state.served >= state.customers.length || nothingLeft) closeDay(state);
}

export function sell(state: RunState): SaleResult | null {
  if (sellProblem(state)) return null;
  const sale = preview(state);
  state.takings += sale.total;
  state.totalTakings += sale.total;
  state.bestSale = Math.max(state.bestSale, sale.total);
  const count = state.shelf.filter(Boolean).length;
  state.shelf = state.shelf.map(() => null);
  state.salesToday += 1;
  state.boost = 1;
  state.setsSold += sale.sets.length;
  // Growing finds remember what happened.
  const grow = (id: string, by: number) => {
    if (by && state.finds.includes(id)) state.counters[id] = (state.counters[id] ?? 0) + by;
  };
  grow('guestBook', 1);
  grow('trophyShelf', sale.sets.length);
  grow('snowGlobe', count >= 6 ? 1 : 0);
  if (state.finds.includes('tipJar') && sale.total >= rentToday(state) / 3) state.coins += 1;
  nextCustomer(state);
  return sale;
}

/** Why haggling is not possible now, or null. */
export function haggleProblem(state: RunState): string | null {
  if (state.phase !== 'market') return 'The market is closed.';
  if (state.haggle !== null) return 'You already haggled with this customer.';
  if (!state.shelf.some(Boolean)) return 'Put something on the shelf first.';
  return null;
}

/**
 * Haggle with the current customer, once: a deal raises the price ×1.5; otherwise usually nothing changes, but
 * sometimes they walk off and the things go back in the crate.
 */
export function haggle(state: RunState): HaggleOutcome | null {
  if (haggleProblem(state)) return null;
  const roll = next(state);
  const deal = state.sureDeal ? 1 : dealChance(state.finds, currentCustomer(state));
  state.sureDeal = false;
  if (roll < deal) {
    state.haggle = 1.5;
    return 'deal';
  }
  if (roll < deal + (1 - deal) * 0.62) {
    state.haggle = 1;
    return 'noDeal';
  }
  for (let i = 0; i < state.shelf.length; i++) if (state.shelf[i]) unplace(state, i);
  nextCustomer(state);
  return 'walked';
}

export function wage(state: RunState): number {
  return 4 + (state.takings >= rentToday(state) * 2 ? 3 : 0) + state.rummagesLeft;
}

function closeDay(state: RunState): void {
  if (state.takings < rentToday(state)) {
    state.phase = 'over';
    return;
  }
  state.coins += wage(state);
  if (state.finds.includes('piggyBank')) state.coins += Math.min(5, Math.floor(state.coins / 5));
  if (state.day >= DAYS && !state.endless) {
    state.phase = 'over';
    state.won = true;
    return;
  }
  state.phase = 'morning';
  state.offers = rollOffers(state);
}

const RARITY_WEIGHT = { common: 3, uncommon: 2, rare: 1 } as const;
const SERVICES: { id: Edition; cost: number }[] = [
  { id: 'polished', cost: 3 },
  { id: 'signed', cost: 6 },
  { id: 'gilded', cost: 10 },
];

/** The morning market: four items (some special), two stall finds, and one service for an item you own. */
export function rollOffers(state: RunState): Offer[] {
  const offers: Offer[] = [];
  const bag = ITEM_LIST.flatMap((d) => Array(RARITY_WEIGHT[d.rarity]).fill(d.id) as string[]);
  const itemCount = 4 + (state.finds.includes('restocker') ? 1 : 0);
  while (offers.length < itemCount) {
    const id = bag[Math.floor(next(state) * bag.length)];
    if (offers.some((o) => o.id === id)) continue;
    const r = next(state);
    const ed: Edition | undefined = r < 0.08 ? 'gilded' : r < 0.18 ? 'signed' : r < 0.3 ? 'polished' : undefined;
    offers.push({ kind: 'item', id, ed, cost: Math.max(1, Math.ceil(ITEMS[id].price / 1.5)) + (ed === 'gilded' ? 5 : ed === 'signed' ? 3 : ed ? 1 : 0) });
  }
  const pool = FINDS.filter((f) => !state.finds.includes(f.id)).flatMap((f) => Array(RARITY_WEIGHT[f.rarity]).fill(f.id) as string[]);
  while (offers.filter((o) => o.kind === 'find').length < 2 && pool.length) {
    const id = pool[Math.floor(next(state) * pool.length)];
    if (offers.some((o) => o.id === id)) continue;
    offers.push({ kind: 'find', id, cost: FIND_COST[FIND_BY_ID[id].rarity] });
  }
  const svc = SERVICES[Math.floor(next(state) * SERVICES.length)];
  offers.push({ kind: 'service', id: svc.id, cost: svc.cost });
  for (const n of shuffle(state, NOTES).slice(0, 2)) offers.push({ kind: 'note', id: n.id, cost: n.cost });
  if (state.finds.includes('coupons')) for (const o of offers) o.cost = Math.max(1, o.cost - 1);
  return offers;
}

export function buyProblem(state: RunState, index: number): string | null {
  const o = state.offers[index];
  if (state.phase !== 'morning' || !o) return 'Nothing to buy.';
  if (o.sold) return 'Already bought.';
  if (state.coins < o.cost) return `You need ${o.cost} coins.`;
  if (o.kind === 'find' && state.finds.length >= MAX_FINDS) return `Your stall holds ${MAX_FINDS} finds: sell one first.`;
  if (o.kind === 'note' && state.notes.length >= noteSlots(state)) return `You can hold ${noteSlots(state)} notes.`;
  return null;
}

export function noteSlots(state: RunState): number {
  return state.finds.includes('noteClip') ? 3 : 2;
}

/** Buys offer `index`. A service needs the stock item to work on (`stockIndex`). */
export function buy(state: RunState, index: number, stockIndex?: number): boolean {
  if (buyProblem(state, index)) return false;
  const o = state.offers[index];
  if (o.kind === 'service') {
    const it = stockIndex === undefined ? undefined : state.stock[stockIndex];
    if (!it || it.ed) return false;
    it.ed = o.id as Edition;
  } else if (o.kind === 'item') state.stock.push(makeItem(state, o.id, o.ed));
  else if (o.kind === 'note') state.notes.push(o.id);
  else {
    state.finds.push(o.id);
    if (!state.everFinds.includes(o.id)) state.everFinds.push(o.id);
  }
  state.coins -= o.cost;
  o.sold = true;
  return true;
}

/** Sells a stall find back for half what it cost. */
export function sellFind(state: RunState, index: number): boolean {
  const id = state.finds[index];
  if (state.phase !== 'morning' || !id) return false;
  state.finds.splice(index, 1);
  state.coins += Math.floor(FIND_COST[FIND_BY_ID[id].rarity] / 2);
  return true;
}

/** Sells one thing from your stock back to the dealer (1 coin), to thin it out. Not below 8 things. */
export function sellOff(state: RunState, stockIndex: number): boolean {
  if (state.phase !== 'morning' || stockIndex < 0 || stockIndex >= state.stock.length || state.stock.length <= 8) return false;
  state.stock.splice(stockIndex, 1);
  state.coins += 1;
  return true;
}

/** Uses market note `index` during the market. Returns what happened, or null. */
export function useNote(state: RunState, index: number): string | null {
  const id = state.notes[index];
  if (state.phase !== 'market' || !id) return null;
  const pool = CUSTOMERS.filter((c) => c.fromDay <= state.day && (state.day === 1 || c.id !== 'browser'));
  switch (id) {
    case 'advert':
      state.customers.push(pool[Math.floor(next(state) * pool.length)].id);
      break;
    case 'saleSign':
      state.boost = 2;
      break;
    case 'luckyDip':
      for (let k = 0; k < 3 && state.pile.length; k++) state.crate.push(state.pile.pop()!);
      break;
    case 'sweetTalk':
      if (state.haggle !== null) return null;
      state.sureDeal = true;
      break;
    case 'secondLook':
      state.rummagesLeft += 2;
      break;
    case 'polishRag': {
      const plain = state.crate.filter((it) => !it.ed).slice(0, 2);
      if (!plain.length) return null;
      for (const it of plain) it.ed = 'polished';
      break;
    }
    default:
      return null;
  }
  state.notes.splice(index, 1);
  return NOTE_BY_ID[id].name;
}

/** After winning: carry on past day 12 while the rent can be paid. */
export function goEndless(state: RunState): boolean {
  if (state.phase !== 'over' || !state.won || state.endless) return false;
  state.endless = true;
  state.phase = 'morning';
  state.offers = rollOffers(state);
  return true;
}

export function nextDay(state: RunState): boolean {
  if (state.phase !== 'morning') return false;
  state.day += 1;
  startDay(state);
  return true;
}

export { CUSTOMER_BY_ID, EDITIONS, FIND_BY_ID, SPECIAL_BY_ID };
