# Project rules

## Originality (most important)

The goal is a game that **plays like Etrian Odyssey** (first-person grid dungeon crawling,
mapping, turn-based party combat, town loop) but **shares nothing else with it**.

- Gameplay mechanics may follow the EO formula. Everything players can read or see must be our own:
  names of items, skills, classes, enemies, places, characters, stats, menus, UI terms and story.
- Never use names or terms from Etrian Odyssey (or any other existing game), not even "just as a placeholder".
  When in doubt, invent a new name.
- Generic fantasy/RPG words (Inn, Shop, HP, sword, fire) are fine. Distinctive or trademark-like terms are not.
- This also applies to internal ids, code comments, commit messages and docs: keep EO terms out of the codebase.
  (Describing the project as "inspired by" or "in the style of" EO in the README is fine.)

Known EO terms to avoid (not exhaustive): Medica, Amrita, Theriaca, Soma, Ariadne Thread, Warp Wire,
FOE, TP (tech points), Formula, Volt, Stratum, Geomagnetic Pole, Labyrinth (as the dungeon's name),
Yggdrasil Labyrinth, Etria, Explorers Guild, Landsknecht, Protector, Medic, Alchemist, Survivalist,
Dark Hunter, Troubadour, Ronin, Hexer, Gunner, Provoke, Shield Smite, Line Heal, Party Heal,
Chain/Link skills, Limit/Burst/Force skills, Boost, Grimoire, Floor Jump, Floor 'B1F' labels.

Decided by the owner (don't raise again):
- The title **Ygdrassil** and Norse mythology as a theme are allowed and wanted. Norse myth is public domain and
  popular with players, so names and themes from it (gods, realms, creatures, runes) are fine to use.
  Just don't copy how Etrian Odyssey uses it, e.g. no "Yggdrasil Labyrinth" as a dungeon name.

The game's own vocabulary lives in `src/core/data/` and is listed in the README glossary.
Add new names there and keep the glossary in sync.

## Design decisions (from the owner)

- **Prowlers** (visible roaming monsters) only appear from **floor 5** onward. A party should not survive a
  prowler fight before about **level 10**, and even then only barely: they are meant to be avoided, or beaten
  after training. Every prowler floor must have a route around them. Fleeing from a prowler is a fixed **30%**.
  Deeper chapters scale this up: chapter II prowlers are hopeless at level 20 and risky at about 24.
- The dungeon is told in **chapters of five floors**, each with its own theme and matching monsters, always ending
  with a boss. Chapter I is forest (floors 1–5), chapter II ocean (floors 6–10), chapter III
  Ymir's bones (11–15), chapter IV his skull and brain, the inside of the sky (16–20), chapter V Ginnungagap, the gap of ice and fire the world
  was built over (21–25; IV and V are first drafts the owner may redraw at the Drafting Table). **From chapter VI on the floors are bigger:**
  chapter VI at least 35×25 (wide × high), and every chapter after that 5 wider and 5 higher (VII 40×30, VIII 45×35, …).
  Chapter VI is Hvergelmir (26–30: Niflheim's mist, the roaring spring, Níðhöggr at the gnawed root), a first draft made with
  a maze generator and checked by `chapterProblems`; the owner may redraw it. The owner wants to draw dungeons
  themselves later (a dungeon editor). The editor (the Drafting Table) is a maker tool, not a player feature: it only
  shows with `?maker` in the address.
- **Character growth is dynamic**: skill points per level, spent in a skill tree per class; skills have ranks 1–10.
  There are also gathering skills (e.g. foraging, mining) used at gathering spots in the dungeon. More classes are
  welcome; invent them freely (own names).
- **Secret classes**: some classes are not on offer until a hidden deed is done (`SECRET_CLASSES` in
  `src/core/deeds.ts`); then a stranger comes to the Oath Hall (a story scene) and the class can be sworn in. Until then
  the Oath Hall and the website show them only as ???. The founding party always picks from the eight open classes.
  So far: Ravenspeaker (25 Raven Runs), Hornbearer (5 expeditions) and Fylgja (an animal spirit, looks are 4 bears and
  4 cats; every creature of chapter I defeated). Each needs a full tree, 8 looks, gear access,
  tactics in `tactics.ts`, and the balance check in `secretClasses.test.ts`.
- **A new game starts by founding the party**: the player swears in their own adventurers (up to five, free) with
  Brynja's guidance. After that every new adventurer costs rising gold **and an Oath Token** (found on bosses,
  prowlers and in a few chests), so the roster cannot grow endlessly.
- **Descents start at a chapter's first floor** (floor 1, 6, 11, …), never mid-chapter. The next chapter opens once
  the previous chapter's final boss is beaten (its stairs are behind the boss). Expeditions follow the same rule
  (`startFloors` / `startFloorFor` in `src/core/data/chapters.ts`). The word "stratum" is an EO term: say "chapter".
- **From chapter III on, chapters are drawn as a whole** (five floors) at the Drafting Table: numbered stairs (1–9) join
  any two floors of the chapter (also back up to another part of an earlier floor), and root gates (`n`/`e`/`s`/`w`,
  the side they open from) are one-way shortcuts that stay open once opened (`progress.gatesOpen`). Chapters I and
  II stay as they are. The owner draws on a PC and sends a chapter code (`YGC1.`); turn it into floors with
  `decodeChapter` + `toFloorDefs`.
- **A party has five adventurers** (since November 2026; it was four), at most **three in one row** (front or back,
  as the player likes). Expeditions seat five players. The monsters were scaled up for five
  (`SCALE`, `PROWLER_SCALE` and `GUARDIAN_SCALE` at the end of `src/core/data/enemies.ts`, measured with the
  balance tests, which play with a party of five); Raven Run scouts still
  meet them at their old strength (`SMALL_BAND_ENEMIES`).
- **The story ends with chapter X; the game never does** (decided November 2026, with Thijs):
  - **Memory shards**: from chapter V on, glimpses of how Midgard was made, and of Ymir before it, so players come to
    love Ymir and regret Midgard. In the first round they come from someone who is never named (it is Heimdall);
    from the second round on the same shards are collected again and reveal it is Heimdall's memory, with his own part
    in it and how he feels about it now (e.g. regret that knowledge he shared got a village killed). Shown with
    a golden glow (the same gold as the wards' runes) in the game and on the site's Memories page (`memories.html`,
    signed in; who a memory is about shows only once all 15 shards are found), as text with pictures (real photos through the pixel filter,
    no AI). 10 memories of 15 shards each (`src/core/data/memories.ts`, written by Thijs). Shards drop at random and
    rarely from guardians (chapter V on, and echo fights); a shard already found never drops again. A memory stays vague
    about who it is about until its last shard, which always comes last (only once the other 14 are found).
  - **The Hall of Echoes**: a place in Lindholm that opens once chapter V's guardian has fallen. Any guardian beaten
    before can be fought again as an echo, at a level the player picks (10, 20, … up to the party's level, at most
    150); a higher level gives a higher shard chance. One echo fight costs **10 Dream Embers**, which drop from
    chapter VI on (`src/core/echoes.ts`); the Gapwarden (end of chapter V) leaves 10 once, so the hall can be tried.
  - **Level cap 150** (`MAX_LEVEL`). What comes after 150 is still open (proposal: Oath Marks, small capped bonuses).
  - **After chapter X Ymir dreams the world again**: a new round with the mazes of I–X, monsters as dreamed versions
    (other colours, mixed between chapters, scaled to the chapter's level, other skills and weaknesses), and a slightly
    higher shard chance each round.
- **No game over**: when the whole party falls, the roots carry it home to Lindholm (`Game.carriedHome`): half of what
  was found on that descent (gold, items, materials beyond what the party set out with) stays in the deep (owner, November 2026); gear and Oath Tokens are kept, the fallen wake with 1 HP.
  Never send players back to an old save or the title screen for it.
- **No difficulty setting**: everyone plays by the same rules, so expeditions stay fair.
- **The game is meant to be grindy and challenging**: XP and gold come slowly (`XP_RATE`, `GOLD_RATE` in combat.ts);
  the balance tests check that rushing fails and steady training wins.
- **Lots of tutorials**: short tips by the townsfolk the first time something comes up (`src/core/data/tutorials.ts`),
  all readable again in the Guidebook, and they can be switched off. Add a tip for every new mechanic.
- **The overarching story is written by Thijs, a friend of the owner.** `docs/verhaal-briefing.md` tells the writer what
  the game needs; `docs/verhaal.md` holds his story and how it is woven in (`src/core/data/story.ts`). The story never
  ends: every chapter resolves something and opens a deeper secret. Choices lean toward one of three roads (Asgard,
  the realms, Midgard's own third way); later chapters must react to them. Keep the canon in `docs/verhaal.md` in sync.

- **Lore unlocks with progress**: the site shows chapter pages only once reached, Hrodna and Eira only after their scene,
  and **Fragments** (`src/core/data/fragments.ts`, found in chests and with guardians) only once found. Fragments are
  hints, never reveals; keep them in line with `docs/verhaal.md`.
- **Sagas** (`src/core/sagas.ts`): every fight adds to each adventurer's tally and earns bynames ("Bram Wolf-Feeder").
  Bynames are honour only: never tie stats or rewards to them. New bynames are welcome (own names, Norse flavour).
- **The Wyrdweave** (`src/core/wyrd.ts`): a daily run of three floors, the same for everyone (seeded by the UTC day),
  each with a rule, opening after the Blighted Elder. One try a day, own party, half XP and gold. Rewards stay scarce:
  at most 4 Wyrd Threads a day (half after a fall), gear costs 30/50/80 threads, threads cannot be sold. Don't make
  the gear cheaper or the threads more plentiful without the owner.

- **Multiplayer** means going into the dungeon together: each player brings one of their own adventurers into a
  party of up to five (an "expedition"). No shared town. Trading may come later (low priority). Leaderboards and
  contests are "events" and only come once the game is finished.
- The game is meant to be released **commercially**: keep everything we ship (art, music, names, code) cleared for
  commercial use, and keep the server authoritative so players cannot cheat.
- **Earning money (decided November 2026):** stay true to the game. Steam at version 1.0 (pay once; the browser version
  can stay the free demo), plus an optional **Supporter Pack** and later **cosmetic packs** (things to look at, e.g.
  runestone styles, portrait sets, an expedition banner), each with a plain euro price. **Never** a premium currency,
  pay-to-win (no gold, XP, Oath Tokens or shorter timers for money), ads or subscriptions. Events are free for everyone,
  with at most an optional cosmetic keepsake. Build features so cosmetics can be added later without changing the rules.
  Before any income: Vercel's free Hobby plan is non-commercial, so move to Pro (and Supabase Pro around launch).
  Start a Steam page with wishlists well before launch; visibility is the biggest risk, not cost.
- Art direction (changed after playtest feedback, November 2026): **no AI-generated images**. Players of the genre
  reject them. The AI art is being replaced, one category at a time, by:
  - real photos (our own, or CC0 / public domain / CC BY, never share-alike or non-commercial) run through
    `scripts/photo-to-art.py`, which maps everything onto one shared pixel palette so it reads as one world
    (places, and with `--texture` the dungeon walls, floors and ceilings);
  - human-made asset packs whose licence allows commercial use and that are not themselves AI-made
    (check itch.io's AI tags), e.g. game-icons.net (CC BY 3.0) for the map icons;
  - for what cannot be photographed (monsters, portraits): human-made packs, commissions or the owner's own drawings.
  Record every asset in `art/SOURCES.md`, and credit every CC BY author on a credits page.
  The owner chose (November 2026): town, dungeon and fights may each have their own look as long as it feels like one
  game, and **pixel art** is the way. Monsters are CC0 pixel art from the Dungeon Crawl Stone Soup tiles
  (`scripts/monster-tiles.json` maps enemy id to tile); add new monsters from that set, and give every new monster a
  few lines in `src/core/data/beastLore.ts` (a test checks none is missing). `python3 scripts/credits.py`
  writes the photo table into `public/credits.html`. Adventurers have **looks**: 8 per class (4 men, 4 women), chosen
  when they swear the oath, built from the same set's player doll parts (`scripts/hero-looks.json`, `scripts/make-looks.py`);
  a new class gets 8 looks the same way (recolour or draw a 32×32 part if the set lacks one). The portraits of the people
  of Lindholm (Brynja, Sigrid, …) stay as they are: the owner decided this (November 2026), don't raise it again.
  Because those portraits are AI-made, **never write "no AI art" or similar in any post, store page or text**. Say what is
  true instead: monsters, adventurers, places and walls are human-made or photos; the villagers' portraits are still AI.

## Working with the owner

- **Always step by step** when the owner has to do something himself (posting, settings, accounts, uploads): give **one step at a
  time**, and the next only after he says it is done. Never a whole list of tasks or texts at once.
- **Posts the owner puts out (Reddit, Discord, devlogs) sound like him, not like a press release**: short, casual, first person,
  plain sentences. No bold section headers, no neat three-part lists, no slogans or sign-offs like "brutal honesty welcome".
  Say a thing once, keep small doubts in ("I think it's fixed"), and leave out what nobody asked about.
  Run every such text through the `humanizer` skill (`.claude/skills/humanizer`, MIT, from github.com/blader/humanizer) before giving it.
- **Releases on itch.io: once a week, at the weekend, each with a devlog** (owner, November 2026). Don't build the itch zip (`npm run build:itch`) or
  write a devlog unless the owner asks for a release; new features can be built and pushed meanwhile.
- **New chapters only on request**: chapter VII and later are built only when the owner asks for one (decided November 2026).
- Don't ask the owner to test after every update. Work in larger chunks and announce a **test phase** only after
  big changes (with a short list of what to try). Keep momentum: after finishing something, pick up the next item.

## Working on the code

- `npm run typecheck`, `npm test` (logic + balance, uses a computer player) and `npm run build` must pass before pushing.
- Game logic lives in `src/core` and must stay free of DOM code so it can be tested.
- After UI changes, run the game (`npm run dev`) and check it with `node scripts/screenshots.cjs` (needs Playwright).
- Balance changes: run the balance tests and look at the numbers on purpose; don't just loosen the bounds.
- The live site is **www.ygdrassilgame.com** (Vercel project `ygdrassil-dungeon`, production from `main`; the apex redirects
  to www). A move of `www` to Cloudflare Pages is prepared in `docs/cloudflare.md` (Vercel Hobby is non-commercial). The website is the front door: `index/world/classes/bestiary/devlog.html` rendered by `src/site/main.ts` from the
  game's own data plus `src/site/lore.ts` (spoiler-free lore, in line with `docs/verhaal.md`) and `src/site/devlog.ts`
  (devlog posts; itch gets a short version linking here). `src/site/changelog.ts` is the plain list of every player-visible change
  (`changelog.html`): add a line with each such change, without spoilers. The game is at `/play` (`play.html`). The site's bestiary shows only the Bogling and Briar Gnawer to
  everyone (`ALWAYS_KNOWN`); a signed-in player sees every creature their cloud save has met. Visits to the old `ygdrassil-dungeon.vercel.app` move to the new address and carry
  the local save along (`src/site/transfer.ts`). Players sign in with Google (one click; a guest links Google and keeps
  everything) or e-mail; inside the itch.io frame Google cannot open, so there the button opens the site. Signed in,
  the game keeps the save with the account (at most every two minutes) and deeds in the `deeds` table; the site's
  "My Wayfinder" page shows party, medals and progress, and the bestiary shows the creatures they have met. itch.io stays the shop window: its build links to the site with
  `?from=itch`; the site always has the newest version.
- Online features use the Supabase project `ygdrassil` (`src/net/online.ts`). The `expedition` Edge Function runs
  `server/expedition.ts`, which uses the same rules as the client (`src/core/expedition.ts`). `npm run build` also
  bundles it into `server/build/expedition.js`; commit that file whenever it changes. Deploy the function after pushing,
  pinned to the pushed commit: an `index.ts` that imports
  `https://cdn.jsdelivr.net/gh/rudyvantuyn/ygdrassildungeon@<commit>/server/build/expedition.js` (verify_jwt off;
  the function checks tokens itself). Only that function writes the `expeditions` table.
- **Progress counts** (`src/net/milestones.ts`): anonymous tallies per day and step in the `milestones` table, bumped once per
  browser through the `bump_milestone` function (a fixed list of steps). Nobody can read the table through the API; read it with SQL
  to see where new players stop. Keep `public/privacy.html` in step when adding a step.
- Player feedback and crash reports land in the `reports` table. Players can only insert; only the owner's confirmed
  account (rudyvantuyn@gmail.com, checked by `is_report_owner()`) can read and delete them, on `inbox.html`.
  The owner deletes what is not useful; pick up what is left (read it with SQL) and fix it.
- `public/privacy.html` (privacy and terms) promises what data is stored and for how long; keep it true when adding
  anything that stores or sends player data. Reports are deleted after 12 months by the `reports-retention` cron job.
  Fonts are bundled (`@fontsource`), so no third-party font service is contacted.
