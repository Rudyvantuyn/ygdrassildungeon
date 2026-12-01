import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { chooseCommands } from './autoplay';
import { MAX_ROSTER, NAME_MAX_LENGTH, dismissMember, moveToParty, moveToReserve, oathCost, registerMember, rosterSize, shiftMember, toggleRow } from './guild';
import { NOTE_MAX_LENGTH, emptyChart, eraseCell, setMark, setNote, setTerrain, terrainAt } from './chart';
import { Combat, GOLD_RATE, PROWLER_FLEE_CHANCE, XP_RATE, type Command } from './combat';
import { ENEMIES } from './data/enemies';
import { startFloorFor, startFloors } from './data/chapters';
import { claimShare, createExpedition, validMember } from './expedition';
import { FIRST_PROWLER_FLOOR, FLOORS } from './data/floors';
import { SKILLS } from './data/skills';
import { CLASSES } from './data/classes';
import { DX, DY, isPassable, parseFloor, relCell, tileAt, turnDir } from './dungeon';
import { Game, SaveVersionError, type GameState } from './game';
import { buyEquipment, buyItem, equipmentForSale, innCost, netPrice, restAtInn } from './town';
import { moveProwlers, nextStep, prowlerCanEnter } from './prowlers';
import { createStartingParty, grantXp, memberStats, xpForLevel } from './party';
import { Rng } from './rng';
import { makeInventory } from './data/items';
import type { ItemId } from './types';

function reachable(map: ReturnType<typeof parseFloor>): Set<string> {
  const seen = new Set<string>([`${map.start.x},${map.start.y}`]);
  const queue = [map.start];
  while (queue.length) {
    const { x, y } = queue.shift()!;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d];
      const ny = y + DY[d];
      const key = `${nx},${ny}`;
      if (!seen.has(key) && isPassable(map, nx, ny)) {
        seen.add(key);
        queue.push({ x: nx, y: ny, dir: 0 });
      }
    }
  }
  return seen;
}

describe('floor data', () => {
  // Chapters I and II: every floor stands on its own (entrance, stairs down). Chapter III is checked as a whole below.
  FLOORS.slice(0, 10).forEach((def, index) => {
    it(`${def.name} is valid and fully reachable`, () => {
      const map = parseFloor(def);
      const reach = reachable(map);
      for (let y = 0; y < map.height; y++) {
        for (let x = 0; x < map.width; x++) {
          const tile = tileAt(map, x, y);
          const edge = x === 0 || y === 0 || x === map.width - 1 || y === map.height - 1;
          if (edge) expect(tile, `border at ${x},${y}`).toBe('wall');
          if (tile === 'chest') {
            // Chests block the way, so they must be reachable from a cell next to them...
            const besides = [0, 1, 2, 3].some((d) => reach.has(`${x + DX[d]},${y + DY[d]}`));
            expect(besides, `chest at ${x},${y} can be opened`).toBe(true);
          } else if (tile !== 'wall') {
            // ...and must never be the only way through.
            expect(reach.has(`${x},${y}`), `${tile} at ${x},${y} reachable`).toBe(true);
          }
        }
      }
      const isLast = index === FLOORS.length - 1;
      expect(map.tiles.includes('stairs')).toBe(!isLast);
      void index;
      expect(map.tiles.includes('boss')).toBe(!!def.boss);
      expect(map.chests.length).toBe(def.chests.length);
      for (const group of def.encounters) for (const id of group.enemies) expect(ENEMIES[id], id).toBeDefined();
      for (const id of def.boss ?? []) expect(ENEMIES[id], id).toBeDefined();
    });
  });

  it('every class skill exists', () => {
    for (const c of Object.values(CLASSES)) for (const s of c.skills) expect(SKILLS[s.skill]).toBeDefined();
  });
});

