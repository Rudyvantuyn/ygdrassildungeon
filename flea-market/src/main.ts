/**
 * Flea Market: the screen. One page that works upright and sideways, with taps or clicks.
 * Tap an item in your crate, then a spot on the shelf. Tap a shelf item to move it, tap it again to take it back.
 */
import '@fontsource/pixelify-sans/latin-400.css';
import '@fontsource/pixelify-sans/latin-700.css';
import './style.css';
import { ITEMS, KIND_NAMES, SETS, type Kind } from './core/items';
import { CUSTOMER_BY_ID, EDITIONS, FINDS, FIND_BY_ID, FIND_COST, MAX_FINDS, NOTE_BY_ID, SPECIAL_BY_ID, dealChance, type Item, type SaleResult } from './core/rules';
import { ITEM_LIST } from './core/items';
import { cleanProfile, discover, recordRun, type Profile } from './core/profile';
import {
  DAYS,
  STALLS,
  buy,
  goEndless,
  noteSlots,
  useNote,
  buyProblem,
  currentCustomer,
  haggle,
  haggleProblem,
  move,
  newRun,
  nextDay,
  place,
  preview,
  rentToday,
  rummage,
  sell,
  sellFind,
  sellOff,
  sellProblem,
  size,
  unplace,
  wage,
  type RunState,
} from './core/run';
import { flyCanvas } from './ui/fly';
import { sound } from './ui/sound';

const app = document.getElementById('app')!;
const PROFILE_KEY = 'flea-profile';

function loadProfile(): Profile {
  try {
    return cleanProfile(JSON.parse(localStorage.getItem(PROFILE_KEY) ?? 'null'));
  } catch {
    return cleanProfile(null);
  }
}

function saveProfile(): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // no storage: the profile lasts as long as the page
  }
}

const profile = loadProfile();
let state: RunState = newRun(Date.now() >>> 0);
/** Which screen: the start (stall choice), the collection, or the run itself. */
let screen: 'start' | 'collection' | 'run' = profile.runs ? 'start' : 'run';
/** The run's result has been recorded in the profile. */
let recorded = false;
let unlockedNow: string[] = [];
/** The crate item picked up (index), or the shelf item picked up (spot + 100). */
let held: number | null = null;
let rummaging = false;
let marked = new Set<number>();
let flySays = '';
/** Busy with the sale animation: taps only speed it up. */
let animating = false;
let skip = false;
/** The day whose special has been announced. */
let announced = 0;
/** Morning: a service waiting for the item to work on, or selling things back. */
let morningMode: { kind: 'service'; offer: number } | { kind: 'sellBack' } | null = null;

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

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, skip ? 0 : ms));

/** A run that ended: record it once (records, collection, unlocks). */
function finishRun(): void {
  if (recorded) return;
  recorded = true;
  unlockedNow = recordRun(profile, state);
  saveProfile();
}

function startRun(stallId: string): void {
  state = newRun(Date.now() >>> 0, stallId);
  held = null;
  flySays = '';
  announced = 0;
  recorded = false;
  unlockedNow = [];
  screen = 'run';
  render();
}

/** One item as a tile: colour bands per kind, name, price, set and edition. (Photos come later.) */
function itemTile(it: Item | { id: string; ed?: Item['ed'] }): HTMLElement {
  const d = ITEMS[it.id];
  const t = el('div', `item${it.ed ? ` ed-${it.ed}` : ''}`);
  const band = el('div', 'kinds');
  for (const k of d.kinds) {
    const s = el('span', 'kind');
    s.style.background = KIND_COLORS[k];
    band.append(s);
  }
  const price = d.price + (it.ed === 'polished' ? 3 : 0);
  t.append(band, el('div', 'name', d.name), el('div', 'price', `${price}`));
  if (d.set) t.append(el('div', 'set', SETS[d.set].name));
  if (it.ed) t.append(el('div', 'edition', EDITIONS[it.ed].name));
  t.title = `${d.name}: ${d.kinds.map((k) => KIND_NAMES[k]).join(', ')}${d.set ? ` · part of the ${SETS[d.set].name}` : ''}${it.ed ? ` · ${EDITIONS[it.ed].name}: ${EDITIONS[it.ed].text}` : ''}`;
  return t;
}

