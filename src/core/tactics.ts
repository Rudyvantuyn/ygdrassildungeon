/** How computer-controlled party members pick their commands (autoplay, idle co-op players). */
import type { Combat, Command } from './combat';
import { isAlive, memberStats } from './party';
import { skillFor } from './skilltree';
import type { SkillId } from './types';

/** A sensible command for every living party member (null for the fallen). */
export function chooseCommands(combat: Combat): (Command | null)[] {
  const party = combat.party;
  const living = combat.livingEnemies();
  const weakest = living.reduce((a, b) => (combat.enemies[a].hp <= combat.enemies[b].hp ? a : b));
  const canUse = (i: number, id: SkillId) => {
    const skill = skillFor(party[i], id);
    return !!skill && party[i].sp >= skill.sp;
  };
  const hurt = party.flatMap((m, i) => (isAlive(m) && m.hp < memberStats(m).hp * 0.45 ? [i] : []));
  const fallen = party.flatMap((m, i) => (isAlive(m) ? [] : [i]));
  let mossLeft = combat.inventory.kindlingMoss ?? 0;
  // A party with no Mender standing passes round a mead when three or more are hurt (once a round).
  const healerUp = party.some((p) => isAlive(p) && p.classId === 'mender');
  let mead: 'feastHorn' | 'meadSkin' | null = healerUp || hurt.length < 3 ? null : (combat.inventory.feastHorn ?? 0) > 0 ? 'feastHorn' : (combat.inventory.meadSkin ?? 0) > 0 ? 'meadSkin' : null;

  return party.map((m, i): Command | null => {
    if (!isAlive(m)) return null;
    // Wake the fallen first: the Mender with a skill, anyone else with moss.
    if (fallen.length && m.classId === 'mender' && canUse(i, 'rekindle')) return { kind: 'skill', skill: 'rekindle', target: fallen.shift()! };
    if (fallen.length && mossLeft > 0 && (m.classId !== 'mender' || !canUse(i, 'rekindle'))) {
      mossLeft -= 1;
      return { kind: 'item', item: 'kindlingMoss', target: fallen.shift()! };
    }
    if (mead) {
      const item = mead;
      mead = null;
      return { kind: 'item', item, target: -1 };
    }
    switch (m.classId) {
      case 'mender': {
        // Sleep and paralysis cost turns: wash them off once nobody is in danger.
        const held = party.findIndex((p, j) => isAlive(p) && j !== i && (combat.status[j].ailment === 'sleep' || combat.status[j].ailment === 'paralysis'));
        if (held >= 0 && hurt.length === 0 && canUse(i, 'cleanse')) return { kind: 'skill', skill: 'cleanse', target: held };
        if (hurt.length >= 2 && canUse(i, 'wellspring')) return { kind: 'skill', skill: 'wellspring', target: -1 };
        if (hurt.length >= 2 && canUse(i, 'verdantChorus')) return { kind: 'skill', skill: 'verdantChorus', target: -1 };
        if (hurt.length >= 1 && canUse(i, 'mend')) return { kind: 'skill', skill: 'mend', target: hurt[0] };
        if (hurt.length >= 1 && combat.inventory.tideDraught > 0) return { kind: 'item', item: 'tideDraught', target: hurt[0] };
        if (hurt.length >= 1 && combat.inventory.sapTonic > 0) return { kind: 'item', item: 'sapTonic', target: hurt[0] };
        break;
      }
      case 'runecaller': {
        const stormWeak = living.filter((e) => combat.enemies[e].def.weak.includes('storm')).length;
        if (living.length >= 2 && stormWeak >= 1 && canUse(i, 'thunderhead')) return { kind: 'skill', skill: 'thunderhead', target: -1 };
        if (living.length >= 2 && canUse(i, 'wildfire')) return { kind: 'skill', skill: 'wildfire', target: -1 };
        const weak = combat.enemies[weakest].def.weak;
        const runes = { fire: 'emberRune', frost: 'frostRune', storm: 'stormRune' } as const;
        const element = (['fire', 'frost', 'storm'] as const).find((e) => weak.includes(e)) ?? 'fire';
        const spell = runes[element];
        if (canUse(i, spell)) return { kind: 'skill', skill: spell, target: weakest };
        break;
      }
      case 'strider':
        if (living.length >= 3 && canUse(i, 'scatterVolley')) return { kind: 'skill', skill: 'scatterVolley', target: -1 };
        if (combat.enemies[weakest].def.weak.includes('fire') && canUse(i, 'emberArrow')) return { kind: 'skill', skill: 'emberArrow', target: weakest };
        if ((combat.boss || combat.enemies[weakest].def.weak.includes('storm')) && canUse(i, 'galePiercer')) return { kind: 'skill', skill: 'galePiercer', target: weakest };
        if (combat.boss && canUse(i, 'twinFang')) return { kind: 'skill', skill: 'twinFang', target: weakest };
        break;
      case 'skald': {
        const partyHas = (stat: 'atk' | 'def') => party.some((_, j) => isAlive(party[j]) && combat.status[j].mods?.[stat]);
        if (hurt.length >= 2 && canUse(i, 'restfulTune')) return { kind: 'skill', skill: 'restfulTune', target: -1 };
        if (combat.boss && !partyHas('atk') && canUse(i, 'heroesSaga')) return { kind: 'skill', skill: 'heroesSaga', target: -1 };
        if (!partyHas('atk') && canUse(i, 'warSong')) return { kind: 'skill', skill: 'warSong', target: -1 };
        if (!partyHas('def') && canUse(i, 'shieldHymn')) return { kind: 'skill', skill: 'shieldHymn', target: -1 };
        if (!combat.enemies[weakest].mods?.atk && canUse(i, 'mockingVerse')) return { kind: 'skill', skill: 'mockingVerse', target: -1 };
        break;
      }
      case 'berserker': {
        if (living.length >= 2 && canUse(i, 'reavingSpin')) return { kind: 'skill', skill: 'reavingSpin', target: -1 };
        if (living.length >= 2 && canUse(i, 'cleave')) return { kind: 'skill', skill: 'cleave', target: -1 };
        if ((combat.boss || combat.prowler) && !combat.status[i].mods?.atk && canUse(i, 'frenzy')) return { kind: 'skill', skill: 'frenzy', target: -1 };
        if (canUse(i, 'skullSplitter')) return { kind: 'skill', skill: 'skullSplitter', target: weakest };
        if (m.hp > memberStats(m).hp * 0.6 && canUse(i, 'bloodPrice')) return { kind: 'skill', skill: 'bloodPrice', target: weakest };
        break;
      }
      case 'seeress': {
        const foe = combat.enemies[weakest];
        if (living.length >= 2 && !foe.mods?.def && canUse(i, 'fateUnravel')) return { kind: 'skill', skill: 'fateUnravel', target: -1 };
        if ((combat.boss || combat.prowler || foe.hp > 300) && !foe.mods?.def && canUse(i, 'curseOfFrailty')) return { kind: 'skill', skill: 'curseOfFrailty', target: weakest };
        if ((combat.boss || combat.prowler) && !foe.mods?.atk && canUse(i, 'curseOfWeakness')) return { kind: 'skill', skill: 'curseOfWeakness', target: weakest };
        if (canUse(i, 'hollowBolt')) return { kind: 'skill', skill: 'hollowBolt', target: weakest };
        break;
      }
      case 'wolfkin':
        if (living.length >= 2 && canUse(i, 'moonfangFrenzy')) return { kind: 'skill', skill: 'moonfangFrenzy', target: -1 };
        if (canUse(i, 'packHunt')) return { kind: 'skill', skill: 'packHunt', target: weakest };
        if (canUse(i, 'fangStrike')) return { kind: 'skill', skill: 'fangStrike', target: weakest };
        break;
      case 'ravenspeaker': {
        const foe = combat.enemies[weakest];
        if (hurt.length >= 2 && canUse(i, 'muninnsReturn')) return { kind: 'skill', skill: 'muninnsReturn', target: -1 };
        if (living.length >= 2 && canUse(i, 'ravenstorm')) return { kind: 'skill', skill: 'ravenstorm', target: -1 };
        if (living.length >= 2 && canUse(i, 'murderOfRavens')) return { kind: 'skill', skill: 'murderOfRavens', target: -1 };
        if (living.length >= 2 && canUse(i, 'stormWing')) return { kind: 'skill', skill: 'stormWing', target: -1 };
        if ((combat.boss || combat.prowler) && !foe.mods?.res && canUse(i, 'illOmen')) return { kind: 'skill', skill: 'illOmen', target: -1 };
        if (canUse(i, 'ravenStrike')) return { kind: 'skill', skill: 'ravenStrike', target: weakest };
        break;
      }
      case 'hornbearer': {
        const partyHas = (stat: 'atk' | 'def') => party.some((_, j) => isAlive(party[j]) && combat.status[j].mods?.[stat]);
        if (hurt.length >= 2 && canUse(i, 'secondWind')) return { kind: 'skill', skill: 'secondWind', target: -1 };
        if (combat.boss && !partyHas('atk') && canUse(i, 'callOfGjallar')) return { kind: 'skill', skill: 'callOfGjallar', target: -1 };
        if (!partyHas('atk') && canUse(i, 'rallyCall')) return { kind: 'skill', skill: 'rallyCall', target: -1 };
        if ((combat.boss || combat.prowler) && !combat.enemies[weakest].mods?.atk && canUse(i, 'warHorn')) return { kind: 'skill', skill: 'warHorn', target: -1 };
        if (living.length >= 2 && canUse(i, 'hornBlast')) return { kind: 'skill', skill: 'hornBlast', target: -1 };
        if (canUse(i, 'echoingBlow')) return { kind: 'skill', skill: 'echoingBlow', target: weakest };
        break;
      }
      case 'fylgja': {
        if (m.hp < memberStats(m).hp * 0.4 && canUse(i, 'lickWounds')) return { kind: 'skill', skill: 'lickWounds', target: i };
        if ((combat.boss || combat.prowler) && !combat.enemies[weakest].mods?.atk && canUse(i, 'feralRoar')) return { kind: 'skill', skill: 'feralRoar', target: -1 };
        if (living.length >= 2 && canUse(i, 'spiritUnbound')) return { kind: 'skill', skill: 'spiritUnbound', target: -1 };
        if (living.length >= 3 && canUse(i, 'wildRush')) return { kind: 'skill', skill: 'wildRush', target: -1 };
        if (canUse(i, 'rendingClaws')) return { kind: 'skill', skill: 'rendingClaws', target: weakest };
        if (canUse(i, 'maul')) return { kind: 'skill', skill: 'maul', target: weakest };
        break;
      }
      case 'bastion':
        if (combat.boss && canUse(i, 'ironFormation') && combat.status[i].guard === 0) return { kind: 'skill', skill: 'ironFormation', target: -1 };
        if (living.length >= 2 && canUse(i, 'rampartCrash')) return { kind: 'skill', skill: 'rampartCrash', target: -1 };
        break;
    }
    return { kind: 'attack', target: weakest };
  });
}