describe('dungeon movement', () => {
  it('turns wrap around', () => {
    expect(turnDir(0, -1)).toBe(3);
    expect(turnDir(3, 1)).toBe(0);
  });

  it('relCell respects facing', () => {
    expect(relCell(5, 5, 1, 1, 0)).toEqual({ x: 6, y: 5 }); // east, forward
    expect(relCell(5, 5, 1, 0, 1)).toEqual({ x: 5, y: 6 }); // east, right = south
    expect(relCell(5, 5, 0, 2, -1)).toEqual({ x: 4, y: 3 }); // north
  });

  it('walks, bumps into walls and maps the floor', () => {
    const game = Game.newGame(1);
    game.state.encounterAt = 999;
    const { x, y } = game.state;
    expect(game.state.dir).toBe(1);
    expect(game.step(1, 0).map((e) => e.type)).toEqual(['moved']);
    expect(game.state.x).toBe(x + 1);
    game.turn(-1); // face north: wall
    expect(game.step(1, 0)).toEqual([{ type: 'bump' }]);
    expect(game.isExplored(x + 1, y)).toBe(true);
    expect(game.isExplored(x + 1, y - 1)).toBe(true);
    expect(game.isExplored(10, 10)).toBe(false);
  });

  it('triggers a random encounter when the danger counter fills up', () => {
    const game = Game.newGame(7);
    game.state.encounterAt = 1;
    const events = game.step(1, 0);
    const encounter = events.find((e) => e.type === 'encounter');
    expect(encounter).toBeDefined();
  });

  it('opens a chest only once', () => {
    const game = Game.newGame(3);
    const chest = game.map.chests[0];
    game.state.x = chest.x - 1;
    game.state.y = chest.y;
    game.state.dir = 1;
    const before = game.state.inventory.spiritDew;
    // Walking into it doesn't work: it's an object you open.
    expect(game.step(1, 0)).toEqual([{ type: 'chestAhead', opened: false }]);
    expect(game.state.x).toBe(chest.x - 1);
    expect(game.interact().type).toBe('chest');
    expect(game.state.inventory.spiritDew).toBe(before + 2);
    expect(game.interact().type).toBe('emptyChest');
    // Once it is empty, the party can step over it.
    expect(game.step(1, 0)).toEqual([{ type: 'moved' }]);
    expect(game.state.x).toBe(chest.x);
  });

  it('descends the stairs to the next floor', () => {
    const game = Game.newGame(3);
    const i = game.map.tiles.indexOf('stairs');
    game.state.x = i % game.map.width;
    game.state.y = Math.floor(i / game.map.width);
    game.descend();
    expect(game.state.floor).toBe(1);
    expect(game.state.x).toBe(game.map.start.x);
  });

  it('survives a save/load round trip', () => {
    const game = Game.newGame(42);
    game.state.encounterAt = 999;
    game.step(1, 0);
    const copy = Game.load(game.serialize());
    expect(copy.state).toEqual(game.state);
  });
});

describe('party', () => {
  it('levels up and gains stats', () => {
    const [bram] = createStartingParty();
    const before = memberStats(bram);
    expect(grantXp(bram, xpForLevel(3))).toBe(2);
    expect(bram.level).toBe(3);
    expect(memberStats(bram).hp).toBeGreaterThan(before.hp);
    expect(bram.hp).toBe(memberStats(bram).hp);
  });
});