function flyLine(): string {
  if (flySays) return flySays;
  const problem = sellProblem(state);
  if (problem && state.shelf.some(Boolean)) return problem;
  const placed = state.shelf.filter(Boolean).length;
  if (state.day === 1 && state.served === 0 && placed === 0) return 'Morning, boss! Tap something in the crate, then a spot on the shelf.';
  if (state.day === 1 && state.served === 0 && placed === 1) return 'Same kind side by side sells better. Look at the coloured bands!';
  if (state.day === 1 && state.served === 0) return 'Happy with it? Ring the bell. Feeling lucky? Haggle first!';
  if (state.day === 1 && state.served === 1) return 'The crate refilled. Keep something good for the last customer.';
  if (state.takings >= rentToday(state)) return 'Rent is covered. Everything else is a bonus!';
  return `${rentToday(state) - state.takings} more to make the rent.`;
}

function render(): void {
  app.replaceChildren();
  if (screen === 'start') return renderStart();
  if (screen === 'collection') return renderCollection();
  if (state.phase === 'over') return renderOver();
  if (state.phase === 'morning') return renderMorning();
  renderMarket();
}

function topBar(): HTMLElement {
  const bar = el('div', 'top');
  const logo = el('div', 'logo');
  logo.append(flyCanvas(2, 'fly small'), el('span', '', 'Flea Market'));
  const stats = el('div', 'stats');
  stats.append(el('span', '', state.day > DAYS ? `Day ${state.day} (endless)` : `Day ${state.day}/${DAYS}`), el('span', 'coins', `${state.coins} coins`));
  const mute = el('button', 'mute', sound.muted ? 'Sound off' : 'Sound on');
  mute.addEventListener('click', () => {
    sound.toggle();
    render();
  });
  stats.append(mute);
  bar.append(logo, stats);
  return bar;
}

function rentBar(): HTMLElement {
  const rent = rentToday(state);
  const box = el('div', `rentbar${state.takings >= rent ? ' paid' : ''}`);
  const fill = el('div', 'fill');
  fill.style.width = `${Math.min(100, (state.takings / rent) * 100)}%`;
  box.append(fill, el('div', 'label', `Takings ${state.takings} / rent ${rent}`));
  return box;
}

function findsRow(): HTMLElement {
  const row = el('div', 'finds');
  for (let i = 0; i < MAX_FINDS; i++) {
    const id = state.finds[i];
    const f = id ? FIND_BY_ID[id] : null;
    const grown = f?.grows ? ` ${f.grows(state.counters[f.id] ?? 0)}` : '';
    const chip = el('div', `find${f ? ` r-${f.rarity}` : ' empty'}`, f ? `${f.name}${grown}` : '');
    if (f) chip.title = f.text;
    row.append(chip);
  }
  return row;
}

