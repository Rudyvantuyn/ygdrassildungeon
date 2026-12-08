/**
 * The rules of a sale: customers, stall finds (permanent upgrades, at most five), editions on items, special days,
 * and how a full shelf is scored. Score = (sum of prices) × multiplier.
 * Neighbours that share a kind add +1 multiplier per pair; a complete set doubles the sale; customers, finds,
 * editions and the day change prices and multipliers.
 */
import { ITEMS, KIND_NAMES, SETS, type Kind, type SetId } from './items';

/** An item on hand: which thing, and its edition if it has one. */
export interface Item {
  id: string;
  uid: number;
  ed?: Edition;
}

export type Edition = 'polished' | 'signed' | 'gilded';

export const EDITIONS: Record<Edition, { name: string; text: string }> = {
  polished: { name: 'Polished', text: '+3 price' },
  signed: { name: 'Signed', text: '+2 multiplier' },
  gilded: { name: 'Gilded', text: '×1.5 multiplier' },
};

export type Shelf = (Item | null)[];

/** What scoring needs to know besides the shelf. */
export interface SaleContext {
  cols: number;
  customer: string;
  finds: string[];
  /** Today's special, if any. */
  special?: string;
  /** Which customer of the day this is (0-based) and how many come. */
  index: number;
  customers: number;
  /** Sales made today before this one. */
  salesToday: number;
  /** The haggle result for this sale (1 when not haggled). */
  haggle?: number;
  /** What growing finds have built up (find id → count). */
  counters?: Record<string, number>;
  /** A one-off boost on this sale (the "SALE!" sign). */
  boost?: number;
}

const has = (it: Item, kind: Kind) => ITEMS[it.id].kinds.includes(kind);
const items = (s: Shelf) => s.filter((x): x is Item => !!x);

// ── Customers ────────────────────────────────────────────────────────────────

export interface CustomerDef {
  id: string;
  name: string;
  wish: string;
  fromDay: number;
  price?: (it: Item, p: number) => number;
  mult?: (s: Shelf) => number;
  /** At most this many things. */
  max?: number;
}

export const CUSTOMERS: CustomerDef[] = [
  { id: 'browser', name: 'Browser', wish: 'Just looking.', fromDay: 1 },
  { id: 'collector', name: 'Collector', wish: 'Old things sell for double.', fromDay: 2, price: (it, p) => (has(it, 'old') ? p * 2 : p) },
  { id: 'kid', name: 'Kid with pocket money', wish: '+1 multiplier for every toy.', fromDay: 2, mult: (s) => items(s).filter((it) => has(it, 'toy')).length },
  { id: 'magpie', name: 'Magpie', wish: 'Shiny things +3 each.', fromDay: 2, price: (it, p) => (has(it, 'shiny') ? p + 3 : p) },
  { id: 'tinkerer', name: 'Tinkerer', wish: 'Broken things sell at triple.', fromDay: 3, price: (it, p) => (has(it, 'broken') ? p * 3 : p) },
  { id: 'tidyAunt', name: 'Tidy aunt', wish: '+3 multiplier if nothing is broken.', fromDay: 3, mult: (s) => (items(s).some((it) => has(it, 'broken')) ? 0 : 3) },
  { id: 'bookworm', name: 'Bookworm', wish: 'Books sell for double.', fromDay: 3, price: (it, p) => (has(it, 'book') ? p * 2 : p) },
  { id: 'dj', name: 'DJ', wish: '+2 multiplier for every music item.', fromDay: 4, mult: (s) => 2 * items(s).filter((it) => has(it, 'music')).length },
  { id: 'minimalist', name: 'Minimalist', wish: '+4 multiplier, but buys at most 4 things.', fromDay: 4, mult: () => 4, max: 4 },
  { id: 'fashionista', name: 'Fashionista', wish: 'Clothing +4 each.', fromDay: 5, price: (it, p) => (has(it, 'clothing') ? p + 4 : p) },
  { id: 'chef', name: 'Chef', wish: 'Kitchen things sell for double.', fromDay: 5, price: (it, p) => (has(it, 'kitchen') ? p * 2 : p) },
  { id: 'grump', name: 'Grump', wish: 'Pays half for everything. Hates haggling.', fromDay: 6, price: (_it, p) => Math.ceil(p / 2) },
];

export const CUSTOMER_BY_ID: Record<string, CustomerDef> = Object.fromEntries(CUSTOMERS.map((c) => [c.id, c]));

// ── Special days ────────────────────────────────────────────────────────────