describe('combat', () => {
  const inventory = (): Record<ItemId, number> => (makeInventory({ sapTonic: 2, spiritDew: 0, kindlingMoss: 0, homingFeather: 0 }));
  const attackAll = (combat: Combat): Command[] => combat.party.map(() => ({ kind: 'attack', target: 0 }));

  it('a fresh party beats two slimes', () => {
    const party = createStartingParty();
    const combat = new Combat(party, ['bogling', 'bogling'], inventory(), new Rng(5));
    expect(combat.enemies.map((e) => e.name)).toEqual(['Bogling A', 'Bogling B']);
    for (let round = 0; round < 20 && !combat.outcome; round++) combat.resolveRound(attackAll(combat));
    expect(combat.outcome).toBe('victory');
    expect(combat.rewards!.xp).toBe(Math.round(ENEMIES.bogling.xp * 2 * XP_RATE));
    expect(party.every((m) => m.xp === combat.rewards!.xp)).toBe(true);
  });

  it('weakness boosts elemental damage', () => {
    const run = (skill: 'emberRune' | 'frostRune') => {
      const party = createStartingParty();
      const combat = new Combat(party, ['bogling'], inventory(), new Rng(11));
      combat.enemies[0].hp = combat.enemies[0].maxHp = 9999;
      const commands: (Command | null)[] = [null, null, null, { kind: 'skill', skill, target: 0 }];
      const events = combat.resolveRound(commands);
      const hit = events.find((e) => e.type === 'damage' && e.side === 'enemy');
      return hit && hit.type === 'damage' ? hit : null;
    };
    const fire = run('emberRune')!;
    const ice = run('frostRune')!;
    expect(fire.weak).toBe(true);
    expect(ice.weak).toBe(false);
    expect(fire.amount).toBeGreaterThan(ice.amount);
  });

  it('spends SP and heals with skills and items', () => {
    const party = createStartingParty();
    const inv = inventory();
    const combat = new Combat(party, ['bogling'], inv, new Rng(2));
    combat.enemies[0].hp = combat.enemies[0].maxHp = 9999;
    party[0].hp = 10;
    party[1].hp = 10;
    const wren = party[2];
    const spBefore = wren.sp;
    combat.resolveRound([null, { kind: 'item', item: 'sapTonic', target: 1 }, { kind: 'skill', skill: 'mend', target: 0 }, null]);
    expect(wren.sp).toBe(spBefore - SKILLS.mend.sp);
    expect(inv.sapTonic).toBe(1);
    expect(party[0].hp).toBeGreaterThan(10);
  });

  it('defending halves damage taken', () => {
    const avgDamage = (defend: boolean) => {
      let total = 0;
      for (let seed = 1; seed <= 40; seed++) {
        const party = createStartingParty();
        const combat = new Combat(party, ['briarGnawer'], inventory(), new Rng(seed));
        combat.enemies[0].def = { ...combat.enemies[0].def, skills: [] };
        for (const m of party.slice(1)) m.hp = 0; // only Bram can be hit
        const events = combat.resolveRound([defend ? { kind: 'defend' } : null, null, null, null]);
        for (const e of events) if (e.type === 'damage' && e.side === 'party') total += e.amount;
      }
      return total;
    };
    expect(avgDamage(true)).toBeLessThan(avgDamage(false) * 0.65);
  });

  it('cannot flee from a boss', () => {
    const party = createStartingParty();
    const combat = new Combat(party, ['blightedElder'], inventory(), new Rng(1), { boss: true });
    combat.resolveRound(party.map(() => ({ kind: 'flee' })));
    expect(combat.outcome).not.toBe('fled');
  });

  it('a party that does nothing is eventually defeated', () => {
    const party = createStartingParty();
    const combat = new Combat(party, ['blightedElder'], inventory(), new Rng(9), { boss: true });
    for (let round = 0; round < 100 && !combat.outcome; round++) combat.resolveRound(party.map(() => ({ kind: 'defend' })));
    expect(combat.outcome).toBe('defeat');
  });

  const beatBoss = (game: Game) => {
    const combat = game.startBossCombat();
    combat.enemies[0].hp = 1;
    for (let r = 0; r < 5 && !combat.outcome; r++) combat.resolveRound(attackAll(combat));
    expect(combat.outcome).toBe('victory');
    game.finishCombat(combat);
  };

  it('beating the Elder pays out and opens the way down, but the game goes on', () => {
    const game = Game.newGame(1);
    game.enterFloor(2, true);
    const goldBefore = game.state.gold;
    beatBoss(game);
    expect(game.state.gold).toBe(goldBefore + Math.round(ENEMIES.blightedElder.gold * GOLD_RATE));
    expect(game.progress.bossDefeated).toBe(true);
    expect(game.state.cleared).toBe(false);
  });

  it('beating the final boss clears the game', () => {
    const game = Game.newGame(1);
    game.enterFloor(FLOORS.length - 1, true);
    beatBoss(game);
    expect(game.state.cleared).toBe(true);
  });
});

