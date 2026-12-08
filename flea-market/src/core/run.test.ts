import { describe, expect, it } from 'vitest';
import { botRun } from './bot';
import { ITEMS, SETS } from './items';
import { CUSTOMERS, FINDS, MAX_FINDS, SPECIALS, scoreShelf, type Item, type SaleContext, type Shelf } from './rules';
import { STALLS, buy, goEndless, haggle, newRun, nextDay, place, rentToday, rummage, sell, sellFind, sellProblem, unplace, useNote } from './run';
import { cleanProfile, emptyProfile, recordRun } from './profile';

let uid = 1;
const it_ = (id: string, ed?: Item['ed']): Item => ({ id, uid: uid++, ed });
const shelfOf = (...ids: (string | null)[]): Shelf => ids.map((id) => (id ? it_(id) : null));
const ctx = (over: Partial<SaleContext> = {}): SaleContext => ({ cols: 4, customer: 'browser', finds: [], index: 0, customers: 3, salesToday: 0, ...over });

describe('scoring a shelf', () => {
  it('adds prices and gives +1 multiplier for each pair of neighbours that share a kind', () => {
    const r = scoreShelf(shelfOf('mug', 'spoons', null, null, 'paperback', null, null, null), ctx());
    expect(r.prices).toBe(3);
    expect(r.mult).toBe(2);
    expect(r.total).toBe(6);
    expect(r.pairs).toEqual([[0, 1]]);
  });

  it('counts neighbours above and below, not across the end of a row', () => {
    expect(scoreShelf(shelfOf(null, null, null, 'mug', 'spoons', null, null, 'vase'), ctx()).pairs).toEqual([[3, 7]]);
  });

  it('doubles for a complete set, and editions, customers, finds and specials change the sale', () => {
    const tea = shelfOf(...SETS.tea.items, null, null, null, null, null);
    const plain = scoreShelf(tea, ctx());
    expect(plain.sets).toEqual(['tea']);
    expect(scoreShelf(tea, ctx({ finds: ['appraiser'] })).mult).toBe(Math.round((plain.mult / 2) * 3 * 10) / 10);
    expect(scoreShelf(tea, ctx({ customer: 'collector' })).prices).toBe(ITEMS.teapot.price * 2 + ITEMS.teacup.price * 2 + ITEMS.saucer.price);
    expect(scoreShelf([it_('mug', 'polished'), null, null, null, null, null, null, null], ctx()).prices).toBe(ITEMS.mug.price + 3);
    expect(scoreShelf([it_('mug', 'signed'), null, null, null, null, null, null, null], ctx()).mult).toBe(3);
    expect(scoreShelf([it_('cables'), null, null, null, null, null, null, null], ctx({ special: 'inspection' })).total).toBe(0);
    expect(scoreShelf(tea, ctx({ haggle: 1.5 })).total).toBeGreaterThan(plain.total);
  });

  it('has a working customer, find and special for every definition', () => {
    const s = shelfOf('teddy', 'marbles', null, null, null, null, null, null);
    for (const c of CUSTOMERS) expect(scoreShelf(s, ctx({ customer: c.id })).total).toBeGreaterThanOrEqual(0);
    for (const f of FINDS) expect(scoreShelf(s, ctx({ finds: [f.id] })).total).toBeGreaterThan(0);
    for (const sp of SPECIALS) expect(scoreShelf(s, ctx({ special: sp.id })).total).toBeGreaterThanOrEqual(0);
  });
});

describe('a day at the market', () => {
  it('starts with a full crate and an empty shelf, and moves items both ways', () => {
    const s = newRun(7);
    expect(s.crate.length).toBe(7);
    expect(sellProblem(s)).toMatch(/shelf/);
    const first = s.crate[0];
    expect(place(s, 0, 2)).toBe(true);
    expect(s.shelf[2]).toBe(first);
    expect(unplace(s, 2)).toBe(true);
    expect(s.crate).toContain(first);
  });

  it('sells the shelf, refills the crate, and rummages a limited number of times', () => {
    const s = newRun(3);
    place(s, 0, 0);
    place(s, 0, 1);
    const sale = sell(s)!;
    expect(sale.total).toBeGreaterThan(0);
    expect(s.served).toBe(1);
    expect(s.crate.length).toBe(7);
    expect(rummage(s, [0, 1])).toBe(true);
    expect(rummage(s, [0])).toBe(true);
    expect(rummage(s, [0])).toBe(false);
  });

  it('closes the day when everything is sold before the last customer (no getting stuck)', () => {
    const s = newRun(9);
    // Sell everything to the first customers: the day must close by itself.
    while (s.phase === 'market' && s.served < s.customers.length) {
      for (let spot = 0; spot < s.shelf.length && s.crate.length; spot++) place(s, 0, spot);
      if (!sell(s)) break;
    }
    expect(s.phase).not.toBe('market');
  });

  it('haggles once per customer: a deal, no deal, or the customer walks and the things go back', () => {
    const outcomes = new Set<string>();
    for (let seed = 1; seed < 60; seed++) {
      const s = newRun(seed);
      place(s, 0, 0);
      const before = s.crate.length;
      const r = haggle(s)!;
      outcomes.add(r);
      if (r === 'walked') {
        expect(s.served).toBe(1);
        expect(s.crate.length).toBeGreaterThanOrEqual(before);
      } else expect(haggle(s)).toBeNull();
    }
    expect(outcomes).toEqual(new Set(['deal', 'noDeal', 'walked']));
  });

  it('runs a morning market with items, finds (at most five) and services on your own things', () => {
    const m = newRun(2);
    m.phase = 'morning';
    m.coins = 100;
    m.offers = [
      { kind: 'item', id: 'teapot', ed: 'signed', cost: 3 },
      { kind: 'find', id: 'horseshoe', cost: 4 },
      { kind: 'service', id: 'polished', cost: 3 },
    ];
    expect(buy(m, 0)).toBe(true);
    expect(m.stock.at(-1)).toMatchObject({ id: 'teapot', ed: 'signed' });
    expect(buy(m, 1)).toBe(true);
    expect(m.finds).toContain('horseshoe');
    expect(buy(m, 2, 0)).toBe(true);
    expect(m.stock[0].ed).toBe('polished');
    m.finds = FINDS.slice(0, MAX_FINDS).map((f) => f.id);
    m.offers.push({ kind: 'find', id: 'thermos', cost: 11 });
    expect(buy(m, 3)).toBe(false);
    expect(sellFind(m, 0)).toBe(true);
    expect(buy(m, 3)).toBe(true);
    expect(nextDay(m)).toBe(true);
    expect(m.day).toBe(2);
  });
});