export interface SpecialDef {
  id: string;
  name: string;
  text: string;
  price?: (it: Item, p: number) => number;
  /** Rent is multiplied by this. */
  rent?: number;
  /** Customers added (or taken away). */
  customers?: number;
}

export const SPECIALS: SpecialDef[] = [
  { id: 'inspection', name: "The landlord's inspection", text: 'Broken things sell for nothing today.', price: (it, p) => (has(it, 'broken') ? 0 : p) },
  { id: 'rain', name: 'Rainy day', text: 'One customer fewer, but every price +2.', customers: -1, price: (_it, p) => p + 2 },
  { id: 'holiday', name: 'Bank holiday', text: 'Two extra customers, and the rent is half again.', customers: 2, rent: 1.5 },
  { id: 'heatwave', name: 'Heatwave', text: 'Clothing sells for nothing; toys +3 each.', price: (it, p) => (has(it, 'clothing') ? 0 : has(it, 'toy') ? p + 3 : p) },
  { id: 'antiques', name: 'Antiques fair', text: 'Old things +4 each, new things -1.', price: (it, p) => (has(it, 'old') ? p + 4 : Math.max(0, p - 1)) },
];

export const SPECIAL_BY_ID: Record<string, SpecialDef> = Object.fromEntries(SPECIALS.map((s) => [s.id, s]));

/** Days with a special (every third day). */
export const SPECIAL_DAYS = [3, 6, 9, 12];

// ── Stall finds (upgrades) ────────────────────────────────────────────────────

export type Rarity = 'common' | 'uncommon' | 'rare';

export interface FindDef {
  id: string;
  name: string;
  text: string;
  rarity: Rarity;
  price?: (it: Item, p: number, shelf: Shelf, ctx: SaleContext) => number;
  mult?: (shelf: Shelf, ctx: SaleContext) => number;
  /** Multiplies the multiplier at the very end. */
  times?: (shelf: Shelf, ctx: SaleContext) => number;
  stall?: Partial<StallSize>;
  pairBonus?: number;
  /** Better haggling: the chance of a deal goes up by this. */
  haggle?: number;
  /** Sets multiply by this instead of ×2. */
  setMult?: number;
  /** Shown on the find: what it has built up so far. */
  grows?: (count: number) => string;
}

export interface StallSize {
  rows: number;
  cols: number;
  crate: number;
  rummages: number;
  customers: number;
}

export const BASE_STALL: StallSize = { rows: 2, cols: 4, crate: 7, rummages: 2, customers: 3 };
export const MAX_FINDS = 5;
export const FIND_COST: Record<Rarity, number> = { common: 4, uncommon: 7, rare: 11 };