describe('town', () => {
  it('a new game starts in town with a little money', () => {
    const game = Game.newGame(1);
    expect(game.state.location).toBe('town');
    expect(game.state.gold).toBeGreaterThan(0);
  });

  it('the inn restores everyone, including fallen members, for gold', () => {
    const game = Game.newGame(1);
    const [bram, sela] = game.state.party;
    bram.hp = 0;
    sela.sp = 0;
    const cost = innCost(game);
    const gold = game.state.gold;
    expect(restAtInn(game)).toBe(true);
    expect(game.state.gold).toBe(gold - cost);
    expect(bram.hp).toBe(memberStats(bram).hp);
    expect(sela.sp).toBe(memberStats(sela).sp);
    game.state.gold = 0;
    expect(restAtInn(game)).toBe(false);
  });

  it('buys items and equipment, trading in the old piece', () => {
    const game = Game.newGame(1);
    game.state.gold = 1000;
    expect(buyItem(game, 'sapTonic')).toBe(true);
    expect(game.state.inventory.sapTonic).toBe(4);

    const bram = game.state.party[0];
    const atk = memberStats(bram).atk;
    expect(buyEquipment(game, 'copperEdge', 0)).toBe(true);
    expect(memberStats(bram).atk).toBe(atk + 5);
    expect(buyEquipment(game, 'copperEdge', 1)).toBe(false); // a Strider can't use swords

    game.state.deepest = 1;
    const iron = equipmentForSale(game).find((e) => e.id === 'ironbarkBlade')!;
    expect(netPrice(bram, iron)).toBe(260 - 40);
    const before = game.state.gold;
    expect(buyEquipment(game, 'ironbarkBlade', 0)).toBe(true);
    expect(game.state.gold).toBe(before - 220);
    expect(memberStats(bram).atk).toBe(atk + 10);
  });

  it('only sells gear for floors the party has reached', () => {
    const game = Game.newGame(1);
    expect(equipmentForSale(game).every((e) => e.tier === 0)).toBe(true);
    game.state.deepest = 2;
    expect(equipmentForSale(game).some((e) => e.tier === 2)).toBe(true);
  });

  it('enters only floors already reached, and climbs back to town', () => {
    const game = Game.newGame(1);
    game.enterFloor(2);
    expect(game.state.location).toBe('town');
    game.enterFloor(0);
    expect(game.state.location).toBe('dungeon');
    expect(game.tileHere()).toBe('up');
    game.ascend();
    expect(game.state.location).toBe('town');
  });

  it('starts a descent only at the first floor of a chapter it has opened', () => {
    const game = Game.newGame(1);
    game.state.deepest = 3;
    game.enterFloor(3);
    expect(game.state.location).toBe('town');
    expect(startFloors(3)).toEqual([0]);
    expect(startFloors(5)).toEqual([0, 5]);
    expect(startFloorFor(8, 9)).toBe(5);
    game.state.deepest = 7;
    game.enterFloor(5);
    expect(game.state.location).toBe('dungeon');
    expect(game.state.floor).toBe(5);
  });

  it('flees as one party: a single roll per round', () => {
    let escaped = 0;
    for (let seed = 1; seed <= 600; seed++) {
      const combat = new Combat(createStartingParty(), ['grimtusk'], makeInventory({}), new Rng(seed), { prowler: true });
      combat.resolveRound(combat.party.map(() => ({ kind: 'flee' }) as Command));
      if (combat.outcome === 'fled') escaped++;
    }
    expect(escaped / 600).toBeGreaterThan(0.24);
    expect(escaped / 600).toBeLessThan(0.36);
  });

  it('a prowler leaves an Oath Token only the first time it falls', () => {
    const game = Game.newGame(1);
    game.state.deepest = 6;
    game.enterFloor(6, true);
    const first = game.startProwlerCombat(0);
    first.enemies.forEach((e) => (e.hp = 0));
    first.outcome = 'victory';
    game.finishCombat(first);
    expect(game.progress.prowlerTokens).toEqual([0]);
    game.returnToTown();
    game.enterFloor(6, true);
    const again = game.startProwlerCombat(0);
    expect(again.snapshot().oathToken).toBe(false);
  });

  it('an expedition share brings XP and tokens home, but no free rest', () => {
    const game = Game.newGame(1);
    const home = game.state.party[0];
    home.hp = 5;
    const back = { ...home, xp: home.xp + 50, hp: 999 };
    claimShare(game.state, { user: 'u', members: [back], gold: 10, materials: {}, kills: {}, items: { oathToken: 1 } });
    expect(home.hp).toBe(5);
    expect(home.xp).toBe(back.xp);
    expect(game.state.inventory.oathToken).toBe(1);
    // Someone new with the same name is not the adventurer who went.
    const other = { ...back, oath: 99, xp: back.xp + 500 };
    claimShare(game.state, { user: 'u', members: [other], gold: 0, materials: {}, kills: {} });
    expect(home.xp).toBe(back.xp);
  });

  it('expeditions refuse gear far beyond the adventurer\'s level', () => {
    const m = createStartingParty()[0];
    expect(validMember({ ...m, weapon: 'fathomEdge' })).toBeNull();
    expect(validMember({ ...m, level: 20, xp: xpForLevel(20), skills: {} , weapon: 'fathomEdge' })?.weapon).toBe('fathomEdge');
  });

  it('expeditions also start at the beginning of a chapter', () => {
    expect(createExpedition('h', 'Host', createStartingParty()[0], 7).startFloor).toBe(5);
    expect(createExpedition('h', 'Host', createStartingParty()[0], 3).startFloor).toBe(0);
  });

  it('stairs up from the second floor lead to the stairs down on the first', () => {
    const game = Game.newGame(1);
    game.enterFloor(1, true);
    game.ascend();
    expect(game.state.floor).toBe(0);
    expect(game.tileHere()).toBe('stairs');
    expect(game.state.deepest).toBe(1);
  });

  it('an Homing Feather returns the party to town and refills springs', () => {
    const game = Game.newGame(1);
    game.enterFloor(0);
    game.state.progress[0].springUsed = true;
    expect(game.useFeather()).toBe(true);
    expect(game.state.location).toBe('town');
    expect(game.state.inventory.homingFeather).toBe(0);
    expect(game.state.progress[0].springUsed).toBe(false);
    expect(game.useFeather()).toBe(false);
  });

  it('rejects saves from an older version', () => {
    const state = JSON.parse(Game.newGame(1).serialize()) as GameState;
    state.version = 2;
    expect(() => Game.load(JSON.stringify(state))).toThrow(SaveVersionError);
  });
});