function renderMarket(): void {
  // A special day is announced before the first customer.
  if (state.special && announced !== state.day) return renderSpecial();
  const sz = size(state);
  const root = el('div', 'market');
  root.append(topBar(), rentBar());
  if (state.finds.length) root.append(findsRow());
  if (state.notes.length) {
    const notes = el('div', 'notes');
    state.notes.forEach((id, i) => {
      const n = NOTE_BY_ID[id];
      const b = el('button', 'note', `${n.name}`);
      b.title = n.text;
      b.addEventListener('click', () => {
        if (animating) return;
        const used = useNote(state, i);
        if (used) {
          sound.deal();
          flySays = `${used}: ${n.text}`;
        } else {
          sound.nope();
          flySays = `Not now: ${n.text.toLowerCase()}`;
        }
        render();
      });
      notes.append(b);
    });
    root.append(notes);
  }

  const cust = CUSTOMER_BY_ID[currentCustomer(state)];
  const c = el('div', 'customer');
  c.append(el('div', 'who', cust.name), el('div', 'wish', cust.wish), el('div', 'queue', `Customer ${state.served + 1} of ${state.customers.length}`));
  if (state.special) c.append(el('div', 'today', `${SPECIAL_BY_ID[state.special].name}: ${SPECIAL_BY_ID[state.special].text}`));
  root.append(c);

  const fly = el('div', 'flybox');
  fly.append(flyCanvas(3, 'fly'), el('div', 'bubble', flyLine()));
  root.append(fly);

  const sale = preview(state);
  const paired = new Set(sale.pairs.flat());
  const shelf = el('div', 'shelf');
  shelf.style.gridTemplateColumns = `repeat(${sz.cols}, 1fr)`;
  state.shelf.forEach((it, spot) => {
    const cell = el('button', `spot${held === spot + 100 ? ' held' : ''}${it && paired.has(spot) ? ' paired' : ''}`);
    cell.dataset.spot = String(spot);
    if (it) cell.append(itemTile(it));
    cell.addEventListener('click', () => tapSpot(spot));
    shelf.append(cell);
  });
  root.append(shelf);

  const pv = el('div', 'preview');
  const any = state.shelf.some(Boolean);
  const big = el('div', 'sum', any ? `${sale.prices} × ${sale.mult} = ${sale.total}` : 'Put things on the shelf');
  pv.append(big);
  if (any && sale.lines.length > 1) pv.append(el('div', 'lines', sale.lines.slice(1).map((l) => `${l.text} ${l.effect}`).join(' · ')));
  root.append(pv);

  const crate = el('div', 'crate');
  state.crate.forEach((it, i) => {
    const b = el('button', `slot${held === i ? ' held' : ''}${marked.has(i) ? ' marked' : ''}`);
    b.append(itemTile(it));
    b.addEventListener('click', () => tapCrate(i));
    crate.append(b);
  });
  root.append(el('div', 'label', `Your crate (${state.pile.length} more in stock today)`), crate);

  const actions = el('div', 'actions');
  const rum = el('button', `rummage${rummaging ? ' on' : ''}`, rummaging ? (marked.size ? `Swap ${marked.size}` : 'Cancel') : `Rummage (${state.rummagesLeft})`);
  rum.disabled = !rummaging && state.rummagesLeft <= 0;
  rum.addEventListener('click', doRummage);
  const hp = haggleProblem(state);
  const hag = el('button', 'haggle', state.haggle === 1.5 ? 'Deal! ×1.5' : state.haggle === 1 ? 'No deal' : `Haggle (${Math.round(dealChance(state.finds, currentCustomer(state)) * 100)}%)`);
  hag.disabled = !!hp || rummaging;
  hag.title = hp ?? 'Try for a better price: a deal pays ×1.5, but the customer may walk off.';
  hag.addEventListener('click', doHaggle);
  const problem = sellProblem(state);
  const bell = el('button', 'bell', 'Ring the bell');
  bell.disabled = !!problem || rummaging;
  bell.title = problem ?? 'The customer buys everything on the shelf';
  bell.addEventListener('click', () => void doSell());
  actions.append(rum, hag, bell);
  root.append(actions);
  app.append(root);
}

function renderSpecial(): void {
  const sp = SPECIAL_BY_ID[state.special!];
  const root = el('div', 'over special');
  root.append(flyCanvas(6, 'fly big'), el('h1', '', `Day ${state.day}: ${sp.name}`), el('p', '', sp.text), el('p', '', `Rent today: ${rentToday(state)}. Customers: ${state.customers.length}.`));
  const go = el('button', 'bell', 'Open the stall');
  go.addEventListener('click', () => {
    announced = state.day;
    render();
  });
  root.append(go);
  app.append(root);
}

function tapCrate(i: number): void {
  if (animating) return;
  flySays = '';
  if (rummaging) {
    if (marked.has(i)) marked.delete(i);
    else marked.add(i);
    sound.pick();
  } else {
    held = held === i ? null : i;
    sound.pick();
  }
  render();
}

function tapSpot(spot: number): void {
  if (animating) return;
  flySays = '';
  const before = preview(state).pairs.length;
  if (held !== null && held < 100) {
    place(state, held, spot);
    held = null;
  } else if (held !== null && held >= 100) {
    if (held - 100 === spot) unplace(state, spot);
    else move(state, held - 100, spot);
    held = null;
  } else if (state.shelf[spot]) {
    held = spot + 100;
    sound.pick();
    return render();
  }
  if (preview(state).pairs.length > before) sound.pair();
  else sound.place();
  render();
}

