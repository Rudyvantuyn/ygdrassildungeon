/**
 * A computer player, to tune the rent and to check that a run can be won. It arranges the shelf by trying many
 * arrangements and keeping the best, spreads its things over the day's customers, haggles only with a silver tongue,
 * and shops sensibly. A thoughtful human should beat it.
 */
import { ITEMS } from './items';
import { FIND_BY_ID, MAX_FINDS, scoreShelf, type Item, type Shelf } from './rules';
import { buy, buyProblem, currentCustomer, haggle, nextDay, place, sell, size, type RunState } from './run';

function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function bestArrangement(state: RunState, count: number, r: () => number): Shelf {
  const sz = size(state);
  const spots = sz.rows * sz.cols;
  const ctx = {
    cols: sz.cols,
    customer: currentCustomer(state),
    finds: state.finds,
    special: state.special,
    index: state.served,
    customers: state.customers.length,
    salesToday: state.salesToday,
  };
  const score = (shelf: Shelf) => scoreShelf(shelf, ctx).total;
  let best: Shelf = [];
  let bestScore = -1;
  for (let t = 0; t < 50; t++) {
    const crate: Item[] = [...state.crate].sort(() => r() - 0.5).sort((a, b) => ITEMS[b.id].price - ITEMS[a.id].price + (r() - 0.5) * 3);
    const shelf: Shelf = Array(spots).fill(null);
    const free = [...Array(spots).keys()].sort(() => r() - 0.5);
    crate.slice(0, count).forEach((it, k) => (shelf[free[k]] = it));
    let s = score(shelf);
    for (let k = 0; k < 40; k++) {
      const a = Math.floor(r() * spots);
      const b = Math.floor(r() * spots);
      [shelf[a], shelf[b]] = [shelf[b], shelf[a]];
      const s2 = score(shelf);
      if (s2 >= s) s = s2;
      else [shelf[a], shelf[b]] = [shelf[b], shelf[a]];
    }
    if (s > bestScore) {
      bestScore = s;
      best = [...shelf];
    }
  }
  return best;
}

function serve(state: RunState, r: () => number): void {
  const sz = size(state);
  const left = state.customers.length - state.served;
  const have = state.crate.length + state.pile.length;
  let count = Math.min(state.crate.length, sz.rows * sz.cols, left === 1 ? have : Math.max(2, Math.ceil(have / left)));
  if (currentCustomer(state) === 'minimalist') count = Math.min(count, 4);
  bestArrangement(state, count, r).forEach((it, spot) => {
    if (!it) return;
    const i = state.crate.indexOf(it);
    if (i >= 0) place(state, i, spot);
  });
  if (state.finds.includes('silverTongue') && currentCustomer(state) !== 'grump') {
    if (haggle(state) === 'walked') return;
  }
  sell(state);
}

const FIND_WISH = ['closingBell', 'thermos', 'neatFreak', 'priceGun', 'appraiser', 'horseshoe', 'chalkboard', 'luckyCat', 'tablecloth', 'discoBall', 'bunting', 'priceTags', 'thirdRow', 'secondBell', 'biggerCrate', 'bargainBin', 'fairyLights', 'glue', 'twins', 'minimal', 'rummageBox', 'silverTongue'];

function shop(state: RunState): void {
  const order = state.offers
    .map((o, i) => ({ o, i }))
    .sort((a, b) => {
      const rank = (x: typeof a) => (x.o.kind === 'find' ? (FIND_WISH.includes(x.o.id) ? FIND_WISH.indexOf(x.o.id) : 25) : x.o.kind === 'service' ? 30 : x.o.kind === 'note' ? 999 : 100 - ITEMS[x.o.id].price);
      return rank(a) - rank(b);
    });
  for (const { o, i } of order) {
    if (o.kind === 'note' || (o.kind === 'find' && state.finds.length >= MAX_FINDS)) continue;
    if (buyProblem(state, i)) continue;
    if (o.kind === 'service') {
      // Work on the dearest plain item.
      const idx = state.stock.map((it, k) => ({ it, k })).filter((x) => !x.it.ed).sort((a, b) => ITEMS[b.it.id].price - ITEMS[a.it.id].price)[0]?.k;
      if (idx !== undefined) buy(state, i, idx);
    } else buy(state, i);
  }
  void FIND_BY_ID;
}

export function botRun(state: RunState, seed = 1): { day: number; won: boolean } {
  const r = rand(seed);
  for (let guard = 0; guard < 800 && state.phase !== 'over'; guard++) {
    if (state.phase === 'market') serve(state, r);
    else if (state.phase === 'morning') {
      shop(state);
      nextDay(state);
    }
  }
  return { day: state.day, won: state.won };
}