describe('prowlers', () => {
  // The current floors are too shallow for prowlers, so most tests below place some on purpose.
  const saved = FLOORS.map((f) => f.prowlers);
  beforeEach(() => {
    FLOORS[0].prowlers = [{ enemies: ['grimtusk'], route: [[3, 11], [11, 11]], hunt: 0 }];
    FLOORS[2].prowlers = [{ enemies: ['rootDraugr'], route: [[10, 15], [14, 15]], hunt: 5 }];
  });
  afterEach(() => FLOORS.forEach((f, i) => (f.prowlers = saved[i])));

  it('every prowler floor has a way to the stairs or boss that stays clear of all prowlers', () => {
    saved.forEach((prowlers, f) => {
      // Drawn chapters (III on) are checked by chapterProblems(), across their floors.
      if (prowlers.length === 0 || f >= 10) return;
      const def = { ...FLOORS[f], prowlers };
      const map = parseFloor(def);
      const key = (x: number, y: number) => y * map.width + x;
      // Every cell a prowler can walk on its route, widened by its hunting range (+1 for safety).
      const danger = new Set<number>();
      for (const p of prowlers) {
        const walked: { x: number; y: number }[] = [];
        p.route.forEach(([x, y], i) => {
          const [tx, ty] = p.route[(i + 1) % p.route.length];
          let c = { x, y };
          walked.push(c);
          for (let guard = 0; guard < 200 && (c.x !== tx || c.y !== ty); guard++) {
            c = nextStep(map, c, { x: tx, y: ty }, new Set())!;
            walked.push(c);
          }
        });
        for (const c of walked) {
          for (let i = 0; i < map.tiles.length; i++) {
            const x = i % map.width;
            const y = Math.floor(i / map.width);
            if (Math.abs(x - c.x) + Math.abs(y - c.y) <= p.hunt + 1) danger.add(key(x, y));
          }
        }
      }
      const goal = map.tiles.indexOf(def.boss ? 'boss' : 'stairs');
      const seen = new Set([key(map.start.x, map.start.y)]);
      const queue = [map.start];
      while (queue.length) {
        const c = queue.shift()!;
        for (let d = 0; d < 4; d++) {
          const nx = c.x + DX[d];
          const ny = c.y + DY[d];
          const k = key(nx, ny);
          if (seen.has(k) || !isPassable(map, nx, ny) || (danger.has(k) && k !== goal)) continue;
          seen.add(k);
          queue.push({ x: nx, y: ny, dir: 0 });
        }
      }
      expect(seen.has(goal), `${def.name}: safe route around the prowlers`).toBe(true);
    });
  });

  it(`no prowlers before floor ${FIRST_PROWLER_FLOOR + 1}`, () => {
    saved.slice(0, FIRST_PROWLER_FLOOR).forEach((prowlers) => expect(prowlers).toEqual([]));
  });

  it('fleeing from a prowler is a flat 30%', () => {
    const game = Game.newGame(1);
    game.state.party.forEach((m) => (m.level = 20));
    const combat = game.startProwlerCombat(0);
    expect(combat.fleeChance()).toBe(PROWLER_FLEE_CHANCE);
    expect(PROWLER_FLEE_CHANCE).toBe(0.3);
  });

  FLOORS.forEach((def, f) => {
    it(`${def.name}: prowler routes are valid`, () => {
      const map = parseFloor(def);
      for (const p of def.prowlers) {
        for (const id of p.enemies) expect(ENEMIES[id], id).toBeDefined();
        for (const [x, y] of p.route) expect(prowlerCanEnter(map, x, y), `${x},${y} is plain floor`).toBe(true);
        p.route.forEach(([x, y], i) => {
          const [nx, ny] = p.route[(i + 1) % p.route.length];
          expect(nextStep(map, { x, y }, { x: nx, y: ny }, new Set()), `route leg ${i} on floor ${f}`).not.toBeNull();
        });
        // Never right next to the entrance: the party always gets a moment to look around.
        const [sx, sy] = p.route[0];
        expect(Math.abs(sx - map.start.x) + Math.abs(sy - map.start.y)).toBeGreaterThan(3);
      }
    });
  });

  it('patrols back and forth along the route, only on plain floor', () => {
    const game = Game.newGame(1);
    game.enterFloor(0);
    const p = game.progress.prowlers[0];
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      moveProwlers(game.map, game.floorDef, game.progress.prowlers, { x: 1, y: 1 });
      expect(prowlerCanEnter(game.map, p.x, p.y)).toBe(true);
      seen.add(`${p.x},${p.y}`);
    }
    for (const [x, y] of game.floorDef.prowlers[0].route) expect(seen.has(`${x},${y}`)).toBe(true);
  });

  it('a hunter chases the party once it is in range', () => {
    const game = Game.newGame(1);
    game.enterFloor(2, true);
    const hunter = game.progress.prowlers[0];
    const party = { x: hunter.x + 3, y: hunter.y }; // same corridor, towards the boss
    const before = nextStep(game.map, hunter, party, new Set())!.distance;
    const alerts = moveProwlers(game.map, game.floorDef, game.progress.prowlers, party);
    expect(alerts).toContain(0);
    expect(nextStep(game.map, hunter, party, new Set())!.distance).toBe(before - 1);
  });

  it('walking into a prowler starts a fight; winning removes it until the party returns to town', () => {
    const game = Game.newGame(1);
    game.enterFloor(0);
    game.state.encounterAt = 999;
    const p = game.progress.prowlers[0];
    game.state.x = p.x - 1;
    game.state.y = p.y;
    game.state.dir = 1;
    p.stun = 1; // keep it in place for this step
    const events = game.step(1, 0);
    const ev = events.find((e) => e.type === 'prowler');
    expect(ev).toEqual({ type: 'prowler', index: 0 });

    const combat = game.startProwlerCombat(0);
    expect(combat.canFlee).toBe(true);
    combat.enemies.forEach((e) => (e.hp = 1));
    for (let r = 0; r < 5 && !combat.outcome; r++) combat.resolveRound(game.state.party.map(() => ({ kind: 'attack', target: 0 })));
    game.finishCombat(combat);
    expect(p.defeated).toBe(true);
    expect(game.prowlerAt(p.x, p.y)).toBe(-1);

    game.returnToTown();
    expect(game.progress.prowlers[0].defeated).toBe(false);
  });

  it('after fleeing, the prowler is dazed for 3 steps', () => {
    const game = Game.newGame(1);
    game.enterFloor(0);
    const combat = game.startProwlerCombat(0);
    combat.outcome = 'fled';
    game.finishCombat(combat);
    const p = game.progress.prowlers[0];
    const at = { x: p.x, y: p.y };
    for (let i = 0; i < 3; i++) moveProwlers(game.map, game.floorDef, game.progress.prowlers, { x: 1, y: 1 });
    expect({ x: p.x, y: p.y }).toEqual(at);
    moveProwlers(game.map, game.floorDef, game.progress.prowlers, { x: 1, y: 1 });
    expect({ x: p.x, y: p.y }).not.toEqual(at);
  });
});