function doRummage(): void {
  if (animating) return;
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

async function doHaggle(): Promise<void> {
  if (animating || haggleProblem(state)) return;
  animating = true;
  skip = false;
  flySays = 'Let me have a word with them…';
  render();
  sound.drumroll();
  await wait(650);
  const who = CUSTOMER_BY_ID[currentCustomer(state)].name;
  const r = haggle(state);
  animating = false;
  if (r === 'deal') {
    sound.deal();
    flySays = `Deal! The ${who.toLowerCase()} pays half again on top.`;
  } else if (r === 'noDeal') {
    sound.shrug();
    flySays = `"Take it or leave it." The ${who.toLowerCase()} won't budge.`;
  } else {
    sound.walk();
    flySays = `Oh no, the ${who.toLowerCase()} walked off! The things are back in your crate.`;
  }
  if (state.phase === 'over') finishRun();
  render();
}

/** Counts the sale out on the shelf: each price pops, then the multiplier lines, then the total. */
async function doSell(): Promise<void> {
  if (animating || sellProblem(state)) return;
  const sale: SaleResult = preview(state);
  const rentBefore = state.takings >= rentToday(state);
  animating = true;
  skip = false;
  const root = app.querySelector('.market') as HTMLElement;
  root.addEventListener('click', () => (skip = true), { once: true });
  const sum = root.querySelector('.preview .sum') as HTMLElement;
  const lines = root.querySelector('.preview .lines');
  lines?.remove();
  const listing = el('div', 'lines counting');
  root.querySelector('.preview')!.append(listing);

  let prices = 0;
  let step = 0;
  for (let spot = 0; spot < sale.each.length; spot++) {
    const p = sale.each[spot];
    if (p === null) continue;
    prices += p;
    const cell = root.querySelector(`.spot[data-spot="${spot}"]`) as HTMLElement | null;
    cell?.classList.add('pop');
    if (cell) {
      const f = el('div', 'float', `+${p}`);
      cell.append(f);
    }
    sum.textContent = `${prices}`;
    sound.coin(step++);
    await wait(150);
  }
  let k = 0;
  for (const l of sale.lines.slice(1)) {
    const span = el('span', 'line', `${l.text} ${l.effect}`);
    listing.append(span);
    sum.textContent = `${sale.prices} × …`;
    sound.mult(k++);
    await wait(260);
  }
  sum.textContent = `${sale.prices} × ${sale.mult}`;
  await wait(250);
  // The total counts up.
  const big = sale.total >= rentToday(state) * 0.6;
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    sum.textContent = `${Math.round((sale.total * i) / steps)}`;
    await wait(28);
  }
  sum.classList.add('done');
  if (big) {
    sound.big();
    root.classList.add('shake');
  } else sound.total();
  await wait(big ? 700 : 450);

  sell(state);
  animating = false;
  held = null;
  const rentNow = state.phase !== 'over' && state.takings >= rentToday(state);
  flySays =
    state.phase === 'morning'
      ? ''
      : !rentBefore && rentNow
        ? `Sold for ${sale.total}! That's the rent covered!`
        : sale.sets.length
          ? `A full ${SETS[sale.sets[0]].name.toLowerCase()}! Sold for ${sale.total}!`
          : sale.total >= 100
            ? `Ka-ching! ${sale.total}!`
            : `Sold for ${sale.total}.`;
  if (state.phase === 'over') finishRun();
  render();
}

