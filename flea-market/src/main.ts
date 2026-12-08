/**
 * Flea Market: the screen. One page that works upright and sideways, with taps or clicks.
 * Tap an item in your crate, then a spot on the shelf. Tap a shelf item to take it back.
 */
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import './style.css';
import { ITEMS, KIND_NAMES, SETS, type Kind } from './core/items';
import { CUSTOMER_BY_ID, UPGRADE_BY_ID, stallSize } from './core/rules';
import {
  DAYS,
  buy,
  currentCustomer,
  move,
  newRun,
  nextDay,
  place,
  preview,
  rentToday,
  rummage,
  sell,
  sellOff,
  sellProblem,
  unplace,
  wage,
  type RunState,
} from './core/run';
import { flyCanvas } from './ui/fly';

const app = document.getElementById('app')!;
const BEST_KEY = 'flea-best';

let state: RunState = newRun(Date.now() >>> 0);
/** The crate item picked up (index), or the shelf item picked up (spot + 100). */
let held: number | null = null;
let rummaging = false;
let marked = new Set<number>();
let lastSale: { total: number; lines: string[] } | null = null;
let flySays = '';

const KIND_COLORS: Record<Kind, string> = {
  kitchen: '#c98b4f',
  toy: '#d16b8a',
  tech: '#5f87b8',
  book: '#8a6bb8',
  decor: '#5aa08a',
  clothing: '#b85f5f',
  old: '#a08a5a',
  shiny: '#d4b347',
  broken: '#7a7a7a',
  music: '#6bb8b0',
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function best(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(n: number): void {
  try {
    if (n > best()) localStorage.setItem(BEST_KEY, String(n));
  } catch {
    // no storage
  }
}

/** One item as a tile: colour band per kind, name, price. (Prototype art: photos come later.) */
function itemTile(id: string, cls = ''): HTMLElement {
  const d = ITEMS[id];
  const t = el('div', `item ${cls}`);
  const band = el('div', 'kinds');
  for (const k of d.kinds) {
    const s = el('span', 'kind');
    s.style.background = KIND_COLORS[k];
    s.title = KIND_NAMES[k];
    band.append(s);
  }
  t.append(band, el('div', 'name', d.name), el('div', 'price', `${d.price}`));
  if (d.set) t.append(el('div', 'set', SETS[d.set].name));
  t.title = `${d.name}: ${d.kinds.map((k) => KIND_NAMES[k]).join(', ')}${d.set ? ` · part of the ${SETS[d.set].name}` : ''}`;
  return t;
}

/** What the fly says: a hint for the first moments, else a remark on the last sale. */
function flyLine(): string {
  if (flySays) return flySays;
  const placed = state.shelf.filter(Boolean).length;
  if (state.day === 1 && state.served === 0 && placed === 0) return 'Morning, boss! Tap something in the crate, then a spot on the shelf.';
  if (state.day === 1 && state.served === 0 && placed === 1) return 'Things of the same kind sell better side by side. Look at the coloured bands!';
  if (state.day === 1 && state.served === 0) return 'Happy with it? Ring the bell and the customer buys the lot.';
  if (state.day === 1 && state.served === 1) return 'Your crate refilled. Save a few good things for the last customer.';
  return '';
}

function render(): void {
  app.replaceChildren();
  if (state.phase === 'over') return renderOver();
  if (state.phase === 'morning') return renderMorning();
  renderMarket();
}

function topBar(): HTMLElement {
  const bar = el('div', 'top');
  const logo = el('div', 'logo');
  logo.append(flyCanvas(2, 'fly small'), el('span', '', 'Flea Market'));
  const stats = el('div', 'stats');
  stats.append(
    el('span', '', `Day ${state.day}/${DAYS}`),
    el('span', state.phase === 'market' && state.takings >= rentToday(state) ? 'ok' : '', `Takings ${state.takings} / rent ${rentToday(state)}`),
    el('span', 'coins', `${state.coins} coins`),
  );
  bar.append(logo, stats);
  return bar;
}

function renderMarket(): void {
  const size = stallSize(state.upgrades);
  const root = el('div', 'market');
  root.append(topBar());

  // The customer.
  const cust = CUSTOMER_BY_ID[currentCustomer(state)];
  const c = el('div', 'customer');
  c.append(el('div', 'who', `${cust.name}`), el('div', 'wish', cust.wish), el('div', 'queue', `Customer ${state.served + 1} of ${state.customers.length}`));
  root.append(c);

  // The fly's line.
  const line = flyLine();
  const fly = el('div', 'flybox');
  fly.append(flyCanvas(3, 'fly'));
  if (line) fly.append(el('div', 'bubble', line));
  else if (lastSale) fly.append(el('div', 'bubble', `Sold for ${lastSale.total}! ${lastSale.lines.join(' · ')}`));
  root.append(fly);

  // The shelf.
  const sale = preview(state);
  const paired = new Set(sale.pairs.flat());
  const shelf = el('div', 'shelf');
  shelf.style.gridTemplateColumns = `repeat(${size.cols}, 1fr)`;
  state.shelf.forEach((id, spot) => {
    const cell = el('button', `spot${held === spot + 100 ? ' held' : ''}${id && paired.has(spot) ? ' paired' : ''}`);
    if (id) cell.append(itemTile(id));
    cell.addEventListener('click', () => tapSpot(spot));
    shelf.append(cell);
  });
  root.append(shelf);

  // What it would sell for.
  const pv = el('div', 'preview');
  const any = state.shelf.some(Boolean);
  pv.textContent = any ? `${sale.prices} × ${sale.mult} = ${sale.total}` : 'Put things on the shelf';
  if (any && sale.lines.length > 1) pv.append(el('div', 'lines', sale.lines.slice(1).map((l) => `${l.text} ${l.effect}`).join(' · ')));
  root.append(pv);

  // The crate.
  const crate = el('div', 'crate');
  state.crate.forEach((id, i) => {
    const b = el('button', `slot${held === i ? ' held' : ''}${marked.has(i) ? ' marked' : ''}`);
    b.append(itemTile(id));
    b.addEventListener('click', () => tapCrate(i));
    crate.append(b);
  });
  root.append(el('div', 'label', `Your crate (${state.pile.length} more in stock today)`), crate);

  // Buttons.
  const actions = el('div', 'actions');
  const problem = sellProblem(state);
  const bell = el('button', 'bell', 'Ring the bell');
  bell.disabled = !!problem || rummaging;
  bell.title = problem ?? 'The customer buys everything on the shelf';
  bell.addEventListener('click', doSell);
  const rum = el('button', `rummage${rummaging ? ' on' : ''}`, rummaging ? (marked.size ? `Swap ${marked.size}` : 'Cancel') : `Rummage (${state.rummagesLeft})`);
  rum.disabled = !rummaging && state.rummagesLeft <= 0;
  rum.title = 'Put chosen crate items back and draw new ones';
  rum.addEventListener('click', doRummage);
  actions.append(rum, bell);
  root.append(actions);
  app.append(root);
}

function tapCrate(i: number): void {
  flySays = '';
  if (rummaging) {
    if (marked.has(i)) marked.delete(i);
    else marked.add(i);
  } else held = held === i ? null : i;
  render();
}

function tapSpot(spot: number): void {
  flySays = '';
  if (held !== null && held < 100) {
    place(state, held, spot);
    held = null;
  } else if (held !== null && held >= 100) {
    // A second tap on the picked-up item puts it back in the crate; another spot moves it there.
    if (held - 100 === spot) unplace(state, spot);
    else move(state, held - 100, spot);
    held = null;
  } else if (state.shelf[spot]) {
    held = spot + 100;
  }
  render();
}

function doSell(): void {
  const s = sell(state);
  held = null;
  if (s) {
    lastSale = { total: s.total, lines: s.lines.slice(1).map((l) => `${l.text} ${l.effect}`) };
    flySays = '';
    if (state.phase === 'over') saveBest(state.totalTakings);
  }
  render();
}

function doRummage(): void {
  if (!rummaging) {
    rummaging = true;
    marked = new Set();
    held = null;
    flySays = 'Tap the things to swap, then press Swap.';
  } else {
    if (marked.size) rummage(state, [...marked]);
    rummaging = false;
    marked = new Set();
    flySays = '';
  }
  render();
}

function renderMorning(): void {
  const root = el('div', 'morning');
  root.append(topBar());
  const fly = el('div', 'flybox');
  fly.append(flyCanvas(3, 'fly'), el('div', 'bubble', `Rent paid! You earned ${wage(state) ? 'your wage' : 'nothing'} today. The morning market is open: spend your coins, then open the stall.`));
  root.append(fly);

  root.append(el('h2', '', 'The morning market'));
  const offers = el('div', 'offers');
  state.offers.forEach((o, i) => {
    const b = el('button', `offer${o.sold ? ' sold' : ''}`);
    if (o.kind === 'item') b.append(itemTile(o.id));
    else {
      const u = UPGRADE_BY_ID[o.id];
      const t = el('div', 'upgrade');
      t.append(el('div', 'name', u.name), el('div', 'text', u.text));
      b.append(t);
    }
    b.append(el('div', 'cost', o.sold ? 'Bought' : `${o.cost} coins`));
    b.disabled = !!o.sold || state.coins < o.cost;
    b.addEventListener('click', () => {
      buy(state, i);
      render();
    });
    offers.append(b);
  });
  root.append(offers);

  if (state.upgrades.length) {
    root.append(el('h3', '', 'Your stall'));
    root.append(el('div', 'owned', state.upgrades.map((id) => UPGRADE_BY_ID[id].name).join(' · ')));
  }

  root.append(el('h3', '', `Your stock (${state.stock.length}): tap to sell one back for 1 coin`));
  const stock = el('div', 'stock');
  state.stock.forEach((id, i) => {
    const b = el('button', 'slot');
    b.append(itemTile(id));
    b.addEventListener('click', () => {
      sellOff(state, i);
      render();
    });
    stock.append(b);
  });
  root.append(stock);

  const go = el('button', 'bell', `Open the stall: day ${state.day + 1}`);
  go.addEventListener('click', () => {
    nextDay(state);
    lastSale = null;
    render();
  });
  root.append(el('div', 'actions'), go);
  app.append(root);
}

function renderOver(): void {
  const root = el('div', 'over');
  root.append(flyCanvas(6, 'fly big'));
  root.append(el('h1', '', state.won ? 'You made it through twelve days!' : `Closed on day ${state.day}`));
  root.append(
    el('p', '', state.won ? 'The market will talk about your stall for years.' : `The rent was ${rentToday(state)} and the takings ${state.takings}. The fly packs up the crate.`),
    el('p', '', `All takings: ${state.totalTakings} · Best sale: ${state.bestSale} · Your best run: ${Math.max(best(), state.totalTakings)}`),
  );
  const again = el('button', 'bell', 'Another day, another market');
  again.addEventListener('click', () => {
    state = newRun(Date.now() >>> 0);
    held = null;
    lastSale = null;
    render();
  });
  root.append(again);
  app.append(root);
}

render();
