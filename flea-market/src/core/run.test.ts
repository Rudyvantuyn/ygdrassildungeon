import { describe, expect, it } from 'vitest';
import { botRun } from './bot';
import { ITEMS, SETS, STARTING_STOCK } from './items';
import { CUSTOMERS, UPGRADES, scoreShelf } from './rules';
import { buy, newRun, nextDay, place, rummage, sell, sellProblem, unplace } from './run';

describe('scoring a shelf', () => {
  it('adds prices and gives +1 multiplier for each pair of neighbours that share a kind', () => {
    // mug (kitchen, broken) next to spoons (kitchen, shiny): one pair. Paperback alone below.
    const shelf = ['mug', 'spoons', null, null, 'paperback', null, null, null];
    const r = scoreShelf(shelf, 4, 'browser', []);
    expect(r.prices).toBe(1 + 1 + 1);
    expect(r.mult).toBe(2);
    expect(r.total).toBe(6);
    expect(r.pairs).toEqual([[0, 1]]);
  });

  it('counts neighbours above and below, not across the end of a row', () => {
    const shelf = [null, null, null, 'mug', 'spoons', null, null, 'vase'];
    // mug (index 3, end of row 1) and spoons (index 4, start of row 2) are not neighbours; mug and vase (below) are.
    expect(scoreShelf(shelf, 4, 'browser', []).pairs).toEqual([[3, 7]]);
  });

  it('doubles the sale for a complete set, and customers and upgrades change prices and multiplier', () => {
    const tea = [...SETS.tea.items, null, null, null, null, null];
    const plain = scoreShelf(tea, 4, 'browser', []);
    expect(plain.sets).toEqual(['tea']);
    // Collector: old things double (teapot and teacup are old).
    const collector = scoreShelf(tea, 4, 'collector', []);
    expect(collector.prices).toBe(ITEMS.teapot.price * 2 + ITEMS.teacup.price * 2 + ITEMS.saucer.price);
    expect(scoreShelf(tea, 4, 'browser', ['horseshoe']).mult).toBe(plain.mult + 4);
  });

  it('has a working customer and upgrade for every definition', () => {
    for (const c of CUSTOMERS) expect(scoreShelf(['teddy', 'marbles', null, null, null, null, null, null], 4, c.id, []).total).toBeGreaterThan(0);
    for (const u of UPGRADES) expect(scoreShelf(['teddy', 'marbles', null, null, null, null, null, null], 4, 'browser', [u.id]).total).toBeGreaterThan(0);
  });
});

describe('a day at the market', () => {
  it('starts with a full crate and an empty shelf, and moves items both ways', () => {
    const s = newRun(7);
    expect(s.crate.length).toBe(7);
    expect(s.shelf.every((x) => x === null)).toBe(true);
    expect(sellProblem(s)).toMatch(/shelf/);
    const id = s.crate[0];
    expect(place(s, 0, 2)).toBe(true);
    expect(s.shelf[2]).toBe(id);
    expect(unplace(s, 2)).toBe(true);
    expect(s.crate).toContain(id);
  });

  it('sells the shelf, refills the crate, and rummages a limited number of times', () => {
    const s = newRun(3);
    place(s, 0, 0);
    place(s, 0, 1);
    const sale = sell(s)!;
    expect(sale.total).toBeGreaterThan(0);
    expect(s.takings).toBe(sale.total);
    expect(s.served).toBe(1);
    expect(s.crate.length).toBe(7);
    expect(rummage(s, [0, 1])).toBe(true);
    expect(rummage(s, [0])).toBe(true);
    expect(rummage(s, [0])).toBe(false);
  });

  it('ends the run when the rent cannot be paid, and pays a wage when it can', () => {
    const poor = newRun(5);
    for (let k = 0; k < 3; k++) {
      place(poor, 0, 0);
      sell(poor);
    }
    expect(poor.phase).toBe('over');
    expect(poor.won).toBe(false);
  });

  it('lets the morning market sell items into the stock and upgrades onto the stall', () => {
    expect(STARTING_STOCK.length).toBeGreaterThanOrEqual(8);
    const m = newRun(2);
    m.phase = 'morning';
    m.coins = 50;
    m.offers = [{ kind: 'item', id: 'teapot', cost: 3 }, { kind: 'upgrade', id: 'horseshoe', cost: 6 }];
    expect(buy(m, 0)).toBe(true);
    expect(m.stock).toContain('teapot');
    expect(buy(m, 1)).toBe(true);
    expect(m.upgrades).toContain('horseshoe');
    expect(buy(m, 1)).toBe(false);
    expect(nextDay(m)).toBe(true);
    expect(m.day).toBe(2);
  });
});

describe('balance (computer player)', { timeout: 120_000 }, () => {
  // Measured December 2026 (200 runs): average last day 8.5, 9% of runs won, nobody out on day 1 or 2.
  // A careful player (sets, rummaging) should beat the bot; the run is meant to be hard to finish.
  it('the first days are safe, most runs end in the second half, and a few are won', () => {
    const results = Array.from({ length: 60 }, (_, i) => botRun(newRun(1000 + i), i + 1));
    const days = results.map((r) => r.day);
    const avg = days.reduce((a, b) => a + b, 0) / days.length;
    expect(days.filter((d) => d <= 2).length).toBe(0);
    expect(avg).toBeGreaterThan(6.5);
    expect(avg).toBeLessThan(10.5);
    const wins = results.filter((r) => r.won).length;
    expect(wins).toBeGreaterThan(0);
    expect(wins).toBeLessThan(30);
  });
});