describe('chart (player-drawn map)', () => {
  it('assisted mode fills in the cells the party walks on, and nothing else', () => {
    const game = Game.newGame(1);
    game.enterFloor(0);
    game.state.encounterAt = 999;
    const w = game.map.width;
    const start = game.state.y * w + game.state.x;
    expect(terrainAt(game.chart, start)).toBe('floor');
    game.step(1, 0);
    expect(terrainAt(game.chart, game.state.y * w + game.state.x)).toBe('floor');
    // A wall next to the party is seen, but not drawn for the player.
    expect(terrainAt(game.chart, (game.state.y - 1) * w + game.state.x)).toBe('none');
  });

  it('manual mode draws nothing by itself', () => {
    const game = Game.newGame(1);
    game.state.chartMode = 'manual';
    game.enterFloor(0);
    game.state.encounterAt = 999;
    game.step(1, 0);
    expect(game.chart.terrain).not.toContain('1');
  });

  it('draws terrain, marks and notes, and erases them', () => {
    const chart = emptyChart(10);
    setTerrain(chart, 3, 'wall');
    expect(terrainAt(chart, 3)).toBe('wall');
    setMark(chart, 4, 'chest');
    setNote(chart, 5, '  Locked door, need a key  ');
    expect(chart.notes[5]).toBe('Locked door, need a key');
    expect(chart.marks[5]).toBe('note');
    setNote(chart, 6, 'x'.repeat(200));
    expect(chart.notes[6].length).toBe(NOTE_MAX_LENGTH);
    setNote(chart, 5, '');
    expect(chart.marks[5]).toBeUndefined();
    eraseCell(chart, 3);
    eraseCell(chart, 4);
    expect(terrainAt(chart, 3)).toBe('none');
    expect(chart.marks[4]).toBeUndefined();
  });

  it('each floor keeps its own chart, and it survives a save', () => {
    const game = Game.newGame(1);
    game.enterFloor(0);
    setNote(game.chart, 20, 'Grimtusk lair');
    game.enterFloor(1, true);
    expect(game.chart.notes[20]).toBeUndefined();
    const copy = Game.load(game.serialize());
    expect(copy.state.progress[0].chart.notes[20]).toBe('Grimtusk lair');
  });

  it('older saves without a chart get an empty one', () => {
    const state = JSON.parse(Game.newGame(1).serialize()) as Omit<GameState, 'chartMode'> & { chartMode?: unknown };
    delete state.chartMode;
    for (const p of state.progress) delete (p as Partial<typeof p>).chart;
    const game = Game.load(JSON.stringify(state));
    expect(game.state.chartMode).toBe('assisted');
    expect(game.chart.terrain.length).toBe(game.map.width * game.map.height);
  });
});