function renderMorning(): void {
  const root = el('div', 'morning');
  root.append(topBar());
  const fly = el('div', 'flybox');
  const say =
    morningMode?.kind === 'service'
      ? `Which of your things should be ${state.offers[morningMode.offer].id}? Tap it below.`
      : morningMode?.kind === 'sellBack'
        ? 'Tap things to sell them back for 1 coin each. A smaller stock draws your best things more often.'
        : `Rent paid! You earned ${wage(state)} coins yesterday. Spend them, then open the stall.`;
  fly.append(flyCanvas(3, 'fly'), el('div', 'bubble', say));
  root.append(fly);

  root.append(el('h2', '', 'The morning market'));
  const offers = el('div', 'offers');
  state.offers.forEach((o, i) => {
    const b = el('button', `offer${o.sold ? ' sold' : ''}`);
    if (o.kind === 'item') b.append(itemTile({ id: o.id, ed: o.ed }));
    else if (o.kind === 'find') {
      const f = FIND_BY_ID[o.id];
      const t = el('div', `upgrade r-${f.rarity}`);
      t.append(el('div', 'name', f.name), el('div', 'text', f.text), el('div', 'rarity', f.rarity));
      b.append(t);
    } else if (o.kind === 'note') {
      const n = NOTE_BY_ID[o.id];
      const t = el('div', 'upgrade note-offer');
      t.append(el('div', 'name', n.name), el('div', 'text', n.text), el('div', 'rarity', 'Market note: use once'));
      b.append(t);
    } else {
      const t = el('div', 'upgrade service');
      const ed = EDITIONS[o.id as keyof typeof EDITIONS];
      t.append(el('div', 'name', `${ed.name} service`), el('div', 'text', `Make one of your things ${ed.name.toLowerCase()}: ${ed.text}.`));
      b.append(t);
    }
    const problem = buyProblem(state, i);
    b.append(el('div', 'cost', o.sold ? 'Bought' : `${o.cost} coins`));
    b.disabled = !!o.sold || (!!problem && !problem.startsWith('Your stall') && !problem.startsWith('You can hold'));
    if (problem) b.title = problem;
    b.addEventListener('click', () => {
      if (problem) {
        sound.nope();
        flySays = problem;
        return render();
      }
      if (o.kind === 'service') {
        morningMode = { kind: 'service', offer: i };
        return render();
      }
      buy(state, i);
      discover(profile, state);
      saveProfile();
      sound.buy();
      render();
    });
    offers.append(b);
  });
  root.append(offers);

  if (state.notes.length) root.append(el('div', 'hint', `Notes in your pocket (${state.notes.length}/${noteSlots(state)}): ${state.notes.map((id) => NOTE_BY_ID[id].name).join(', ')}. Use them at the market.`));
  root.append(el('h3', '', `Your stall (${state.finds.length}/${MAX_FINDS} finds)`));
  const owned = el('div', 'owned');
  state.finds.forEach((id, i) => {
    const f = FIND_BY_ID[id];
    const grown = f.grows ? ` ${f.grows(state.counters[f.id] ?? 0)}` : '';
    const chip = el('button', `find r-${f.rarity}`, `${f.name}${grown} · sell for ${Math.floor(FIND_COST[f.rarity] / 2)}`);
    chip.title = f.text;
    chip.addEventListener('click', () => {
      sellFind(state, i);
      sound.buy();
      render();
    });
    owned.append(chip);
  });
  if (!state.finds.length) owned.append(el('span', 'hint', 'No finds yet. They change the rules in your favour.'));
  root.append(owned);

  const head = el('div', 'stockhead');
  head.append(el('h3', '', `Your stock (${state.stock.length})`));
  const sb = el('button', `small${morningMode?.kind === 'sellBack' ? ' on' : ''}`, morningMode?.kind === 'sellBack' ? 'Done' : 'Sell things back');
  sb.addEventListener('click', () => {
    morningMode = morningMode?.kind === 'sellBack' ? null : { kind: 'sellBack' };
    render();
  });
  head.append(sb);
  root.append(head);
  const stock = el('div', `stock${morningMode ? ' choosing' : ''}`);
  state.stock.forEach((it, i) => {
    const b = el('button', 'slot');
    b.append(itemTile(it));
    b.disabled = morningMode?.kind === 'service' && !!it.ed;
    b.addEventListener('click', () => {
      if (morningMode?.kind === 'service') {
        if (buy(state, morningMode.offer, i)) sound.buy();
        morningMode = null;
      } else if (morningMode?.kind === 'sellBack') {
        if (sellOff(state, i)) sound.buy();
        else sound.nope();
      }
      render();
    });
    stock.append(b);
  });
  root.append(stock);

  const go = el('button', 'bell', `Open the stall: day ${state.day + 1}`);
  go.addEventListener('click', () => {
    nextDay(state);
    morningMode = null;
    flySays = '';
    render();
  });
  root.append(go);
  app.append(root);
}