export const FINDS: FindDef[] = [
  { id: 'fairyLights', name: 'Fairy lights', text: 'Shiny things +2 each.', rarity: 'common', price: (it, p) => (has(it, 'shiny') ? p + 2 : p) },
  { id: 'priceTags', name: 'Hand-written price tags', text: 'Every item +1.', rarity: 'common', price: (_it, p) => p + 1 },
  { id: 'glue', name: 'Pot of glue', text: 'Broken things +3 each.', rarity: 'common', price: (it, p) => (has(it, 'broken') ? p + 3 : p) },
  { id: 'horseshoe', name: 'Lucky horseshoe', text: '+2 multiplier on every sale.', rarity: 'common', mult: () => 2 },
  { id: 'rummageBox', name: 'Rummage box', text: 'One more rummage each day.', rarity: 'common', stall: { rummages: 1 } },
  { id: 'biggerCrate', name: 'Bigger crate', text: 'Two more items in your crate.', rarity: 'common', stall: { crate: 2 } },
  { id: 'bargainBin', name: 'Bargain bin', text: 'Things priced 1 sell for 4.', rarity: 'common', price: (_it, p) => (p === 1 ? 4 : p) },
  { id: 'minimal', name: 'Minimal display', text: '+4 multiplier with 3 or fewer things on the shelf.', rarity: 'common', mult: (s) => (items(s).length <= 3 ? 4 : 0) },
  { id: 'thirdRow', name: 'A third shelf', text: 'One more row on the shelf.', rarity: 'uncommon', stall: { rows: 1 } },
  { id: 'secondBell', name: 'Second-hand bell', text: 'One more customer each day.', rarity: 'uncommon', stall: { customers: 1 } },
  { id: 'chalkboard', name: 'Chalkboard sign', text: 'Matching neighbours count double.', rarity: 'uncommon', pairBonus: 1 },
  { id: 'tablecloth', name: 'Lace tablecloth', text: '+1 multiplier for every old thing.', rarity: 'uncommon', mult: (s) => items(s).filter((it) => has(it, 'old')).length },
  { id: 'discoBall', name: 'Disco ball', text: '+1 multiplier for every shiny thing.', rarity: 'uncommon', mult: (s) => items(s).filter((it) => has(it, 'shiny')).length },
  { id: 'bunting', name: 'Rainbow bunting', text: '+1 multiplier for every different kind on the shelf.', rarity: 'uncommon', mult: (s) => new Set(items(s).flatMap((it) => ITEMS[it.id].kinds)).size },
  { id: 'luckyCat', name: 'Waving lucky cat', text: '+2 multiplier for every sale already made today.', rarity: 'uncommon', mult: (_s, c) => 2 * c.salesToday },
  { id: 'silverTongue', name: 'Silver tongue', text: 'Haggling works far more often.', rarity: 'uncommon', haggle: 0.25 },
  { id: 'twins', name: 'Twin labels', text: '+3 multiplier for each pair of identical neighbours.', rarity: 'uncommon', mult: (s, c) => 3 * identicalPairs(s, c.cols) },
  { id: 'priceGun', name: 'Price gun', text: 'The dearest thing on the shelf counts three times.', rarity: 'rare', price: (it, p, s) => (it === dearest(s) ? p * 3 : p) },
  { id: 'closingBell', name: 'Closing bell', text: '×2 on the last customer of the day.', rarity: 'rare', times: (_s, c) => (c.index === c.customers - 1 ? 2 : 1) },
  { id: 'thermos', name: 'Early-bird thermos', text: '×2 on the first customer of the day.', rarity: 'rare', times: (_s, c) => (c.index === 0 ? 2 : 1) },
  { id: 'neatFreak', name: 'Neat freak', text: '×2 when every spot on the shelf is filled.', rarity: 'rare', times: (s) => (s.every(Boolean) ? 2 : 1) },
  { id: 'appraiser', name: "Appraiser's guide", text: 'Complete sets are worth ×3 instead of ×2.', rarity: 'rare', setMult: 3 },
  // Finds that grow as you play.
  { id: 'guestBook', name: 'Guest book', text: '+1 multiplier for every customer who bought since you got it.', rarity: 'uncommon', mult: (_s, c) => c.counters?.guestBook ?? 0, grows: (n) => `+${n}` },
  { id: 'trophyShelf', name: 'Trophy shelf', text: 'Gains ×0.25 for every complete set you sell.', rarity: 'rare', times: (_s, c) => 1 + 0.25 * (c.counters?.trophyShelf ?? 0), grows: (n) => `×${1 + 0.25 * n}` },
  { id: 'snowGlobe', name: 'Snow globe', text: '+2 multiplier for every sale of 6 or more things.', rarity: 'uncommon', mult: (_s, c) => 2 * (c.counters?.snowGlobe ?? 0), grows: (n) => `+${2 * n}` },
  // Finds that bring coins.
  { id: 'piggyBank', name: 'Piggy bank', text: 'At closing time, +1 coin for every 5 you have (at most +5).', rarity: 'common' },
  { id: 'tipJar', name: 'Tip jar', text: '+1 coin for every sale worth a third of the rent or more.', rarity: 'common' },
  { id: 'coupons', name: 'Book of coupons', text: 'The morning market costs 1 coin less on everything.', rarity: 'uncommon' },
  { id: 'restocker', name: 'Friendly dealer', text: 'One more thing for sale at the morning market.', rarity: 'common' },
  { id: 'noteClip', name: 'Bulldog clip', text: 'Hold 3 market notes instead of 2.', rarity: 'common' },
  // Finds for a kind of thing.
  { id: 'kidsCorner', name: "Kids' corner", text: '+1 multiplier for every toy.', rarity: 'common', mult: (s) => items(s).filter((it) => has(it, 'toy')).length },
  { id: 'jukebox', name: 'Jukebox', text: 'Music sells for double.', rarity: 'uncommon', price: (it, p) => (has(it, 'music') ? p * 2 : p) },
  { id: 'libraryStamp', name: 'Library stamp', text: '+1 multiplier for every book.', rarity: 'common', mult: (s) => items(s).filter((it) => has(it, 'book')).length },
  { id: 'kitchenScale', name: 'Kitchen scale', text: 'Kitchen things sell for double.', rarity: 'uncommon', price: (it, p) => (has(it, 'kitchen') ? p * 2 : p) },
  { id: 'wardrobe', name: 'Wardrobe mirror', text: 'Clothing +3 each.', rarity: 'common', price: (it, p) => (has(it, 'clothing') ? p + 3 : p) },
  { id: 'deskFan', name: 'Rattling desk fan', text: 'Gadgets +3 each.', rarity: 'common', price: (it, p) => (has(it, 'tech') ? p + 3 : p) },
  // Finds that bend the rules.
  { id: 'repairCafe', name: 'Repair café flyer', text: 'Broken things match any neighbour.', rarity: 'uncommon' },
  { id: 'oddOneOut', name: 'Odd one out', text: '+8 multiplier if no two neighbours match.', rarity: 'uncommon' },
  { id: 'breathingRoom', name: 'Breathing room', text: '+2 multiplier for every empty spot on the shelf.', rarity: 'uncommon', mult: (s) => 2 * s.filter((x) => !x).length },
  { id: 'bulkDeal', name: 'Bulk deal', text: '+1 multiplier for every thing on the shelf.', rarity: 'common', mult: (s) => items(s).length },
  { id: 'cornerProps', name: 'Corner props', text: 'Things in the four corners of the shelf +4 each.', rarity: 'common', price: (it, p, s, c) => (isCorner(s.indexOf(it), s.length, c.cols) ? p + 4 : p) },
  // Finds for special things.
  { id: 'polishCloth', name: 'Polishing cloth', text: 'Polished things +6 instead of +3.', rarity: 'common', price: (it, p) => (it.ed === 'polished' ? p + 3 : p) },
  { id: 'autographBook', name: 'Autograph book', text: 'Signed things +4 multiplier instead of +2.', rarity: 'uncommon', mult: (s) => 2 * items(s).filter((it) => it.ed === 'signed').length },
  { id: 'goldLeaf', name: 'Gold leaf', text: 'Gilded things ×2 instead of ×1.5.', rarity: 'rare' },
];

