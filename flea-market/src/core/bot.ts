/**
 * A computer player, to tune the rent and to check that a run can be won. It arranges the shelf by trying many
 * arrangements and keeping the best, spreads its items over the day's customers, and shops sensibly.
 */
import { ITEMS } from './items';
import { scoreShelf, stallSize, UPGRADE_BY_ID } from './rules';
import { MINIMALIST_MAX, buy, currentCustomer, nextDay, place, sell, type RunState } from './run';

/** A tiny local random source, separate from the run's own. */
function rand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Best arrangement of `count` crate items on the shelf, found by random tries and swaps. */
function bestArrangement(state: RunState, count: number, r: () => number): (string | null)[] {
  const size = stallSize(state.upgrades);
  const spots = size.rows * size.cols;
  const customer = currentCustomer(state);
  const score = (shelf: (string | null)[]) => scoreShelf(shelf, size.cols, customer, state.upgrades).total;
  let best: (string | null)[] = [];
  let bestScore = -1;
  for (let t = 0; t < 60; t++) {
    // Pick `count` items (cheapest left over for later customers is not modelled: pick at random, weighted by price).
    const crate = [...state.crate].sort(() => r() - 0.5).sort((a, b) => ITEMS[b].price - ITEMS[a].price + (r() - 0.5) * 3);
    const shelf: (string | null)[] = Array(spots).fill(null);
    const pick = crate.slice(0, count);
    const free = [...Array(spots).keys()].sort(() => r() - 0.5);
    pick.forEach((id, k) => (shelf[free[k]] = id));
    let s = score(shelf);
    // Hill-climb with swaps.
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

/** Plays the current customer: arrange and sell. */
function serve(state: RunState, r: () => number): void {
  const size = stallSize(state.upgrades);
  const left = state.customers.length - state.served;
  const have = state.crate.length + state.pile.length;
  let count = Math.min(state.crate.length, size.rows * size.cols, left === 1 ? have : Math.max(2, Math.ceil(have / left)));
  if (currentCustomer(state) === 'minimalist') count = Math.min(count, MINIMALIST_MAX);
  const target = bestArrangement(state, count, r);
  target.forEach((id, spot) => {
    if (!id) return;
    const i = state.crate.indexOf(id);
    if (i >= 0) place(state, i, spot);
  });
  sell(state);
}

const UPGRADE_WISH = ['horseshoe', 'chalkboard', 'priceTags', 'tablecloth', 'thirdRow', 'secondHand', 'biggerCrate', 'fairyLights', 'glue', 'rummageBox'];

function shop(state: RunState): void {
  // Upgrades first, in order of how much they help; then the dearest items that fit the purse.
  const order = state.offers
    .map((o, i) => ({ o, i }))
    .sort((a, b) => {
      const rank = (x: typeof a) => (x.o.kind === 'upgrade' ? UPGRADE_WISH.indexOf(x.o.id) : 100 - ITEMS[x.o.id].price);
      return rank(a) - rank(b);
    });
  for (const { o, i } of order) if (o.kind === 'upgrade' || !UPGRADE_BY_ID[o.id]) buy(state, i);
}

/** Plays a whole run; returns the last day reached and whether it was won. */
export function botRun(state: RunState, seed = 1): { day: number; won: boolean } {
  const r = rand(seed);
  for (let guard = 0; guard < 500 && state.phase !== 'over'; guard++) {
    if (state.phase === 'market') serve(state, r);
    else if (state.phase === 'morning') {
      shop(state);
      nextDay(state);
    }
  }
  return { day: state.day, won: state.won };
}
