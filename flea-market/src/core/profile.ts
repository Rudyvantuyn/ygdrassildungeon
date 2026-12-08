/**
 * What stays between runs: your records, the things and finds you have discovered (the collection), and the stalls
 * you have unlocked. Pure data; the screen keeps it in the browser.
 */
import { ITEM_LIST } from './items';
import { FINDS } from './rules';
import { STALLS, type RunState } from './run';

export interface Profile {
  runs: number;
  wins: number;
  bestDay: number;
  bestTakings: number;
  bestSale: number;
  setsSold: number;
  items: string[];
  finds: string[];
  stalls: string[];
}

export function emptyProfile(): Profile {
  return { runs: 0, wins: 0, bestDay: 0, bestTakings: 0, bestSale: 0, setsSold: 0, items: [], finds: [], stalls: ['mixed'] };
}

/** Reads a stored profile, filling in anything missing or broken. */
export function cleanProfile(raw: unknown): Profile {
  const p = emptyProfile();
  if (!raw || typeof raw !== 'object') return p;
  const r = raw as Partial<Profile>;
  for (const k of ['runs', 'wins', 'bestDay', 'bestTakings', 'bestSale', 'setsSold'] as const) if (Number.isFinite(r[k])) p[k] = Math.max(0, Math.floor(r[k] as number));
  const ids = (list: unknown, known: string[]) => (Array.isArray(list) ? [...new Set(list.filter((x): x is string => typeof x === 'string' && known.includes(x)))] : []);
  p.items = ids(r.items, ITEM_LIST.map((d) => d.id));
  p.finds = ids(r.finds, FINDS.map((f) => f.id));
  p.stalls = [...new Set(['mixed', ...ids(r.stalls, STALLS.map((s) => s.id))])];
  return p;
}

/** Whether a stall's unlock is met by this profile. */
export function stallUnlocked(p: Profile, id: string): boolean {
  if (id === 'mixed') return true;
  if (id === 'granny') return p.bestDay >= 5;
  if (id === 'toyswap') return p.setsSold >= 1;
  if (id === 'junk') return p.bestDay >= 9;
  return false;
}

/** Adds what a run discovered (call any time during a run; safe to repeat). */
export function discover(p: Profile, state: RunState): void {
  for (const it of state.stock) if (!p.items.includes(it.id)) p.items.push(it.id);
  for (const id of state.everFinds) if (!p.finds.includes(id)) p.finds.push(id);
}

/** Records a finished run; returns the stalls it unlocked. */
export function recordRun(p: Profile, state: RunState): string[] {
  discover(p, state);
  p.runs += 1;
  if (state.won) p.wins += 1;
  p.bestDay = Math.max(p.bestDay, state.day);
  p.bestTakings = Math.max(p.bestTakings, state.totalTakings);
  p.bestSale = Math.max(p.bestSale, state.bestSale);
  p.setsSold += state.setsSold;
  const unlocked = STALLS.map((s) => s.id).filter((id) => !p.stalls.includes(id) && stallUnlocked(p, id));
  p.stalls.push(...unlocked);
  return unlocked;
}