function isCorner(i: number, len: number, cols: number): boolean {
  return i === 0 || i === cols - 1 || i === len - cols || i === len - 1;
}

// ── Market notes (used once) ──────────────────────────────────────────────────

export interface NoteDef {
  id: string;
  name: string;
  text: string;
  cost: number;
}

export const NOTES: NoteDef[] = [
  { id: 'advert', name: 'Newspaper advert', text: 'One more customer today.', cost: 3 },
  { id: 'saleSign', name: '"SALE!" sign', text: 'The next sale counts double.', cost: 4 },
  { id: 'luckyDip', name: 'Lucky dip', text: 'Three more things into your crate.', cost: 2 },
  { id: 'sweetTalk', name: 'Sweet talk', text: 'Your next haggle is a sure deal.', cost: 3 },
  { id: 'secondLook', name: 'Second look', text: 'Two more rummages today.', cost: 2 },
  { id: 'polishRag', name: 'Polish rag', text: 'Polish two plain things in your crate.', cost: 3 },
];

export const NOTE_BY_ID: Record<string, NoteDef> = Object.fromEntries(NOTES.map((n) => [n.id, n]));

export const FIND_BY_ID: Record<string, FindDef> = Object.fromEntries(FINDS.map((u) => [u.id, u]));

function identicalPairs(s: Shelf, cols: number): number {
  let n = 0;
  s.forEach((a, i) => {
    if (!a) return;
    const right = (i + 1) % cols !== 0 ? s[i + 1] : null;
    const below = s[i + cols];
    if (right && right.id === a.id) n++;
    if (below && below.id === a.id) n++;
  });
  return n;
}

function basePrice(it: Item): number {
  return ITEMS[it.id].price + (it.ed === 'polished' ? 3 : 0);
}

function dearest(s: Shelf): Item | null {
  let best: Item | null = null;
  for (const it of items(s)) if (!best || basePrice(it) > basePrice(best)) best = it;
  return best;
}

/** The stall's size with its finds and today's special. */
export function stallSize(finds: string[], special?: string): StallSize {
  const s = { ...BASE_STALL };
  for (const id of finds) {
    const st = FIND_BY_ID[id]?.stall;
    if (!st) continue;
    for (const k of Object.keys(st) as (keyof StallSize)[]) s[k] += st[k] ?? 0;
  }
  if (special) s.customers = Math.max(1, s.customers + (SPECIAL_BY_ID[special]?.customers ?? 0));
  return s;
}

/** The chance that haggling gets a better price (otherwise ~two in three it stays, one in three they walk). */
export function dealChance(finds: string[], customer: string): number {
  if (customer === 'grump') return 0.1;
  return Math.min(0.9, 0.45 + finds.reduce((n, id) => n + (FIND_BY_ID[id]?.haggle ?? 0), 0));
}