function renderOver(): void {
  finishRun();
  const root = el('div', 'over');
  root.append(flyCanvas(6, 'fly big'));
  const title = state.won && !state.endless ? 'Twelve days, and the stall still stands!' : state.endless ? `Day ${state.day}: the rent finally won` : `Closed on day ${state.day}`;
  root.append(el('h1', '', title));
  root.append(
    el('p', '', state.won && !state.endless ? 'The whole market talks about your stall. Keep going, and see how far you get?' : `The rent was ${rentToday(state)} and the takings ${state.takings}. The fly packs up the crate.`),
    el('p', '', `All takings: ${state.totalTakings} · Best sale: ${state.bestSale}`),
    el('p', 'records', `Your records: best day ${profile.bestDay} · best sale ${profile.bestSale} · ${profile.wins} win${profile.wins === 1 ? '' : 's'} in ${profile.runs} run${profile.runs === 1 ? '' : 's'}`),
  );
  for (const id of unlockedNow) {
    const st = STALLS.find((x) => x.id === id)!;
    root.append(el('p', 'unlock', `New stall unlocked: ${st.name}! ${st.text}`));
  }
  if (state.won && !state.endless) {
    const on = el('button', 'bell', 'Keep going: endless market');
    on.addEventListener('click', () => {
      goEndless(state);
      render();
    });
    root.append(on);
  }
  const again = el('button', state.won && !state.endless ? 'rummage' : 'bell', 'Another run, same stall');
  again.addEventListener('click', () => startRun(state.stall));
  const choose = el('button', 'rummage', 'Choose a stall');
  choose.addEventListener('click', () => {
    screen = 'start';
    render();
  });
  const row = el('div', 'actions');
  row.append(again, choose);
  root.append(row);
  app.append(root);
}

function renderStart(): void {
  const root = el('div', 'over start');
  root.append(flyCanvas(7, 'fly big'), el('h1', '', 'Flea Market'), el('p', '', 'Twelve days. Rising rent. One stall full of odds and ends.'));
  if (profile.runs) root.append(el('p', 'records', `Best day ${profile.bestDay} · best sale ${profile.bestSale} · ${profile.wins} win${profile.wins === 1 ? '' : 's'} in ${profile.runs} run${profile.runs === 1 ? '' : 's'}`));
  root.append(el('h2', '', 'Choose your stall'));
  const list = el('div', 'stalls');
  for (const st of STALLS) {
    const open = profile.stalls.includes(st.id);
    const b = el('button', `stallpick${open ? '' : ' locked'}`);
    b.append(el('div', 'name', open ? st.name : 'Locked'), el('div', 'text', open ? st.text : st.unlock ?? ''));
    b.disabled = !open;
    b.addEventListener('click', () => startRun(st.id));
    list.append(b);
  }
  root.append(list);
  const col = el('button', 'rummage', `Collection (${profile.items.length}/${ITEM_LIST.length} things, ${profile.finds.length}/${FINDS.length} finds)`);
  col.addEventListener('click', () => {
    screen = 'collection';
    render();
  });
  root.append(col);
  app.append(root);
}

function renderCollection(): void {
  const root = el('div', 'morning collection');
  const back = el('button', 'rummage', 'Back');
  back.addEventListener('click', () => {
    screen = 'start';
    render();
  });
  root.append(el('h2', '', `Things (${profile.items.length}/${ITEM_LIST.length})`));
  const things = el('div', 'stock');
  for (const d of ITEM_LIST) {
    const known = profile.items.includes(d.id);
    const slot = el('div', 'slot');
    slot.append(known ? itemTile({ id: d.id }) : el('div', 'item unknown', '?'));
    things.append(slot);
  }
  root.append(things, el('h2', '', `Finds (${profile.finds.length}/${FINDS.length})`));
  const finds = el('div', 'offers');
  for (const f of FINDS) {
    const known = profile.finds.includes(f.id);
    const t = el('div', `upgrade${known ? ` r-${f.rarity}` : ' unknown'}`);
    t.append(el('div', 'name', known ? f.name : '???'), el('div', 'text', known ? f.text : `A ${f.rarity} find you have not had yet.`));
    finds.append(t);
  }
  root.append(finds, back);
  app.append(root);
}

render();