describe('Oath Hall (party management)', () => {
  /** Enough gold and Oath Tokens that the cost of an oath never gets in the way. */
  const rich = (game: Game) => {
    game.state.gold = 1e7;
    game.state.inventory.oathToken = 99;
    return game;
  };

  it('the first party is free; after that each oath costs more gold and an Oath Token', () => {
    const game = Game.newGame(1, []);
    for (const name of ['A', 'B', 'C', 'D', 'E0']) expect(registerMember(game, name, 'strider')).toBeNull();
    // Five striders: at most three in front, the rest take the back row.
    expect(game.state.party.filter((m) => m.row === 'front')).toHaveLength(3);
    expect(game.state.gold).toBe(150);
    expect(registerMember(game, 'E', 'strider')).toMatch(/300 G/);
    game.state.gold = 1000;
    expect(registerMember(game, 'E', 'strider')).toMatch(/Oath Token/);
    game.state.inventory.oathToken = 2;
    expect(registerMember(game, 'E', 'strider')).toBeNull();
    expect(game.state.gold).toBe(700);
    expect(game.state.inventory.oathToken).toBe(1);
    expect(oathCost(game)).toEqual({ gold: 600, tokens: 1 });
  });

  it('registers adventurers: party first, then the reserve', () => {
    const game = rich(Game.newGame(1));
    game.state.party.pop();
    expect(registerMember(game, '  Astrid  ', 'bastion')).toBeNull();
    expect(game.state.party.at(-1)!.name).toBe('Astrid');
    expect(registerMember(game, 'Leif', 'mender')).toBeNull();
    expect(game.state.reserve.map((m) => m.name)).toEqual(['Leif']);
    expect(game.state.reserve[0].level).toBe(1);
  });

  it('rejects empty, too long and duplicate names, and a full roster', () => {
    const game = rich(Game.newGame(1));
    expect(registerMember(game, '   ', 'bastion')).toMatch(/name/);
    expect(registerMember(game, 'x'.repeat(NAME_MAX_LENGTH + 1), 'bastion')).toMatch(/at most/);
    expect(registerMember(game, 'bram', 'strider')).toMatch(/already/);
    for (let i = 0; rosterSize(game) < MAX_ROSTER; i++) expect(registerMember(game, `Hero${i}`, 'strider')).toBeNull();
    expect(registerMember(game, 'OneTooMany', 'strider')).toMatch(/at most/);
  });

  it('swaps members between party and reserve, keeping at least one in the party', () => {
    const game = rich(Game.newGame(1));
    registerMember(game, 'Sigrun', 'runecaller');
    expect(moveToParty(game, 0)).toBe(false); // party is full
    expect(moveToReserve(game, 0)).toBe(true);
    expect(game.state.reserve.map((m) => m.name)).toEqual(['Sigrun', 'Bram']);
    expect(moveToParty(game, 0)).toBe(true);
    expect(game.state.party.map((m) => m.name)).toEqual(['Sela', 'Wren', 'Orrin', 'Ragna', 'Sigrun']);
    while (game.state.party.length > 1) moveToReserve(game, 0);
    expect(moveToReserve(game, 0)).toBe(false);
  });

  it('changes marching order and rows, and dismisses reserve members', () => {
    const game = rich(Game.newGame(1));
    expect(shiftMember(game, 0, 1)).toBe(true);
    expect(game.state.party[1].name).toBe('Bram');
    expect(shiftMember(game, 0, -1)).toBe(false);
    expect(toggleRow(game, 1)).toBe(true);
    expect(game.state.party[1].row).toBe('back');
    // Three already stand in the back (Bram, Wren, Orrin): nobody else can join them.
    expect(game.state.party.filter((m) => m.row === 'back')).toHaveLength(3);
    expect(toggleRow(game, 0)).toBe(false);
    registerMember(game, 'Ulf', 'strider');
    expect(dismissMember(game, 0)).toBe(true);
    expect(game.state.reserve).toEqual([]);
  });

  it('a smaller party still fights, and the reserve survives a save', () => {
    const game = rich(Game.newGame(1));
    moveToReserve(game, 3);
    moveToReserve(game, 2);
    const combat = game.startCombat(['bogling']);
    for (let r = 0; r < 30 && !combat.outcome; r++) combat.resolveRound(chooseCommands(combat));
    expect(combat.outcome).toBe('victory');
    const copy = Game.load(game.serialize());
    expect(copy.state.reserve.map((m) => m.name)).toEqual(['Orrin', 'Wren']);
  });
});

describe('action button', () => {
  it('names a closed chest ahead, and nothing once it is open', () => {
    const game = Game.newGame(7);
    game.enterFloor(0);
    const m = game.map;
    let found = false;
    for (let i = 0; i < m.tiles.length && !found; i++) {
      if (m.tiles[i] !== 'chest') continue;
      const x = i % m.width;
      const y = Math.floor(i / m.width);
      for (let dir = 0; dir < 4 && !found; dir++) {
        const ax = x - DX[dir];
        const ay = y - DY[dir];
        if (tileAt(m, ax, ay) !== 'floor') continue;
        Object.assign(game.state, { x: ax, y: ay, dir });
        expect(game.actionHere()).toEqual({ kind: 'chest' });
        game.interact();
        expect(game.actionHere()).toBeNull();
        found = true;
      }
    }
    expect(found).toBe(true);
  });
});