// ── Scoring ───────────────────────────────────────────────────────────────────

export interface SaleLine {
  text: string;
  effect: string;
}

export interface SaleResult {
  total: number;
  prices: number;
  mult: number;
  lines: SaleLine[];
  pairs: [number, number][];
  sets: SetId[];
  /** The price each shelf spot added (for the counting animation). */
  each: (number | null)[];
}

function shared(a: Item, b: Item): Kind[] {
  return ITEMS[a.id].kinds.filter((k) => ITEMS[b.id].kinds.includes(k));
}

export function scoreShelf(shelf: Shelf, ctx: SaleContext): SaleResult {
  const customer = CUSTOMER_BY_ID[ctx.customer];
  const finds = ctx.finds.map((id) => FIND_BY_ID[id]).filter(Boolean);
  const special = ctx.special ? SPECIAL_BY_ID[ctx.special] : undefined;
  const lines: SaleLine[] = [];

  let prices = 0;
  const each = shelf.map((it) => {
    if (!it) return null;
    let p = basePrice(it);
    if (customer?.price) p = customer.price(it, p);
    if (special?.price) p = special.price(it, p);
    for (const f of finds) if (f.price) p = f.price(it, p, shelf, ctx);
    prices += p;
    return p;
  });
  lines.push({ text: 'Prices', effect: `${prices}` });

  let mult = 1;
  const pairs: [number, number][] = [];
  const pairWorth = 1 + finds.reduce((n, f) => n + (f.pairBonus ?? 0), 0);
  const wild = ctx.finds.includes('repairCafe');
  shelf.forEach((a, i) => {
    if (!a) return;
    const right = (i + 1) % ctx.cols !== 0 ? i + 1 : -1;
    for (const j of [right, i + ctx.cols]) {
      const b = j >= 0 ? shelf[j] : null;
      if (b && (shared(a, b).length || (wild && (has(a, 'broken') || has(b, 'broken'))))) pairs.push([i, j]);
    }
  });
  if (pairs.length) {
    mult += pairs.length * pairWorth;
    lines.push({ text: `${pairs.length} matching neighbour${pairs.length === 1 ? '' : 's'}`, effect: `+${pairs.length * pairWorth}` });
  }
  if (ctx.finds.includes('oddOneOut') && !pairs.length && items(shelf).length > 1) {
    mult += 8;
    lines.push({ text: 'Odd one out', effect: '+8' });
  }
  const signed = items(shelf).filter((it) => it.ed === 'signed').length;
  if (signed) {
    mult += 2 * signed;
    lines.push({ text: 'Signed', effect: `+${2 * signed}` });
  }
  if (customer?.mult) {
    const m = customer.mult(shelf);
    if (m) {
      mult += m;
      lines.push({ text: customer.name, effect: `+${m}` });
    }
  }
  for (const f of finds) {
    const m = f.mult?.(shelf, ctx) ?? 0;
    if (m) {
      mult += m;
      lines.push({ text: f.name, effect: `+${m}` });
    }
  }

  const on = new Set(items(shelf).map((it) => it.id));
  const sets = (Object.keys(SETS) as SetId[]).filter((s) => SETS[s].items.every((id) => on.has(id)));
  const setMult = Math.max(2, ...finds.map((f) => f.setMult ?? 2));
  for (const s of sets) {
    mult *= setMult;
    lines.push({ text: SETS[s].name, effect: `×${setMult}` });
  }
  const gild = ctx.finds.includes('goldLeaf') ? 2 : 1.5;
  for (const it of items(shelf)) {
    if (it.ed === 'gilded') {
      mult *= gild;
      lines.push({ text: `Gilded ${ITEMS[it.id].name.toLowerCase()}`, effect: `×${gild}` });
    }
  }
  for (const f of finds) {
    const t = f.times?.(shelf, ctx) ?? 1;
    if (t !== 1) {
      mult *= t;
      lines.push({ text: f.name, effect: `×${t}` });
    }
  }
  if (ctx.boost && ctx.boost !== 1) {
    mult *= ctx.boost;
    lines.push({ text: '"SALE!" sign', effect: `×${ctx.boost}` });
  }
  if (ctx.haggle && ctx.haggle !== 1) {
    mult *= ctx.haggle;
    lines.push({ text: 'Haggled', effect: `×${ctx.haggle}` });
  }
  mult = Math.round(mult * 10) / 10;
  return { total: Math.round(prices * mult), prices, mult, lines, pairs, sets, each };
}

export function matchName(a: Item, b: Item): string {
  return shared(a, b).map((k) => KIND_NAMES[k]).join(', ');
}