describe('the deeper layers', () => {
  it('lets growing finds build up, and the tip jar and piggy bank bring coins', () => {
    const s = newRun(4);
    s.finds = ['guestBook', 'tipJar'];
    place(s, 0, 0);
    sell(s);
    expect(s.counters.guestBook).toBe(1);
    place(s, 0, 0);
    expect(scoreShelf(s.shelf, ctx({ finds: ['guestBook'], counters: s.counters })).lines.some((l) => l.text === 'Guest book')).toBe(true);
  });

  it('uses market notes once: an advert brings a customer, a sign doubles a sale, sweet talk makes a sure deal', () => {
    const s = newRun(8);
    s.notes = ['advert', 'saleSign', 'sweetTalk', 'luckyDip'];
    const customers = s.customers.length;
    expect(useNote(s, 0)).toBe('Newspaper advert');
    expect(s.customers.length).toBe(customers + 1);
    place(s, 0, 0);
    const plain = scoreShelf(s.shelf, ctx({ customer: s.customers[0] })).total;
    useNote(s, 0);
    expect(scoreShelf(s.shelf, ctx({ customer: s.customers[0], boost: s.boost })).total).toBe(plain * 2);
    useNote(s, 0);
    expect(haggle(s)).toBe('deal');
    const crate = s.crate.length;
    useNote(s, 0);
    expect(s.crate.length).toBe(crate + 3);
    expect(s.notes).toEqual([]);
  });

  it('starts other stalls with their own stock and find, and goes on past day 12 with rising rent', () => {
    for (const st of STALLS) {
      const s = newRun(1, st.id);
      expect(s.stall).toBe(st.id);
      expect(s.finds).toEqual(st.finds);
    }
    const s = newRun(5);
    s.phase = 'over';
    s.won = true;
    s.day = 12;
    expect(goEndless(s)).toBe(true);
    nextDay(s);
    expect(s.day).toBe(13);
    expect(rentToday(s)).toBeGreaterThan(2800);
  });

  it('keeps a profile across runs and unlocks stalls', () => {
    const p = emptyProfile();
    const s = newRun(3);
    s.day = 6;
    s.setsSold = 1;
    s.phase = 'over';
    const unlocked = recordRun(p, s);
    expect(unlocked.sort()).toEqual(['granny', 'toyswap']);
    expect(p.items.length).toBeGreaterThan(5);
    expect(cleanProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
    expect(cleanProfile({ runs: 'x', stalls: ['nope'] }).stalls).toEqual(['mixed']);
  });
});

describe('balance (computer player)', { timeout: 180_000 }, () => {
  // Measured December 2026 after "too easy": the bot (which hardly haggles and polishes at random) reaches about day
  // 7-8 and rarely wins. A player who haggles, builds sets and picks finds that work together should do better.
  it('the first days are safe, most runs end in the second half, and winning is rare for the bot', () => {
    const results = Array.from({ length: 80 }, (_, i) => botRun(newRun(1000 + i), i + 1));
    const days = results.map((r) => r.day);
    const avg = days.reduce((a, b) => a + b, 0) / days.length;
    const dist = Array.from({ length: 12 }, (_, d) => days.filter((x) => x === d + 1).length);
    console.log(`BOT avg ${avg.toFixed(1)} wins ${results.filter((r) => r.won).length}/80 by day ${dist.join(' ')}`);
    expect(days.filter((d) => d <= 2).length).toBe(0);
    expect(days.filter((d) => d <= 3).length).toBeLessThanOrEqual(8);
    expect(avg).toBeGreaterThan(6.5);
    expect(avg).toBeLessThan(9.5);
    expect(results.filter((r) => r.won).length).toBeLessThanOrEqual(8);
  });
});
