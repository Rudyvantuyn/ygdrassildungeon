import { BEAST_LORE } from '../core/data/beastLore';
import { FRAGMENTS, type FragmentDef } from '../core/data/fragments';
import { fullName } from '../core/sagas';
import { sagas } from './sagaView';
import type { ChartMode } from '../core/chart';
import type { Combat } from '../core/combat';
import { ENEMIES } from '../core/data/enemies';
import { FLOORS } from '../core/data/floors';
import { sellMaps } from '../core/charting';
import { FLOORS_PER_CHAPTER, CHAPTERS, chapterOf } from '../core/data/chapters';
import { ELEMENTS, bestiaryOrder, elementKnown } from '../core/bestiary';
import { ELEMENT_NAMES, elementIcon } from './elements';
import { EQUIPMENT } from '../core/data/equipment';
import { ITEMS } from '../core/data/items';
import { MATERIALS } from '../core/data/materials';
import { DIR_NAMES } from '../core/dungeon';
import { Game, type StepEvent } from '../core/game';
import { MAX_LEVEL, healAmount, healMember, isAlive, knownSkills, memberStats, patchUp, restoreSp, revive, xpForLevel } from '../core/party';
import { randomSeed } from '../core/rng';
import type { ItemId, Loot, Member } from '../core/types';
import { CLASSES } from '../core/data/classes';
import { CorridorRenderer } from '../render/corridor';
import { MAP_ZOOMS, drawMinimap } from '../render/minimap';
import { ravenBadge } from './ravensView';
import { syncClock } from '../net/clock';
import { RuneMarks, claimRenown, reportShade } from './runeView';
import { checkDeeds, count, mergeDeeds } from '../core/deeds';
import { DeedBanner, bookOfDeeds } from './deedsView';
import { WYRD_REWARDS, bringWyrdHome, markWyrdStarted, threadsFor, wyrdDay, wyrdDayNumber, wyrdShareText, wyrdViewDepth, type WyrdResult } from '../core/wyrd';
import { clockNow } from '../net/clock';
import { drawTownScene, preloadTownScenes } from '../render/town';
import { drawSafely, preload, sprite } from '../render/sprites';
import { audio } from '../audio/audio';
import { themeFor } from '../audio/compose';
import { CombatView, type CombatHost, type RoundDriver } from './combatView';
import { CoopSession, type CoopHost } from './coopSession';
import { Hornstone, shareLines, type HornstoneHost } from './hornstone';
import { online, type ExpeditionRow } from '../net/online';
import { copyText, el, floater } from './dom';
import { milestone, noteFirstDay, noteReturn } from '../net/milestones';
import { canSharePhoto, copyPhoto, makePhoto, photoBlob, photoName, savePhoto, sharePhoto } from './photo';
import { MapEditor } from './mapEditor';
import { SideMapPen } from './sideMap';
import { QUESTS, type QuestDef } from '../core/data/quests';
import { questGoal, questProgress, questStage, rewardText } from '../core/quests';
import { Designer, isMaker, loadDraft } from './designer';
import { showMemories, showShardFound, shardsFound } from './memoriesView';
import { DISCORD_URL, STEAM_URL } from './links';
import { chooseLook, ownedCosmetics, refreshOwned } from './cosmetics';
import { COSMETICS, PACKS, euros } from '../core/data/cosmetics';
import { startEchoFight } from '../core/echoes';
import { memberPicker, showSkillTree } from './skillsView';
import { gatherPrompt } from './gatherView';
import { Founding } from './founding';
import { TIPS, TIP_BY_ID, type TipDef } from '../core/data/tutorials';
import { GATHER_KINDS } from '../core/data/gathering';
import { describeFinds } from '../core/expedition';
import { unspentPoints } from '../core/skilltree';
import { toFloorDefs, type ChapterDesign } from '../core/designer';
import { applyFont, movementKey, prefs, setPref, TEXT_SPEED_NAMES, TEXT_SPEED_STEP, type BattleSpeed, type TextSpeed } from './prefs';
import { sendReport, type ReportKind } from '../net/reports';
import { choose, markSeen, pendingScene, STORY, type StoryLine, type StoryScene } from '../core/data/story';
import { drawPortrait } from '../render/portraits';
import { npcFromName, npcSays } from './npc';
import { ListMenu, type MenuItem } from './menu';
import { PartyView } from './partyView';
import { readSave, writeSave } from './storage';
import { TownView, type TownHost } from './townView';

/** The last chapter there is so far, and the town scene that ends it (then comes "to be continued"). */
const LAST_CHAPTER = CHAPTERS[CHAPTERS.length - 1];
const LAST_CHAPTER_END = 'chapterSixEnd';

/** Phones and tablets: the help shows taps instead of keys. */
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

const VIEW_W = 860;
const VIEW_H = 520;
const MAP_SIZE = 270;
const MOVE_COOLDOWN = 150;

type Mode = 'title' | 'town' | 'explore' | 'combat' | 'overlay' | 'editor' | 'drafting' | 'story' | 'busy';
type SidePanel = 'explore' | 'combat' | 'town';
type MenuTab = 'party' | 'bag' | 'journal' | 'options';
type ViewFx = {
  kind: 'step' | 'turn' | 'bump' | 'encounter' | 'shake';
  start: number;
  /** Step or turn direction for the glide: forward/backward (+1/−1), right/left (+1/−1). */
  forward?: number;
  right?: number;
};
/** How long the view glides after a step or turn. */
const GLIDE_MS = 190;

/** On the title screen: the way to the website (lore, devlog, the newest version). */
function siteLink(): HTMLElement {
  const itch = __BUILD__.endsWith('-itch');
  const a = el('a', { className: 'title-site', text: itch ? 'Lore, devlog and the newest version: ygdrassilgame.com' : 'ygdrassilgame.com: the world, classes and devlog' });
  a.href = itch ? 'https://www.ygdrassilgame.com/?from=itch' : './';
  a.target = itch ? '_blank' : '_self';
  a.rel = 'noopener';
  return a;
}

export class App implements CombatHost, TownHost, CoopHost, HornstoneHost {
  game!: Game;
  private keyHint!: HTMLElement;
  private actPrompt!: HTMLElement;
  /** The scenery game behind the title screen; replaced as soon as a real game starts. */
  private titleGame: Game | null = null;
  /** While on an expedition: the player's own game, kept aside (`game` is then the shared one). */
  private home: Game | null = null;
  private coop: CoopSession | null = null;
  private readonly hornstone = new Hornstone(this);
  readonly party: PartyView;
  readonly corridor: CorridorRenderer;
  readonly floaters: HTMLElement;
  readonly commandPanel: HTMLElement;
  readonly message: HTMLElement;

  private readonly stage: HTMLElement;
  private readonly viewWrap: HTMLElement;
  private readonly view: CanvasRenderingContext2D;
  private readonly minimap: CanvasRenderingContext2D;
  private readonly overlay: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly floorName: HTMLElement;
  private readonly compass: HTMLElement;
  private readonly dangerOrb: HTMLElement;
  private readonly goldEl: HTMLElement;
  private readonly explorePanels: HTMLElement[];
  private readonly townPanel: HTMLElement;
  private readonly town: TownView;

  private currentMode: Mode = 'title';
  /** The last mode that was not a dialog on top of something else. */
  private baseMode: Mode = 'title';
  private townGrid!: HTMLElement;

  private get mode(): Mode {
    return this.currentMode;
  }

  private set mode(mode: Mode) {
    this.currentMode = mode;
    if (mode !== 'overlay' && mode !== 'busy') this.baseMode = mode;
    // The town screen stays up behind the town's own dialogs, and hides for everything else.
    this.townGrid?.classList.toggle('hidden', this.baseMode !== 'town');
  }
  private overlayMenu: ListMenu | null = null;
  private combatView: CombatView | null = null;
  private mapEditor: MapEditor | null = null;
  private mapPen!: SideMapPen;
  private designer: Designer | null = null;
  /** The floor being test-played from the drafting table (nothing is saved meanwhile). */
  private trial: ChapterDesign | null = null;
  private readonly runes: RuneMarks;
  private deedBanner!: DeedBanner;
  /** A Wyrdweave run in progress: its day and how many floors are cleared. */
  private wyrd: { day: number; cleared: number } | null = null;
  /** The picture of the story scene playing now, if it has one. */
  private storyImage: string | undefined;
  /** The Wyrdweave's Bloodless rule: no healing outside of fights. */
  private noFieldHealing = false;
  private story: { lines: StoryLine[]; index: number; shown: number; then: () => void; box: HTMLElement } | null = null;
  private fx: ViewFx | null = null;
  /** The view just before a step or turn, for the glide into the new view. */
  private readonly before = document.createElement('canvas');
  private readonly current = document.createElement('canvas');
  private lastMove = 0;
  private stepDir = { forward: 1, right: 0 };
  private toastTimer = 0;
  /** While a picture is shown: the mode it was taken in (the view behind keeps drawing that). */
  private photoOf: Mode | null = null;
  private now = 0;

  constructor(root: HTMLElement) {
    void syncClock();
    this.stage = el('div', { id: 'stage' });
    root.appendChild(this.stage);
    this.deedBanner = new DeedBanner(this.stage, () => audio.play('levelUp'));

    const viewCanvas = el('canvas', { id: 'view' });
    viewCanvas.width = VIEW_W;
    viewCanvas.height = VIEW_H;
    this.message = el('div', { className: 'msg panel hidden' });
    this.toastEl = el('div', { className: 'toast panel hidden' });
    this.actPrompt = el('button', { id: 'act-prompt', className: 'hidden' });
    this.actPrompt.addEventListener('click', () => this.onKey(' '));
    this.viewWrap = el('div', { id: 'view-wrap' }, [viewCanvas, this.message, this.toastEl, this.actPrompt]);

    this.floorName = el('div', { id: 'floor-name' });
    this.compass = el('div', { id: 'compass' });
    const minimapCanvas = el('canvas', { id: 'minimap' });
    minimapCanvas.width = MAP_SIZE;
    minimapCanvas.height = MAP_SIZE;
    this.dangerOrb = el('div', { id: 'danger-orb' });
    this.goldEl = el('div', { id: 'gold' });
    this.keyHint = el('div', { id: 'key-hint' });
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const host = this;
    this.mapPen = new SideMapPen(minimapCanvas, MAP_SIZE, {
      get game() {
        return host.game ?? null;
      },
      canDraw: () => this.mode === 'explore' && this.game?.state.location === 'dungeon' && this.game.state.chartMode !== 'auto',
      changed: () => {},
      openMap: () => {
        if (this.mode === 'explore') this.showMapOverlay();
      },
    });
    const mapZoom = el('div', { id: 'map-zoom' });
    for (const [label, step, title] of [['−', -1, 'Show more of the floor'], ['+', 1, 'Zoom in around the party']] as const) {
      const b = el('button', { text: label });
      b.title = title;
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        setPref('mapZoom', Math.min(MAP_ZOOMS.length - 1, Math.max(0, prefs.mapZoom + step)));
      });
      mapZoom.append(b);
    }
    // The whole map, with marks and notes: the same as M.
    const open = el('button', { text: '⤢' });
    open.title = 'Open the full map: marks (chests, stairs, …), notes and more (M)';
    open.addEventListener('click', (e) => {
      e.stopPropagation();
      if (this.mode === 'explore') this.showMapOverlay();
    });
    mapZoom.append(open);
    const mapPanel = el('div', { id: 'map-panel', className: 'panel' }, [minimapCanvas, mapZoom, this.mapPen.el, this.keyHint]);
    const statusRow = el('div', { id: 'status-row', className: 'panel' }, [
      el('div', { id: 'danger' }, [this.dangerOrb, el('span', { text: 'Danger' })]),
      this.goldEl,
    ]);
    const controls = el('div', { id: 'controls', className: 'panel' });
    // Act spans both rows; the grid places the rest around it.
    const buttons: [string, string, string?][] = [
      // Top row: side-step, forward, side-step. Bottom row: turn, back, turn.
      ['⇠', 'q'], ['▲', 'ArrowUp'], ['⇢', 'e'], ['Act', ' ', 'act'], ['Menu', 'c'],
      ['↶', 'ArrowLeft'], ['▼', 'ArrowDown'], ['↷', 'ArrowRight'], ['Map', 'm'],
    ];
    const tips: Record<string, string> = { q: 'Step left', e: 'Step right', ArrowUp: 'Forward', ArrowDown: 'Back', ArrowLeft: 'Turn left', ArrowRight: 'Turn right' };
    for (const [label, key, className] of buttons) {
      const b = el('button', { text: label, className });
      if (tips[key]) b.title = tips[key];
      b.addEventListener('click', () => this.onKey(key));
      controls.appendChild(b);
    }
    this.commandPanel = el('div', { id: 'command-panel', className: 'panel hidden' });
    this.townPanel = el('div', { id: 'town-panel', className: 'panel hidden' });
    this.explorePanels = [mapPanel, statusRow, controls];
    // Mouse players open the menu here; on touch screens the Menu button among the controls does it.
    const menuIcon = el('button', { className: 'menu-icon', text: '☰' });
    menuIcon.title = 'Menu (Esc)';
    menuIcon.addEventListener('click', () => this.onKey('c'));
    const side = el('aside', { id: 'side' }, [
      el('div', { id: 'floor-panel', className: 'panel' }, [this.floorName, this.compass, menuIcon]),
      mapPanel,
      statusRow,
      controls,
      this.commandPanel,
      this.townPanel,
    ]);

    const partyEl = el('div', { id: 'party' });
    this.floaters = el('div', { id: 'floaters' });
    this.overlay = el('div', { id: 'overlay', className: 'hidden' });
    // Tapping the dark area around a dialog goes back, like Escape (not on the title screen).
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay && this.mode === 'overlay') this.overlayMenu?.handleKey('Escape');
    });
    this.townGrid = el('div', { id: 'town-grid', className: 'hidden' });
    this.stage.append(this.viewWrap, side, this.townGrid, partyEl, this.floaters, this.overlay);

    this.view = viewCanvas.getContext('2d')!;
    this.minimap = minimapCanvas.getContext('2d')!;
    this.corridor = new CorridorRenderer(this.view, VIEW_W, VIEW_H);
    const app = this;
    this.runes = new RuneMarks({
      get game() {
        return app.game;
      },
      corridor: this.corridor,
      openOverlay: (content, menu) => this.openOverlay(content, menu),
      closeOverlay: () => this.closeOverlay(),
      resume: () => this.resumeExplore(),
      toast: (text, ms) => this.toast(text, ms),
      tips: (ids, then) => this.tips(ids, then),
    });
    // Count time played while the game is in view (not on the title screen); it goes along with feedback.
    window.setInterval(() => {
      if (document.visibilityState !== 'visible' || !this.game || this.game === this.titleGame || this.mode === 'title') return;
      this.game.state.playSeconds = (this.game.state.playSeconds ?? 0) + 10;
    }, 10_000);
    this.party = new PartyView(partyEl);
    this.town = new TownView(this, this.townGrid);

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Text fields keep their keys; sliders and buttons leave them to the menus.
      if ((e.target instanceof HTMLInputElement && e.target.type !== 'range') || e.target instanceof HTMLTextAreaElement) return;
      if (this.onKey(e.key)) e.preventDefault();
    });

    this.swipeControls();
    // During a story scene a tap anywhere on the picture moves the story on, not just on the text box.
    this.viewWrap.addEventListener('click', (e) => {
      if (this.mode === 'story' && this.story && !this.story.box.contains(e.target as Node)) this.storyKey('Enter');
    });

    // The title needs only its own painting; the town paintings and portraits follow once the page is idle.
    sprite('places/title.webp');
    const later = (cb: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(cb, { timeout: 2500 }) : setTimeout(cb, 800));
    later(() => {
      preloadTownScenes();
      preload(['gerd', 'hilde', 'brynja', 'sigrid', 'ketil'].map((id) => `people/${id}.webp`));
    });
    this.showTitle();
  }

  /** On touch screens: swipe the dungeon view to walk (up/down) and turn (left/right). */
  private swipeControls(): void {
    let start: { x: number; y: number } | null = null;
    this.viewWrap.addEventListener('touchstart', (e) => {
      start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }, { passive: true });
    this.viewWrap.addEventListener('touchend', (e) => {
      if (!start || this.mode !== 'explore') return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = t.clientY - start.y;
      start = null;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
      // Dragging the world: swipe left to turn right, swipe up to step forward.
      if (Math.abs(dx) > Math.abs(dy)) this.onKey(dx < 0 ? 'ArrowRight' : 'ArrowLeft');
      else this.onKey(dy < 0 ? 'ArrowUp' : 'ArrowDown');
    }, { passive: true });
  }

  /** Called every animation frame. */
  frame(time: number): void {
    this.now = time;
    const ctx = this.view;
    ctx.save();
    if (this.fx?.kind === 'bump' || this.fx?.kind === 'shake') {
      const k = (time - this.fx.start) / 220;
      if (k < 1) ctx.translate(Math.sin(k * 30) * 8 * (1 - k), 0);
    }
    if ((this.mode === 'combat' || this.photoOf === 'combat') && this.combatView) {
      this.combatView.draw(ctx, VIEW_W, VIEW_H, time);
    } else if (this.mode === 'story' && this.storyImage && sprite(this.storyImage)) {
      // A scene with a picture of its own, filling the view.
      const img = sprite(this.storyImage)!;
      const k = Math.max(VIEW_W / img.naturalWidth, VIEW_H / img.naturalHeight);
      const w = img.naturalWidth * k, h = img.naturalHeight * k;
      drawSafely(ctx, img, (VIEW_W - w) / 2, (VIEW_H - h) / 2, w, h);
    } else if (this.game?.state.location === 'town') {
      // During the story the whole town is shown, without a caption under the text box.
      const story = this.mode === 'story';
      drawTownScene(ctx, VIEW_W, VIEW_H, time, this.mode === 'title' || story ? null : this.town.focus, this.mode === 'title', !story);
    } else if (this.game) {
      this.runes.sync(!this.trial && this.game !== this.titleGame);
      // Start every frame from black, so nothing of an earlier frame can ever show through (a player on Firefox saw
      // the view smear more with every turn).
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      this.corridor.draw(this.game, time);
    }
    ctx.restore();
    // With the town's side panel up but no town cards (title, founding, story scenes), the side would only show an
    // empty box: the picture then stands alone, centred.
    this.stage.classList.toggle('scene', !this.townPanel.classList.contains('hidden') && this.townGrid.classList.contains('hidden'));
    this.drawFx(time);
    if (this.mode === 'editor') this.mapEditor?.draw(time);
    if (this.game && this.mode !== 'combat' && this.game.state.location === 'dungeon') drawMinimap(this.minimap, MAP_SIZE, this.game, time, undefined, MAP_ZOOMS[prefs.mapZoom] ?? 1, this.runes.readHere());
    this.mapPen.update();
  }

  private drawFx(time: number): void {
    const fx = this.fx;
    if (!fx) return;
    const ctx = this.view;
    const t = time - fx.start;
    if ((fx.kind === 'step' || fx.kind === 'turn') && prefs.moveMotion === 'smooth') {
      const k = t / GLIDE_MS;
      if (k >= 1) return void (this.fx = null);
      this.drawGlide(fx, k);
    } else if (fx.kind === 'step' || fx.kind === 'turn') {
      const k = t / MOVE_COOLDOWN;
      if (k >= 1) return void (this.fx = null);
      ctx.fillStyle = `rgba(0,0,0,${(fx.kind === 'turn' ? 0.5 : 0.35) * (1 - k)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (fx.kind === 'encounter') {
      // No flashing (it can hurt players sensitive to flicker): the view darkens in one smooth sweep,
      // with a red glow closing in from the edges.
      const k = t / 700;
      if (k >= 1) return void (this.fx = null);
      const ease = k * k * (3 - 2 * k);
      const glow = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * (0.75 - 0.5 * ease), VIEW_W / 2, VIEW_H / 2, VIEW_W * 0.75);
      glow.addColorStop(0, 'rgba(60,0,0,0)');
      glow.addColorStop(1, `rgba(90,10,6,${0.75 * ease})`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = `rgba(0,0,0,${0.55 * ease})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (t > 260) {
      this.fx = null;
    }
  }

  /** Keeps a copy of the view as it is now, to glide from after the coming step or turn. */
  private keepView(): void {
    const src = this.view.canvas;
    if (this.before.width !== src.width || this.before.height !== src.height) {
      this.before.width = this.current.width = src.width;
      this.before.height = this.current.height = src.height;
    }
    const g = this.before.getContext('2d')!;
    g.clearRect(0, 0, src.width, src.height);
    g.drawImage(src, 0, 0);
  }

  /**
   * The glide after a step or turn (k from 0 to 1): turning pans the old view out and the new one in, a step
   * forward grows the old view as you walk into it, a step back shrinks the new one into place, a side-step slides.
   */
  private drawGlide(fx: ViewFx, k: number): void {
    const ctx = this.view;
    const { width: w, height: h } = ctx.canvas;
    const ease = 1 - (1 - k) * (1 - k) * (1 - k);
    const cur = this.current.getContext('2d')!;
    cur.clearRect(0, 0, w, h);
    cur.drawImage(ctx.canvas, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const right = fx.right ?? 0;
    const forward = fx.forward ?? 0;
    if (fx.kind === 'turn' || (right && !forward)) {
      // Turning moves the whole view; a side-step only part of the way, fading across.
      const span = fx.kind === 'turn' ? w : w * 0.3;
      const dir = right > 0 ? -1 : 1;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = fx.kind === 'turn' ? 1 : ease;
      ctx.drawImage(this.current, -dir * span * (1 - ease), 0);
      ctx.globalAlpha = fx.kind === 'turn' ? 1 : 1 - ease;
      ctx.drawImage(this.before, dir * span * ease, 0);
    } else {
      const zoomed = (img: HTMLCanvasElement, scale: number, alpha: number) => {
        ctx.globalAlpha = alpha;
        ctx.drawImage(img, (w - w * scale) / 2, (h - h * scale) / 2, w * scale, h * scale);
      };
      // A step rises and dips a little, like walking (Settings, Step sway): the whole view moves up and back, a
      // touch enlarged so no edge ever shows.
      if (prefs.stepSway) {
        const lift = Math.sin(Math.PI * k);
        const grow = 1 + 0.032 * lift;
        ctx.translate(w / 2, h / 2 - lift * h * 0.014);
        ctx.scale(grow, grow);
        ctx.translate(-w / 2, -h / 2);
        ctx.drawImage(this.current, 0, 0);
      }
      if (forward > 0) {
        zoomed(this.before, 1 + 0.35 * ease, 1 - ease);
      } else {
        ctx.drawImage(this.before, 0, 0);
        zoomed(this.current, 1.35 - 0.35 * ease, ease);
      }
    }
    ctx.restore();
  }

  shakeView(): void {
    this.fx = { kind: 'shake', start: this.now };
  }

  // ── Input ──────────────────────────────────────────────────────────────────

  private onKey(key: string): boolean {
    if ((key === 'p' || key === 'P') && this.canPhoto()) {
      void this.takePhoto();
      return true;
    }
    switch (this.mode) {
      case 'title':
      case 'overlay':
        return this.overlayMenu?.handleKey(key) ?? false;
      case 'combat':
        return this.combatView?.handleKey(key) ?? false;
      case 'story':
        return this.storyKey(key);
      case 'editor':
        return this.mapEditor?.handleKey(key) ?? false;
      case 'drafting':
        return this.designer?.handleKey(key) ?? false;
      case 'town':
        if (key === 'h' || key === 'H') {
          this.showHelp(() => {
            this.closeOverlay();
            this.enterTown();
          });
          return true;
        }
        return this.town.menu?.handleKey(key) ?? false;
      case 'explore':
        return this.exploreKey(key);
      case 'busy':
        return true;
    }
  }

  private exploreKey(key: string): boolean {
    const k = movementKey(key.length === 1 ? key.toLowerCase() : key);
    if (this.coop) return this.coopKey(k);
    const move = (fn: () => void) => {
      if (this.now - this.lastMove < MOVE_COOLDOWN) return true;
      this.lastMove = this.now;
      fn();
      return true;
    };
    switch (k) {
      case 'ArrowUp':
      case 'w':
        return move(() => this.step(1, 0));
      case 'ArrowDown':
      case 's':
        return move(() => this.step(-1, 0));
      case 'ArrowLeft':
      case 'a':
        return move(() => this.turn(-1));
      case 'ArrowRight':
      case 'd':
        return move(() => this.turn(1));
      case 'q':
        return move(() => this.step(0, -1));
      case 'e':
        return move(() => this.step(0, 1));
      case ' ':
      case 'Enter':
        this.handleStep(this.game.interact());
        this.updateHud();
        return true;
      case 'c':
      case 'Escape':
        this.openMenu();
        return true;
      case 'm':
        this.showMapOverlay();
        return true;
      case 'r':
        this.patchUpParty();
        return true;
      case 'h':
        this.showHelp(() => {
          this.closeOverlay();
          this.enterExplore();
        });
        return true;
    }
    return false;
  }

  /** Exploring on an expedition: moves go to the server. */
  private coopKey(k: string): boolean {
    const coop = this.coop!;
    const moves: Record<string, Parameters<CoopSession['exploreKey']>[0]> = {
      ArrowUp: { type: 'step', forward: 1, right: 0 },
      w: { type: 'step', forward: 1, right: 0 },
      ArrowDown: { type: 'step', forward: -1, right: 0 },
      s: { type: 'step', forward: -1, right: 0 },
      ArrowLeft: { type: 'turn', delta: -1 },
      a: { type: 'turn', delta: -1 },
      ArrowRight: { type: 'turn', delta: 1 },
      d: { type: 'turn', delta: 1 },
      q: { type: 'step', forward: 0, right: -1 },
      e: { type: 'step', forward: 0, right: 1 },
      ' ': { type: 'interact' },
      Enter: { type: 'interact' },
    };
    const action = moves[k];
    if (action) {
      if (this.now - this.lastMove < MOVE_COOLDOWN) return true;
      this.lastMove = this.now;
      coop.exploreKey(action);
      return true;
    }
    switch (k) {
      case 'c':
      case 'Escape':
        this.openMenu();
        return true;
      case 'm':
        this.showMapOverlay();
        return true;
      case 'h':
        this.showHelp(() => {
          this.closeOverlay();
          this.enterExplore();
        });
        return true;
    }
    return false;
  }

  // ── Title & game flow ──────────────────────────────────────────────────────

  showTitle(notice?: string): void {
    audio.music(themeFor({ location: 'title' }));
    this.game = Game.newGame(1); // background scenery only
    this.titleGame = this.game;
    this.showSide('town');
    this.town.show();
    this.updateHud();
    // No party yet on the title screen: the cards fill in as adventurers swear the oath.
    this.party.render([]);
    const hasSave = readSave() !== null;
    const menu = new ListMenu(
      [
        { label: 'New Game', onSelect: () => this.newGame() },
        { label: 'Continue', disabled: !hasSave, onSelect: () => this.loadSave() },
        ...(isMaker() ? [{ label: 'Drafting Table', onSelect: () => this.showDesigner() }] : []),
        { label: 'How to Play', onSelect: () => this.showHelp(() => this.showTitle()) },
        { label: 'Settings', onSelect: () => this.settings(() => this.showTitle()) },
        { label: 'Feedback', onSelect: () => this.showFeedback(() => this.showTitle()) },
        ...(STEAM_URL ? [{ label: 'Wishlist on Steam', onSelect: () => window.open(STEAM_URL, '_blank', 'noopener') }] : []),
        { label: 'Discord', onSelect: () => window.open(DISCORD_URL, '_blank', 'noopener') },
        { label: 'Privacy & Terms', onSelect: () => window.open('privacy.html', '_blank', 'noopener') },
        { label: 'Credits', onSelect: () => window.open('credits.html', '_blank', 'noopener') },
      ],
      { startIndex: hasSave ? 1 : 0 },
    );
    const screen = el('div', { className: 'title-screen' }, [
      el('div', { className: 'playtest-badge' }, [
        el('strong', { text: 'Early playtest' }),
        el('span', { text: `Chapters I to ${CHAPTERS[CHAPTERS.length - 1].numeral} are open. Saves may be reset before release. Found a bug or have an idea? Use Feedback here or in the menu (Options).` }),
      ]),
      el('div', { className: 'logo', text: 'YGDRASSIL' }),
      el('div', { className: 'tagline', text: 'The road to Asgard runs through Ymir' }),
      el('div', { className: 'panel dialog' }, [menu.el]),
      ...(notice ? [el('div', { className: 'title-notice panel', text: notice })] : []),
      el('div', { className: 'title-foot', text: 'Arrow keys / WASD to move · Enter to confirm · Esc to go back' }),
      siteLink(),
    ]);
    this.openOverlay(screen, menu, 'title');
  }

  private newGame(): void {
    const founding = new Founding(
      {
        openOverlay: (content, menu) => this.openOverlay(content, menu),
        confirm: (title, text, yes, back) => this.confirm(title, text, yes, back),
        preview: (party) => this.party.render(party),
      },
      (party) => {
        this.game = Game.newGame(randomSeed(), party);
        milestone('partyFounded');
        this.save();
        this.closeOverlay();
        this.enterTown();
      },
      () => this.showTitle(),
    );
    milestone('newGame');
    noteFirstDay();
    founding.start();
  }

  private loadSave(): void {
    const data = readSave();
    if (!data) return;
    try {
      this.game = Game.load(data);
    } catch {
      // Keep the save as it is (it may load in a later version); a new game would replace it.
      this.showTitle('This save could not be loaded. It is kept for now; starting a new game will replace it.');
      return;
    }
    this.closeOverlay();
    noteReturn();
    this.resume();
    this.toast('Game loaded.');
    void this.syncDeeds();
  }

  save(): void {
    // Never let the title screen's scenery overwrite a real save.
    if (this.trial || this.game === this.titleGame) return;
    const data = (this.home ?? this.game).serialize();
    writeSave(data);
    // Signed in: keep the game with the account too (at most every two minutes), for other devices and the website.
    if (online.signedIn && !this.coop && Date.now() - this.lastCloudSave > 120_000) {
      this.lastCloudSave = Date.now();
      void online.uploadSave(data).catch(() => undefined);
    }
  }

  private lastCloudSave = 0;
  /** The menu row to put the cursor on when the menu is drawn again. */
  private packFocus: string | null = null;
  /** What the Save row says just after saving. */
  private savedNote: { at: number; text: string; long: string } | null = null;

  /**
   * Leave the game for the website. In town the game is saved first; in the Rootdeep, what happened since the last
   * stair or spring is lost (as with Quit to title). From itch.io the website opens in a new tab instead.
   */
  private homepageItem(inTown: boolean, back: () => void): MenuItem {
    const itch = __BUILD__.endsWith('-itch');
    const go = () => {
      if (itch) {
        window.open('https://www.ygdrassilgame.com/?from=itch', '_blank', 'noopener');
        return back();
      }
      if (inTown) this.save();
      location.href = './';
    };
    return {
      label: 'Quit to homepage',
      description: itch ? 'Opens ygdrassilgame.com in a new tab: the world, classes, devlog and your Wayfinder page.' : inTown ? 'Saves, then goes to the website: the world, classes, devlog and your Wayfinder page.' : 'Go to the website. In the Rootdeep, anything since your last save is lost.',
      onSelect: () => (itch || inTown ? go() : this.confirm('Quit to homepage', 'Go to the website? Anything since your last save is lost.', go, back)),
    };
  }

  /** The Save row in the menu: saves (also to the account when signed in) and says so right there in the menu. */
  private async manualSave(): Promise<void> {
    this.save();
    audio.play('menuSelect');
    const show = (text: string, long: string) => {
      this.savedNote = { at: Date.now(), text, long };
      this.packFocus = 'Save';
      if (this.mode === 'overlay' && this.menuTab === 'options') this.openPack('options');
    };
    if (!online.signedIn) return show('✓ Saved', 'Saved on this device.');
    show('Saving…', 'Saved on this device; now keeping it with your account…');
    try {
      await online.uploadSave((this.home ?? this.game).serialize());
      this.lastCloudSave = Date.now();
      show('✓ Saved', 'Saved on this device and with your account.');
    } catch {
      show('✓ Saved', 'Saved on this device. Your account could not be reached just now; it will be kept there next time.');
    }
  }

  loadSaveData(data: string): boolean {
    try {
      this.game = Game.load(data);
      return true;
    } catch {
      return false;
    }
  }

  /** Back to the town menu or the dungeon, wherever the party is. */
  private resume(): void {
    if (this.game.state.location === 'town') this.enterTown();
    else this.enterExplore();
  }

  enterTown(): void {
    audio.music(themeFor({ location: 'town' }));
    this.mode = 'town';
    this.showSide('town');
    this.message.classList.add('hidden');
    this.town.show();
    this.updateHud();
    if (this.game !== this.titleGame && !this.coop && ravenBadge(this.game).endsWith('back')) this.toast('The ravens are back: news waits at the Oath Hall.');
    if (this.game !== this.titleGame && !this.coop && !this.trial) {
      const game = this.game;
      void claimRenown(game).then((r) => {
        if (!r || this.game !== game) return;
        this.save();
        this.updateHud();
        const gold = r.gold ? ` +${r.gold} G` : '';
        this.toast(`Your runestones were heeded ${r.heeds} time${r.heeds === 1 ? '' : 's'}.${gold}`, 4000);
      });
    }
    // Sigrid buys the maps of floors walked nearly end to end, on coming home.
    if (this.game !== this.titleGame && !this.coop && !this.trial) {
      const sale = sellMaps(this.game);
      if (sale.floors.length) {
        this.save();
        this.updateHud();
        const names = sale.floors.map((f) => FLOORS[f].name);
        this.toast(`Sigrid bought your map${names.length > 1 ? 's' : ''} of ${names.join(', ')}: +${sale.gold} G`, 5000);
        this.town.show();
      }
    }
    const tips = () => this.townTips();
    // Scenes waiting in town play one after the other.
    const story = (): void => {
      if (!pendingScene(this.game, 'town')) return tips();
      // The end of the last chapter there is so far: a "to be continued" with the party's numbers.
      this.playStory('town', (id) => (id === LAST_CHAPTER_END ? this.showCredits() : story()));
    };
    story();
  }

  /** Tips for the town, each shown once: the town itself, then whatever has come up. */
  private townTips(): void {
    const s = this.game.state;
    const back = () => {
      this.closeOverlay();
      this.mode = 'town';
    };
    // Tips noticed out of a fight (a deed earned in town, say) are shown here too, rather than on the next descent.
    const queue = ['town', ...this.nextNoticed()];
    if (s.party.some((m) => unspentPoints(m) > 0)) queue.push('skillPoints');
    if ((s.inventory.oathToken ?? 0) > 0) queue.push('oath');
    if (s.deepest >= 1) queue.push('maps');
    this.tips(queue, back);
  }

  enterDungeon(): void {
    this.enterExplore();
  }

  openHornstone(): void {
    void this.hornstone.open();
  }

  enterExplore(): void {
    audio.music(themeFor({ location: 'dungeon', floor: this.trial ? this.trial.floors[this.game.state.floor]?.monsters ?? 0 : this.game.state.floor }));
    // Load this floor's monster art before the first fight.
    const def = this.game.floorDef;
    const ids = [...def.encounters.flatMap((e) => e.enemies), ...(def.boss ?? []), ...def.prowlers.flatMap((p) => p.enemies)];
    preload([...[...new Set(ids)].map((id) => `monsters/${id}.webp`)]);
    this.mode = 'explore';
    this.showSide('explore');
    this.message.classList.add('hidden');
    this.updateHud();
    // The story belongs to your own hall; expeditions skip it.
    if (this.coop) return;
    if (!this.trial && !this.wyrd) {
      milestone('firstDescent');
      if (this.game.state.floor === 5) milestone('chapter2');
      if (this.game.state.floor === 1) milestone('floor2');
      if (this.game.state.floor === 2) milestone('floor3');
    }
    const tips = () => {
      const queue = ['firstStep', ...this.nextNoticed()];
      if (def.prowlers.length) queue.push('prowler');
      if (this.game.state.floor >= 1 && !this.trial && !this.wyrd) queue.push('photo');
      if (this.game.state.floor > 0 && this.game.state.floor % FLOORS_PER_CHAPTER === 0 && !this.trial && !this.wyrd) queue.push('chapterHome');
      if (def.boss && !this.game.progress.bossDefeated) queue.push('boss');
      this.tips(queue, () => {
        this.closeOverlay();
        this.mode = 'explore';
      });
    };
    if (pendingScene(this.game, 'floor')) this.playStory('floor', tips);
    else tips();
  }

  // ── Tips ───────────────────────────────────────────────────────────────────

  private resumeExplore(): void {
    this.closeOverlay();
    this.mode = 'explore';
  }

  /** Tips noticed during a fight, shown once the party is exploring again. */
  private tipQueue: string[] = [];

  /**
   * The one noticed tip to show at this calm moment (the others wait for the next): a new player gets one short tip at
   * a time, not a stack of them after their first fight.
   */
  private nextNoticed(): string[] {
    const seen = this.game.state.tips ?? [];
    this.tipQueue = this.tipQueue.filter((id) => !seen.includes(id));
    const next = this.tipQueue.shift();
    return next ? [next] : [];
  }

  /** Remembers a tip to show at the next calm moment (used during fights). */
  noticeTip(id: string): void {
    if (!this.tipQueue.includes(id)) this.tipQueue.push(id);
  }

  /** Shows the tips in `ids` that have not been seen yet, one after another, then calls `then`. */
  tips(ids: string[], then: () => void): void {
    const s = this.game.state;
    const next = ids.find((id) => !s.tips?.includes(id) && TIP_BY_ID[id]);
    if (!next || this.coop || this.trial || s.tipsOff) return then();
    (s.tips ??= []).push(next);
    this.save();
    this.showTip(TIP_BY_ID[next], 0, () => this.tips(ids, then), true);
  }

  /** One tip, page by page. `live` tips offer to switch tips off; tips read from the Guidebook do not. */
  showTip(tip: TipDef, page: number, then: () => void, live = false): void {
    const last = page === tip.pages.length - 1;
    const items: MenuItem[] = [
      { label: last ? 'Got it' : 'Next', onSelect: () => (last ? then() : this.showTip(tip, page + 1, then, live)) },
    ];
    if (live) {
      items.push({
        label: 'No more tips',
        description: 'Stop showing tips. You can read them all in the Guidebook, and switch them back on in Settings.',
        onSelect: () => {
          this.game.state.tipsOff = true;
          this.save();
          then();
        },
      });
    }
    const menu = new ListMenu(items, { onCancel: () => then() });
    this.openOverlay(
      el('div', { className: 'panel dialog wide tip' }, [
        el('h2', { text: tip.title }),
        npcSays(tip.speaker, tip.pages[page]),
        el('p', { className: 'tip-page', text: tip.pages.length > 1 ? `${page + 1} / ${tip.pages.length}` : '' }),
        menu.el,
      ]),
      menu,
    );
  }

  /** Every tip, to read again. */
  /** Where the player is, sent along with bug and crash reports. */
  reportContext(): Record<string, unknown> {
    const screen = `${window.innerWidth}x${window.innerHeight}`;
    // On the title screen the game behind it is only scenery: don't report its party.
    if (this.game === this.titleGame) return { location: 'title', screen };
    const s = this.game.state;
    return {
      mode: this.mode,
      location: s.location,
      floor: s.floor,
      pos: [s.x, s.y],
      levels: s.party.map((m) => `${m.classId} ${m.level}`),
      battles: s.battles,
      minutesPlayed: Math.round((s.playSeconds ?? 0) / 60),
      coop: !!this.coop,
      screen,
    };
  }

  /** Send a bug report or an idea to the makers. */
  showFeedback(back: () => void): void {
    const kinds: [ReportKind, string, string][] = [
      ['bug', 'Report a bug', 'Something broke, looks wrong, or did not do what you expected.'],
      ['idea', 'Share an idea', 'Something you would like to see, or change.'],
      ['other', 'Something else', 'Praise, questions, anything.'],
    ];
    const menu = new ListMenu(
      [
        ...kinds.map(([kind, label, description]) => ({ label, description, onSelect: () => this.writeFeedback(kind, label, back) })),
        { label: 'Back', onSelect: back },
      ],
      { onCancel: back },
    );
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(
      el('div', { className: 'panel dialog' }, [
        el('h2', { text: 'Feedback' }),
        el('p', { text: 'Your message goes straight to the makers, with where you are in the game, your screen size and browser type. See Privacy & Terms on the title screen.' }),
        menu.el,
        desc,
      ]),
      menu,
    );
  }

  private writeFeedback(kind: ReportKind, title: string, back: () => void): void {
    const input = el('textarea', { className: 'feedback-input' });
    input.maxLength = 4000;
    const contact = el('input', { className: 'feedback-contact' });
    contact.maxLength = 80;
    contact.placeholder = 'Your name or Reddit/itch name (optional)';
    contact.addEventListener('keydown', (e) => e.stopPropagation());
    input.placeholder = kind === 'bug' ? 'What happened? What did you expect?' : 'Tell us...';
    const status = el('p', { className: 'form-error' });
    let sending = false;
    const send = async () => {
      const text = input.value.trim();
      if (text.length < 3) return void (status.textContent = 'Write a few words first.');
      if (sending) return;
      sending = true;
      status.textContent = 'Sending...';
      const ok = await sendReport(kind, text, this.reportContext(), contact.value);
      sending = false;
      if (!ok) return void (status.textContent = 'Could not send it. Check your connection and try again.');
      back();
      this.toast('Thank you! Your message was sent.');
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') this.showFeedback(back);
    });
    const menu = new ListMenu(
      [
        { label: 'Send', onSelect: () => void send() },
        { label: 'Back', onSelect: () => this.showFeedback(back) },
      ],
      { onCancel: () => this.showFeedback(back) },
    );
    const why = el('p', { className: 'feedback-why', text: 'Leave a name if you would like a reply, or to be thanked on the Wayfinders\' Stone in Lindholm. Only the makers see it.' });
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: title }), input, contact, why, status, menu.el]), menu);
    input.focus();
  }

  /** The bestiary: monsters met so far, one page each. */
  showBestiary(back: () => void, start = 0): void {
    const book = this.game.state.bestiary ?? {};
    const rows = bestiaryOrder();
    const seen = rows.filter((r) => book[r.def.id]?.seen).length;
    const items: MenuItem[] = rows.map((r, i) => {
      const e = book[r.def.id];
      if (!e?.seen) return { label: '???', detail: '', description: `Not met yet. Lives on floor ${r.floors.join(', ')}.`, disabled: true, onSelect: () => {} };
      const tag = r.kind === 'boss' ? ' ♛' : r.kind === 'prowler' ? ' ☠' : '';
      return {
        label: `${r.def.name}${tag}`,
        detail: e.defeated ? `×${e.defeated}` : 'seen',
        description: `Floor ${r.floors.join(', ')} · ${e.defeated ? `defeated ${e.defeated}` : 'not defeated yet'}`,
        onSelect: () => this.showBeast(r.def.id, () => this.showBestiary(back, i)),
      };
    });
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back, startIndex: start });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(
      el('div', { className: 'panel dialog wide' }, [el('h2', { text: 'Bestiary' }), el('p', { className: 'gold-line', text: `${seen} of ${rows.length} monsters met` }), menu.el, desc]),
      menu,
    );
  }

  private showBeast(id: string, back: () => void): void {
    const row = bestiaryOrder().find((r) => r.def.id === id)!;
    const def = row.def;
    const e = this.game.state.bestiary?.[id];
    const known = (e?.defeated ?? 0) > 0;
    const pic = el('img', { className: 'beast-pic' });
    pic.src = `art/monsters/${id}.webp`;
    pic.alt = def.name;
    const lines: HTMLElement[] = [];
    const kind = row.kind === 'boss' ? 'Guardian of the chapter' : row.kind === 'prowler' ? 'Prowler: roams the floor, best avoided' : 'Monster';
    lines.push(el('p', { text: `${kind} · floor ${row.floors.join(', ')} · met ${e?.seen ?? 0}, defeated ${e?.defeated ?? 0}` }));
    if (BEAST_LORE[id]) lines.push(el('p', { className: 'beast-lore', text: BEAST_LORE[id] }));
    const WORDS = { weak: 'weak!', resists: 'resists', normal: 'normal', unknown: '?' } as const;
    lines.push(
      el('div', { className: 'beast-elements' }, ELEMENTS.map((x) => {
        const k = elementKnown(def, e, x);
        const chip = el('span', { className: `beast-el ${k}`, text: `${ELEMENT_NAMES[x]}: ${WORDS[k]}` });
        const img = el('img', { className: 'el-icon' });
        img.src = elementIcon(x);
        chip.prepend(img);
        return chip;
      })),
    );
    if (known) {
      lines.push(el('p', { text: `HP ${def.hp} · ATK ${def.atk} · DEF ${def.def} · MAG ${def.mag} · RES ${def.res} · SPD ${def.spd}${def.ranged ? ' · reaches the back row' : ''}` }));
      if (def.skills?.length) lines.push(el('p', { text: `Uses: ${def.skills.map((x) => x.name).join(', ')}` }));
      const leaves = [def.material && MATERIALS[def.material.id]?.name, def.drop && ITEMS[def.drop.item]?.name].filter(Boolean);
      if (leaves.length) lines.push(el('p', { text: `Leaves behind: ${leaves.join(', ')}` }));
    } else {
      lines.push(el('p', { className: 'muted', text: 'Defeat one to learn its strength and what it leaves behind. Weaknesses show as you try each element on it.' }));
    }
    const menu = new ListMenu([{ label: 'Back', onSelect: back }], { onCancel: back });
    this.openOverlay(el('div', { className: 'panel dialog wide beast' }, [el('h2', { text: def.name }), pic, ...lines, menu.el]), menu);
  }

  showGuidebook(back: () => void, start = 0): void {
    const items: MenuItem[] = TIPS.map((tip, i) => ({
      label: tip.title,
      detail: this.game.state.tips?.includes(tip.id) ? '' : 'new',
      onSelect: () => this.showTip(tip, 0, () => this.showGuidebook(back, i)),
    }));
    items.push({
      label: this.game.state.tipsOff ? 'Tips: off' : 'Tips: on',
      description: 'Whether tips appear when something new comes up.',
      onSelect: () => {
        this.game.state.tipsOff = !this.game.state.tipsOff;
        this.save();
        this.showGuidebook(back, items.length - 2);
      },
    });
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back, startIndex: start });
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: 'Guidebook' }), menu.el]), menu);
  }

  // ── Expeditions ────────────────────────────────────────────────────────────

  startExpedition(row: ExpeditionRow): void {
    if (this.coop) return;
    this.closeOverlay();
    this.home = this.game;
    this.coop = new CoopSession(this, row.id, row.code, row.state);
    this.coop.start();
    this.toast(this.coop.isLeader ? 'You lead the way. The others follow your steps.' : `${this.coop.leaderName} leads the way.`);
  }

  get partyOwners(): string[] | undefined {
    return this.coop?.owners;
  }

  viewFx(kind: 'step' | 'turn' | 'bump' | 'encounter'): void {
    this.fx = { kind, start: this.now };
  }

  forceCombatRound(): void {
    this.combatView?.forceRound();
  }

  finishExpedition(row: ExpeditionRow | null): void {
    const coop = this.coop;
    this.coop = null;
    this.combatView = null;
    this.game = this.home ?? this.game;
    this.home = null;
    const state = row?.state;
    const share = state?.phase === 'ended' ? state.result?.shares.find((s) => s.user === online.userId) : undefined;
    let body: HTMLElement[];
    if (row && state && share) {
      this.game.state.claimed = [...(this.game.state.claimed ?? []), row.id];
      body = shareLines(this.game, share, state);
    } else {
      body = [el('p', { text: 'You head home. Your adventurer stays with the others; collect their share at the Hornstone once the expedition is over.' })];
    }
    this.save();
    audio.music(null);
    audio.play(state?.result?.reason === 'wiped' ? 'defeat' : 'stairs');
    const done = () => {
      this.closeOverlay();
      this.enterTown();
    };
    const menu = new ListMenu([{ label: 'Back to Lindholm', onSelect: done }], { onCancel: done });
    const title = state?.result?.reason === 'wiped' ? 'The expedition has fallen' : coop && state?.phase === 'ended' ? 'Home again' : 'You left the expedition';
    this.showSide('town');
    this.updateHud();
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: title }), ...body, menu.el]), menu);
  }



  // ── Help & credits ─────────────────────────────────────────────────────────

  showHelp(back: () => void): void {
    const section = (title: string, rows: [string, string][]) =>
      el('div', { className: 'help-section' }, [
        el('h3', { text: title }),
        ...rows.map(([k, v]) => el('div', { className: 'help-row' }, [el('span', { className: 'help-key', text: k }), el('span', { text: v })])),
      ]);
    const menu = new ListMenu([{ label: 'Close', onSelect: back }], { onCancel: back });
    const touch = TOUCH || document.body.classList.contains('phone');
    const controls = touch
      ? [
          section('Exploring', [
            ['▲ ▼', 'Step forward or back'],
            ['↶ ↷', 'Turn left or right'],
            ['⇠ ⇢', 'Side-step'],
            ['Swipe', 'Up/down on the view to walk, sideways to turn'],
            ['Act', 'Open chests, drink from springs, gather'],
            ['Map', 'Draw walls, marks and notes on your map'],
            ['Menu', 'Party, Bag, Journal and Options: skills, items, the map, settings, feedback'],
          ]),
          section('Fighting', [
            ['Commands', 'Tap one, then a target'],
            ['Back', 'Undo the previous member\'s choice'],
            ['Tap', 'During a round: speed it up'],
            ['Repeat', 'Everyone does what they did last round'],
            ['Auto', 'The party fights on its own; tap to stop'],
          ]),
        ]
      : [
          section('Exploring', [
            ['↑ / W', 'Step forward'],
            ['↓ / S', 'Step back'],
            [prefs.strafeKeys ? '← → / Q E  ↶ ↷' : '← → / A D  ↶ ↷', 'Turn'],
            [prefs.strafeKeys ? 'A / D  ⇠ ⇢' : 'Q / E  ⇠ ⇢', 'Side-step'],
            ['Swipe', 'Up/down to walk, sideways to turn'],
            ['Space / Act', 'Open chests, drink from springs, gather'],
            ['M', 'Map: draw walls, marks and notes (1–9, 0 pick a tool, N a note)'],
            ['C / Esc', 'Menu: Party, Bag, Journal, Options'],
            ['R', 'Patch up: your healers mend the party with their SP'],
            ['P', 'Take a picture to save or share (also in a fight and in town)'],
            ['H', 'This help'],
          ]),
          section('Fighting', [
            ['↑↓ Enter', 'Choose a command for each member'],
            ['← →', 'Pick a target'],
            ['Esc', 'Back to the previous member'],
            ['Enter', 'Speed up the round'],
            ['R', 'Repeat last round'],
            ['O', 'Auto battle (Esc or tap to stop)'],
          ]),
        ];
    this.openOverlay(
      el('div', { className: 'panel dialog wide help' }, [
        el('h2', { text: 'How to Play' }),
        el('div', { className: 'help-grid' }, [
          ...controls,
          section('Tips', [
            ['Rows', 'The back row takes and deals less melee damage. Archers fight fine from anywhere.'],
            ['Weakness', 'Most monsters fear one element. Big yellow numbers mean you found it.'],
            ['Danger orb', 'Blue, yellow, red: the next fight is getting close.'],
            ['Patch up', 'Menu, Party: your healers mend everyone with their own SP in one go.'],
            ['Prowlers', 'Glowing silhouettes on deep floors. Avoid them until you are strong.'],
            ['Town', 'Rest at the Inn, sell materials, take requests from the Notice Board.'],
          ]),
        ]),
        menu.el,
      ]),
      menu,
    );
  }

  private showCredits(): void {
    const s = this.game.state;
    const quests = Object.values(s.quests).filter((q) => q.status === 'done').length;
    const close = () => {
      this.closeOverlay();
      this.enterTown();
    };
    const menu = new ListMenu([{ label: 'Return to Lindholm', onSelect: close }], { onCancel: close });
    this.openOverlay(
      el('div', { className: 'title-screen credits' }, [
        el('div', { className: 'logo', text: 'YGDRASSIL' }),
        el('div', { className: 'tagline', text: 'The road to Asgard runs through Ymir' }),
        el('p', { className: 'credits-line', text: `End of Chapter ${LAST_CHAPTER.numeral}, ${LAST_CHAPTER.name}. The road goes on.` }),
        el('p', { className: 'credits-line big', text: 'To be continued' }),
        el('p', { className: 'credits-line small', text: 'The next chapter is being written. Your Wayfinders, your choices and your map will be waiting.' }),
        el('div', { className: 'rewards' }, [
          el('span', { text: 'Party' }), el('span', { className: 'v', text: s.party.map((m) => `${m.name} Lv ${m.level}`).join(', ') }),
          el('span', { text: 'Steps taken' }), el('span', { className: 'v', text: String(s.steps) }),
          el('span', { text: 'Battles fought' }), el('span', { className: 'v', text: String(s.battles) }),
          el('span', { text: 'Requests completed' }), el('span', { className: 'v', text: `${quests}` }),
          el('span', { text: 'Gold' }), el('span', { className: 'v', text: `${s.gold} G` }),
        ]),
        el('p', { className: 'credits-line small', text: 'A game by Rudy van Tuijn · story by Thijs · built with Claude' }),
        el('div', { className: 'panel dialog' }, [menu.el]),
      ]),
      menu,
    );
  }

  // ── Story ──────────────────────────────────────────────────────────────────

  /** Plays the next unseen story scene for this moment, then calls `then`. */
  private playStory(when: 'town' | 'floor' | 'victory', then: (sceneId?: string) => void): void {
    const scene = pendingScene(this.game, when);
    if (!scene) {
      if (when === 'victory') then();
      return;
    }
    markSeen(this.game, scene.id);
    if (scene.image) sprite(scene.image);
    this.storyImage = scene.image;
    this.playLines(scene.lines, () => {
      this.storyImage = undefined;
      if (scene.choice && !this.game.state.choices?.[scene.id]) this.tips(['choice'], () => this.storyChoice(scene, () => then(scene.id)));
      else then(scene.id);
    });
  }

  /** Shows story lines one box at a time, then calls `then`. */
  private playLines(lines: StoryLine[], then: () => void): void {
    const box = el('div', { className: 'story-box panel' });
    box.addEventListener('click', () => this.storyKey('Enter'));

    this.viewWrap.appendChild(box);
    this.story = { lines, index: 0, shown: 0, then, box };
    this.mode = 'story';
    this.toastEl.classList.add('hidden');
    this.showStoryLine();
  }

  /** The choice at the end of a scene. It cannot be skipped; what was chosen is said, then the story goes on. */
  private storyChoice(scene: StoryScene, then: () => void): void {
    const choice = scene.choice!;
    const items: MenuItem[] = choice.options.map((o) => ({
      label: o.label,
      onSelect: () => {
        this.closeOverlay();
        choose(this.game, scene.id, o.id);
        this.save();
        this.playLines(o.reply, then);
      },
    }));
    const menu = new ListMenu(items);
    this.openOverlay(
      el('div', { className: 'panel dialog story-choice' }, [
        el('h2', { text: scene.title }),
        el('p', { text: choice.prompt }),
        el('p', { className: 'muted', text: 'This choice will be remembered.' }),
        menu.el,
      ]),
      menu,
    );
  }

  /** The Chronicle: every scene seen so far, to read again, with the choices made. */
  showChronicle(back: () => void, start = 0): void {
    const seen = STORY.filter((sc) => this.game.state.story.includes(sc.id));
    const items: MenuItem[] = seen.map((sc, i) => {
      const picked = sc.choice?.options.find((o) => o.id === this.game.state.choices?.[sc.id]);
      return {
        label: sc.title,
        detail: picked ? '◆' : '',
        description: picked ? `You chose: ${picked.label}.` : '',
        onSelect: () => {
          this.closeOverlay();
          this.playLines([...sc.lines, ...(picked?.reply ?? [])], () => this.showChronicle(back, i));
        },
      };
    });
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back, startIndex: Math.min(start, items.length - 1) });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: 'Chronicle' }), menu.el, desc]), menu);
  }

  private showStoryLine(): void {
    const st = this.story!;
    const line = st.lines[st.index];
    st.box.innerHTML = '';
    st.box.classList.toggle('narrator', !line.speaker);
    if (line.speaker) {
      const portrait = el('canvas', { className: 'story-portrait' });
      portrait.width = portrait.height = 192;
      drawPortrait(portrait.getContext('2d')!, 192, npcFromName(line.speaker) ?? 'sigrid', line.speaker, '#8aa0c0');
      st.box.append(portrait);
    }
    const text = el('div', { className: 'story-text' });
    const body = el('p');
    if (line.speaker) text.append(el('div', { className: 'story-speaker', text: line.speaker }));
    text.append(body, el('div', { className: 'story-more', text: st.index < st.lines.length - 1 ? '▼' : '■' }));
    st.box.append(text);
    // A Skip button ends the scene (Escape does the same on a keyboard).
    const skip = el('button', { className: 'story-skip', text: 'Skip ▸▸' });
    skip.addEventListener('click', (e) => {
      e.stopPropagation();
      this.storyKey('Escape');
    });
    st.box.append(skip);
    // Typewriter: reveal the line a few letters at a time.
    st.shown = 0;
    const step = () => {
      if (this.story !== st || st.lines[st.index] !== line) return;
      st.shown = Math.min(line.text.length, st.shown + TEXT_SPEED_STEP[prefs.textSpeed]);
      body.textContent = line.text.slice(0, st.shown);
      if (st.shown < line.text.length) window.setTimeout(step, 18);
    };
    step();
  }

  private storyKey(key: string): boolean {
    const st = this.story;
    if (!st) return false;
    if (key === 'Escape') {
      st.index = st.lines.length;
    } else if (key === 'Enter' || key === ' ' || key === 'z' || key === 'Z') {
      const line = st.lines[st.index];
      if (st.shown < line.text.length) {
        st.shown = line.text.length;
        st.box.querySelector('p')!.textContent = line.text;
        return true;
      }
      audio.play('menuMove');
      st.index += 1;
    } else {
      return true;
    }
    if (st.index >= st.lines.length) {
      st.box.remove();
      this.story = null;
      st.then();
    } else {
      this.showStoryLine();
    }
    return true;
  }

  updateHud(): void {
    const g = this.game;
    const inTown = g.state.location === 'town';
    this.floorName.textContent = inTown ? 'Lindholm' : g.floorDef.name;
    this.compass.classList.toggle('hidden', inTown);
    this.compass.textContent = DIR_NAMES[g.state.dir];
    for (const gold of this.townGrid.querySelectorAll('.town-gold')) gold.textContent = `${g.state.gold} G`;
    const level = g.dangerLevel;
    const color = level < 0.45 ? '#3fb6e8' : level < 0.75 ? '#e8c43f' : '#e8483f';
    this.dangerOrb.style.background = `radial-gradient(circle at 35% 30%, #fff, ${color} 55%, #000 120%)`;
    this.dangerOrb.style.color = color;
    this.goldEl.textContent = `${g.state.gold} G`;
    this.party.render(g.state.party, { owners: this.coop?.owners, frames: this.coop?.frames });
    if (this.coop && g.state.location === 'dungeon') this.runes.stepped(false);
    this.checkDeeds();
    this.keyHint.textContent = prefs.strafeKeys
      ? 'W S: walk · A D: side-step · Q E: turn · Space: act · M: map · Esc: menu'
      : 'W S: walk · A D: turn · Q E: side-step · Space: act · M: map · Esc: menu';
    this.updateActPrompt();
  }

  // ── The Wyrdweave ──────────────────────────────────────────────────────────

  /** Today's Wyrdweave, with the home party in a run of its own. The try is spent as soon as it starts. */
  startWyrd(): void {
    if (this.wyrd || this.coop || this.trial) return;
    const home = this.game;
    const now = clockNow();
    markWyrdStarted(home, now);
    this.save();
    const day = wyrdDayNumber(now);
    this.home = home;
    this.wyrd = { day, cleared: 0 };
    this.game = Game.wyrdRun(home, day, randomSeed());
    this.closeOverlay();
    this.enterExplore();
    this.applyWyrdFloor();
  }

  /** The rule of the floor the run is on: map drawing, how far the light reaches, healing. Told on arrival. */
  private applyWyrdFloor(): void {
    if (!this.wyrd || !this.home) return;
    const k = this.game.state.floor;
    const rule = wyrdDay(this.wyrd.day).rules[k];
    this.game.state.chartMode = rule.id === 'namelessDark' ? 'manual' : this.home.state.chartMode;
    this.corridor.viewDepth = wyrdViewDepth(rule) ?? null;
    this.noFieldHealing = rule.id === 'bloodless';
    this.updateHud();
    this.notice(`${this.game.floorDef.name}: ${rule.name}`, `${rule.text} Reach the way down for ${WYRD_REWARDS[k]} Wyrd Thread${WYRD_REWARDS[k] > 1 ? 's' : ''}.`);
  }

  /** The way down of a Wyrdweave floor: take the threads home, or go deeper. */
  private wyrdStairs(): void {
    const run = this.wyrd!;
    const k = this.game.state.floor;
    run.cleared = Math.max(run.cleared, k + 1);
    if (k >= 2) return this.endWyrd(false);
    const have = threadsFor(run.cleared, false);
    const next = wyrdDay(run.day).rules[k + 1];
    const menu = new ListMenu(
      [
        {
          label: 'Go deeper',
          description: `Floor ${['I', 'II', 'III'][k + 1]}: ${next.name}. ${next.text} Fall, and lose half your threads.`,
          onSelect: () => {
            this.closeOverlay();
            audio.play('stairs');
            this.game.descend();
            this.enterExplore();
            this.applyWyrdFloor();
          },
        },
        { label: `Take ${have} thread${have > 1 ? 's' : ''} home`, description: 'Back to Lindholm with what you have. Today\'s try ends here.', onSelect: () => this.confirmWyrdHome(have) },
      ],
      { onCancel: () => this.resumeExplore(), backRow: false },
    );
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: 'The way down' }), el('p', { text: `You have ${have} Wyrd Thread${have > 1 ? 's' : ''} on this run.` }), menu.el]), menu);
  }

  /** Going home ends today's try for good, so it asks once more (a quick Enter on the stairs should never end it). */
  private confirmWyrdHome(have: number): void {
    const menu = new ListMenu(
      [
        { label: 'No, not yet', onSelect: () => this.wyrdStairs() },
        { label: `Yes, go home with ${have} thread${have > 1 ? 's' : ''}`, onSelect: () => this.endWyrd(false) },
      ],
      { onCancel: () => this.wyrdStairs(), backRow: false },
    );
    this.openOverlay(
      el('div', { className: 'panel dialog' }, [el('h2', { text: 'End today\'s weave?' }), el('p', { text: 'Going home ends today\'s try: the Wyrdweave opens again tomorrow.' }), menu.el]),
      menu,
    );
  }

  /** The run is over: home with what was won (half the threads after a fall). */
  private endWyrd(fell: boolean): void {
    const run = this.wyrd;
    const home = this.home;
    if (!run || !home) return;
    const result: WyrdResult = bringWyrdHome(home, this.game, run.cleared, fell);
    this.wyrd = null;
    this.home = null;
    this.game = home;
    this.corridor.viewDepth = null;
    this.noFieldHealing = false;
    this.combatView = null;
    this.game.returnToTown();
    this.save();
    this.enterTown();
    const held = this.game.state.wyrd?.threads ?? 0;
    const lines = [
      fell ? 'Your party fell in the Wyrdweave and woke at the Well of Urd, half the threads slipping through their fingers.' : 'The Norns let you go.',
      `Floors cleared: ${result.cleared} of 3. Wyrd Threads brought home: ${result.threads} (you now hold ${held}).`,
      result.gold ? `Gold found: ${result.gold} G.` : '',
      'The Norns weave again at midnight.',
    ].filter(Boolean);
    const done = () => {
      this.closeOverlay();
      this.mode = 'town';
      this.town.show();
    };
    const share = wyrdShareText(run.day, result.cleared, fell, result.threads);
    const menu = new ListMenu(
      [
        { label: 'Continue', onSelect: done },
        {
          label: 'Copy my run to share',
          description: 'Copies a few lines about today\'s run (the rules, how far you got, your threads) to paste in the Discord or anywhere.',
          onSelect: () => void copyText(share).then((ok) => this.toast(ok ? 'Copied! Paste it in the Discord\'s #wyrdweave.' : 'Could not copy here, sorry.')),
        },
      ],
      { onCancel: done },
    );
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: 'Back from the Wyrdweave' }), ...lines.map((t) => el('p', { text: t })), menu.el]), menu);
  }

  /** Deeds earned just now: a medal slides in, and they are kept with the account when signed in. */
  private checkDeeds(): void {
    if (!this.game || this.game === this.titleGame || this.trial || this.coop || this.wyrd || !this.deedBanner) return;
    const fresh = checkDeeds(this.game, Date.now());
    if (!fresh.length) return;
    this.deedBanner.add(fresh);
    this.noticeTip('deeds');
    this.save();
    void this.syncDeeds();
  }

  /** Deeds kept with the account come into this save, and this save's deeds go to the account. */
  private async syncDeeds(): Promise<void> {
    const game = this.game;
    if (!game || game === this.titleGame || this.trial || !online.mayBeSignedIn) return;
    const remote = await online.loadDeeds().catch(() => null);
    if (!remote || this.game !== game) return;
    mergeDeeds(game, remote);
    const missing = Object.entries(game.state.deeds ?? {}).filter(([id]) => !remote[id]);
    if (missing.length) await online.saveDeeds(Object.fromEntries(missing)).catch(() => undefined);
  }

  /** The action button in the view: only there when there is something to do where the party stands. */
  private updateActPrompt(): void {
    const g = this.game;
    const action = g.state.location === 'dungeon' && this.mode === 'explore' ? g.actionHere() : null;
    this.actPrompt.classList.toggle('hidden', !action);
    if (!action) return;
    const what = action.kind === 'chest' ? 'Open the chest' : action.kind === 'gate' ? 'Open the root gate' : `${GATHER_KINDS[action.gather].verb} here`;
    this.actPrompt.textContent = TOUCH ? what : `${what}  [Space]`;
  }

  // ── Exploration ────────────────────────────────────────────────────────────

  private turn(delta: -1 | 1): void {
    audio.play('turn');
    this.keepView();
    this.game.turn(delta);
    this.fx = { kind: 'turn', start: this.now, right: delta };
    this.updateHud();
  }

  private step(forward: number, right: number): void {
    this.keepView();
    this.stepDir = { forward, right };
    const events = this.game.step(forward, right);
    for (const ev of events) this.handleStep(ev);
    this.updateHud();
    if (this.mode === 'explore' && !this.trial) this.runes.stepped(true);
    // The danger orb is explained the first time it turns yellow, when the player can see what it means.
    if (this.mode === 'explore' && !this.trial && !this.wyrd && this.game.dangerLevel >= 0.45 && !this.game.state.tips?.includes('danger')) {
      this.tips(['danger'], () => this.resumeExplore());
    }
  }

  private handleStep(ev: StepEvent): void {
    switch (ev.type) {
      case 'bump':
        audio.play('bump');
        this.fx = { kind: 'bump', start: this.now };
        return;
      case 'chestAhead':
        audio.play('bump');
        this.toast(ev.opened ? 'An empty chest.' : 'A chest! Press Space or Act to open it.');
        if (!ev.opened) this.tips(['chest'], () => this.resumeExplore());
        return;
      case 'nothing':
        return;
      case 'moved':
        audio.play('step');
        this.fx = { kind: 'step', start: this.now, ...this.stepDir };
        return;
      case 'chest':
        if (!this.coop && !this.trial && !this.wyrd) milestone('firstChest');
        audio.play('chest');
        this.toast(`Found ${describeLoot(ev.loot)} in the chest!`);
        if (ev.fragment) this.showFragment(ev.fragment, () => this.enterExplore());
        return;
      case 'emptyChest':
        this.toast('The chest is empty.');
        return;
      case 'link': {
        const to = this.game.floors[ev.floor].name;
        this.confirm(ev.down ? 'Stairs down' : 'Stairs up', ev.down ? `Descend to ${to}?` : `Climb up to ${to}?`, () => {
          audio.play('stairs');
          this.game.takeLink();
          this.save();
          this.enterExplore();
          this.toast(`${this.game.floorDef.name} — game saved.`);
        });
        return;
      }
      case 'gateOpened':
        audio.play('chest');
        this.save();
        this.toast('You pull the roots apart. This way stays open now.');
        this.tips(['gate'], () => this.resumeExplore());
        return;
      case 'gateSealed':
        audio.play('bump');
        this.toast('A root gate, grown shut. It can only be opened from the other side.');
        this.tips(['gate'], () => this.resumeExplore());
        return;
      case 'stairs':
        if (this.wyrd) return this.wyrdStairs();
        if (this.trial && this.game.isLastFloor) return this.confirm('Stairs down', 'Your chapter ends here. Head back to the drafting table?', () => this.endTrial());
        if (this.game.isLastFloor) return;
        this.confirm('Stairs down', `Descend to ${this.game.floors[this.game.state.floor + 1].name}?`, () => {
          audio.play('stairs');
          this.game.descend();
          this.save();
          this.enterExplore();
          this.toast(`${this.game.floorDef.name} — game saved.`);
        });
        return;
      case 'upstairs': {
        if (this.wyrd) {
          const threads = threadsFor(this.wyrd.cleared, false);
          return this.confirm('The way out', `Leave the Wyrdweave${threads ? ` with ${threads} Wyrd Thread${threads > 1 ? 's' : ''}` : ''}? Today's try is spent either way.`, () => this.endWyrd(false));
        }
        if (this.trial && this.game.state.floor === 0) return this.confirm('Stairs up', 'Stop the test and head back to the drafting table?', () => this.endTrial());
        if (this.game.canGoHomeHere && !this.trial) return this.chapterStairsUp();
        const leaving = this.game.state.floor === 0;
        const text = leaving ? 'Leave the Rootdeep and return to Lindholm?' : `Climb up to ${this.game.floors[this.game.state.floor - 1].name}?`;
        this.confirm('Stairs up', text, () => {
          audio.play('stairs');
          this.game.ascend();
          this.save();
          this.resume();
          this.toast(leaving ? 'Back in Lindholm. Game saved.' : `${this.game.floorDef.name}`);
        });
        return;
      }
      case 'spring':
        if (ev.used) {
          this.toast('The spring has run dry.');
          return;
        }
        if (!this.game.state.tips?.includes('spring') && !this.game.state.tipsOff && !this.trial) return this.tips(['spring'], () => this.handleStep(ev));
        this.confirm('Healing spring', 'Drink from the spring? It fully restores the party and saves your game. It only works once.', () => {
          audio.play('spring');
          this.game.drinkSpring();
          this.save();
          this.enterExplore();
          this.toast('The party feels refreshed. Game saved.');
        });
        return;
      case 'gatherSpot': {
        if (!this.game.state.tips?.includes('gather') && !this.game.state.tipsOff && !this.trial) return this.tips(['gather'], () => this.handleStep(ev));
        const message = gatherPrompt(ev);
        if (!message.ask) {
          // Nobody can gather here (or it is used up): just say so. Close the tip first if one was showing,
          // or the player is left in a window that only repeats this message.
          if (this.mode === 'overlay') this.resumeExplore();
          return this.toast(message.text);
        }
        this.confirm(GATHER_KINDS[ev.kind].verb, message.text, () => {
          const found = this.game.gather();
          if (!found) return;
          audio.play('chest');
          this.save();
          this.enterExplore();
          this.toast(`Found ${describeFinds(found.finds)}!`);
          if (found.ambush) {
            const ambush = found.ambush;
            const where = { floor: this.game.state.floor, game: this.game };
            window.setTimeout(() => {
              // Only if the party is still standing there (not back in town, on another floor, or in a menu).
              const s = this.game.state;
              if (this.game !== where.game || s.location !== 'dungeon' || s.floor !== where.floor || this.mode !== 'explore') return;
              this.toast('The noise has drawn monsters!');
              this.handleStep({ type: 'encounter', enemies: ambush });
            }, 900);
          }
        });
        return;
      }
      case 'boss':
        audio.music(null);
        audio.play('bossIntro');
        this.mode = 'busy';
        this.toast('A terrible presence stirs...');
        window.setTimeout(() => this.startCombat(this.game.startBossCombat()), 1100);
        return;
      case 'prowlerAlert':
        audio.play('prowlerAlert');
        this.toast(`${this.prowlerName(ev.index)} has caught your scent!`);
        this.shakeView();
        return;
      case 'prowler':
        audio.play('encounter');
        this.mode = 'busy';
        this.fx = { kind: 'encounter', start: this.now };
        window.setTimeout(() => this.startCombat(this.game.startProwlerCombat(ev.index)), 700);
        return;
      case 'encounter':
        audio.play('encounter');
        this.mode = 'busy';
        this.fx = { kind: 'encounter', start: this.now };
        window.setTimeout(() => this.startCombat(this.game.startCombat(ev.enemies)), 700);
        return;
    }
  }

  // ── Combat ─────────────────────────────────────────────────────────────────

  startCombat(combat: Combat, driver: RoundDriver | null = null): void {
    // Start loading the monsters' art at once (a fight can be with monsters this floor did not preload).
    preload(combat.enemies.map((e) => `monsters/${e.def.id}.webp`));
    // A fight ends any story scene still on screen.
    if (this.story) {
      this.story.box.remove();
      this.story = null;
    }
    if (!this.coop && !this.trial && !this.game.state.tips?.includes('battle') && !this.game.state.tipsOff) {
      this.mode = 'busy';
      return this.tips(['battle'], () => this.startCombat(combat, driver));
    }
    if (!this.coop && !this.trial && !this.wyrd && this.game !== this.titleGame) milestone('firstFight');
    this.closeOverlay();
    this.mode = 'combat';
    this.toastEl.classList.add('hidden');
    this.showSide('combat');
    audio.music(themeFor({ location: 'dungeon', combat: combat.boss ? 'boss' : combat.prowler ? 'prowler' : 'normal' }));
    // Level and XP stay as they were until the fight is over: the outcome is worked out before it is played back.
    this.party.holdProgress(combat.party);
    this.combatView = new CombatView(this, combat, (c) => this.endCombat(c), driver);
    void this.combatView.start();
  }

  private endCombat(combat: Combat): void {
    // On an expedition the server has already settled the fight.
    const bynames = this.coop ? [] : this.game.finishCombat(combat);
    this.combatView = null;
    this.party.releaseProgress();
    this.showSide('explore');
    this.updateHud();

    if (combat.outcome === 'defeat') {
      audio.music(null);
      audio.play('defeat');
      if (this.coop) return this.coop.combatOver();
      if (combat.echo) return this.endEcho(combat);
      if (!this.trial) reportShade(this.game, combat.enemies[0].def.id);
      if (this.wyrd) return this.endWyrd(true);
      return this.showGameOver();
    }
    if (combat.outcome === 'victory' && !this.coop && !this.trial && !this.wyrd && !combat.echo) {
      milestone('firstWin');
      const top = Math.max(...this.game.state.party.map((m) => m.level));
      if (top >= 2) milestone('level2');
      if (this.game.state.battles >= 3) milestone('wins3');
      if (top >= 3) milestone('level3');
      if (top >= 6) milestone('level6');
      if (combat.boss && this.game.state.floor === 2) milestone('elder');
      if (combat.boss && this.game.state.floor === 4) milestone('rootgnawer');
    }
    if (combat.outcome === 'fled') {
      if (this.coop) {
        this.coop.combatOver();
        this.toast('The party got away.');
        return;
      }
      this.enterExplore();
      this.toast(combat.prowler ? `You slipped away! The ${combat.enemies[0].def.name} is dazed for a few steps.` : 'The party got away.');
      return;
    }
    const r = combat.rewards!;
    audio.music(null);
    audio.play('victory');
    if (r.levelUps.length) window.setTimeout(() => audio.play('levelUp'), 900);
    const lines = el('div', { className: 'rewards' }, [
      el('span', { text: 'Experience' }), el('span', { className: 'v', text: `+${r.xp}` }),
      el('span', { text: 'Gold' }), el('span', { className: 'v', text: `+${r.gold} G` }),
      ...tally(r.drops).flatMap(([id, n]) => [el('span', { text: 'Found' }), el('span', { className: 'v', text: `${ITEMS[id as ItemId].name}${n > 1 ? ` ×${n}` : ''}` })]),
      ...tally(r.materials).flatMap(([id, n]) => [el('span', { text: 'Material' }), el('span', { className: 'v', text: `${MATERIALS[id].name}${n > 1 ? ` ×${n}` : ''}` })]),
    ]);
    const levelUps = r.levelUps.map((l) =>
      el('div', { className: 'levelup', text: `${this.game.state.party[l.member].name} reached level ${l.level}! A new skill point to spend.` }),
    );
    // A byname earned in this fight: the first one is borne at once, the others wait in the saga.
    for (const { member, byname } of bynames) {
      const borne = member.byname === byname.id;
      levelUps.push(el('div', { className: 'levelup saga', text: borne ? `The skalds have a name for ${member.name}: ${fullName(member)}!` : `${member.name} earned another byname: ${fullName({ name: member.name, byname: byname.id })}. Choose it in the saga.` }));
    }
    this.noticeTip('victory');
    // On the very first floor, before anyone has gone deeper: say where the way on is.
    if (!this.coop && !this.trial && !this.wyrd && this.game.state.floor === 0 && this.game.state.deepest === 0) this.noticeTip('wayDown');
    // A chapter's last guardian: tell the way home now, before the walk back up.
    if (combat.boss && !combat.echo && !this.coop && !this.trial && !this.wyrd && this.game.state.floor % FLOORS_PER_CHAPTER === FLOORS_PER_CHAPTER - 1) this.noticeTip('chapterHome');
    // After the first guardian, once: the community, at the moment a player is most pleased with the game.
    if (combat.boss && !combat.echo && !this.coop && !this.trial) this.noticeTip('discord');
    if (r.levelUps.length) this.noticeTip('skillPoints');
    // Worn down after a fight, with a healer who still has SP: tell about Patch up.
    if (!this.coop && !this.trial && !this.wyrd) {
      const party = this.game.state.party;
      const low = party.some((m) => isAlive(m) && m.hp < memberStats(m).hp * 0.6);
      const healer = party.some((m) => isAlive(m) && knownSkills(m).some((sk) => sk.field && sk.kind === 'heal' && m.sp >= sk.sp));
      if (low && healer) this.noticeTip('patchUp');
    }
    if (bynames.length) this.noticeTip('sagas');
    const done = () => {
      this.closeOverlay();
      if (this.coop) return this.coop.combatOver();
      if (combat.echo) return this.endEcho(combat);
      if (!combat.boss) return this.enterExplore();
      this.playStory('victory', () => {
        const fragment = this.game.foundFragment;
        const shard = this.game.foundShard;
        this.game.foundFragment = null;
        this.game.foundShard = null;
        const after = () => {
          if (this.game.state.cleared && !this.trial) return this.showCleared();
          this.enterExplore();
          this.toast(`${combat.enemies[0].def.name} has fallen. The way down lies open.`);
        };
        const withShard = () => (shard ? this.showShard(shard, after) : after());
        if (fragment) return this.showFragment(fragment, withShard);
        withShard();
      });
    };
    const menu = new ListMenu([{ label: 'Continue', onSelect: done }], { onCancel: done });
    this.openOverlay(
      el('div', { className: 'panel dialog' }, [el('h2', { text: 'Victory!' }), lines, ...levelUps, menu.el]),
      menu,
    );
  }

  /** Calls an echo in the Hall of Echoes (the embers are spent at once) and fights it. */
  startEcho(id: string, level: number): void {
    const combat = startEchoFight(this.game, id, level);
    if (typeof combat === 'string') return this.toast(combat);
    this.save();
    this.startCombat(combat);
  }

  /** After an echo fight: back to the hall's town card, with a memory shard if one was found. Losing costs nothing more. */
  private endEcho(combat: Combat): void {
    const shard = this.game.foundShard;
    this.game.foundShard = null;
    this.save();
    // Fought from Lindholm: no dungeon panels behind what comes next.
    this.showSide('town');
    const home = () => {
      this.closeOverlay();
      this.enterTown();
    };
    if (combat.outcome === 'victory') {
      this.closeOverlay();
      if (shard) return this.showShard(shard, home);
      return home();
    }
    const menu = new ListMenu([{ label: 'Get up', onSelect: home }], { onCancel: home, backRow: false });
    this.openOverlay(
      el('div', { className: 'panel dialog' }, [
        el('h2', { text: 'The echo fades' }),
        el('p', { text: 'The echo was stronger than you. It fades back into the stone, and your party wakes on the cold floor of the hall, bruised but alive. Only the embers are gone.' }),
        menu.el,
      ]),
      menu,
    );
  }

  /** A memory shard, just found. */
  private showShard(found: { memory: string; shard: number }, then: () => void): void {
    audio.play('levelUp');
    showShardFound(found, (c, m) => this.openOverlay(c, m), () => {
      this.closeOverlay();
      then();
    });
    this.noticeTip('memories');
  }

  private showSide(panel: SidePanel): void {
    for (const p of this.explorePanels) p.classList.toggle('hidden', panel !== 'explore');
    if (panel !== 'explore') this.actPrompt.classList.add('hidden');
    this.commandPanel.classList.toggle('hidden', panel !== 'combat');
    this.townPanel.classList.toggle('hidden', panel !== 'town');
  }

  private showGameOver(): void {
    if (this.trial) {
      const design = this.trial;
      const menu = new ListMenu([
        { label: 'Try again', onSelect: () => this.startTrial(design, this.game.state.party[0].level) },
        { label: 'Back to the drafting table', onSelect: () => this.endTrial() },
      ]);
      this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: 'Your party has fallen' }), el('p', { text: 'Too hard? Try a higher test level, or soften the floor.' }), menu.el]), menu);
      return;
    }
    // Not the end: the roots carry the party home, and the deep keeps half of what they found on this descent.
    const loss = this.game.carriedHome();
    milestone('carriedHome');
    this.save();
    const items = Object.entries(loss.items).filter(([, n]) => (n ?? 0) > 0) as [ItemId, number][];
    const materials = Object.values(loss.materials).reduce((a, n) => a + n, 0);
    const lines = el('div', { className: 'rewards' }, [
      el('span', { text: 'Gold' }), el('span', { className: 'v', text: `−${loss.gold} G` }),
      ...items.flatMap(([id, n]) => [el('span', { text: 'Lost' }), el('span', { className: 'v', text: `${ITEMS[id].name}${n > 1 ? ` ×${n}` : ''}` })]),
      ...(materials ? [el('span', { text: 'Materials' }), el('span', { className: 'v', text: `−${materials}` })] : []),
    ]);
    this.noticeTip('carriedHome');
    const go = () => {
      this.closeOverlay();
      this.enterTown();
    };
    const menu = new ListMenu([{ label: 'Wake up in Lindholm', onSelect: go }], { onCancel: go, backRow: false });
    this.openOverlay(
      el('div', { className: 'panel dialog' }, [
        el('h2', { text: 'Your party has fallen' }),
        el('p', { text: 'Darkness, and then roots, carrying you up. The roots of the Great Tree always lead home: you wake in Lindholm, bruised and alive. The deep kept half of what you found on the way down; what you set out with is safe.' }),
        lines,
        menu.el,
      ]),
      menu,
    );
  }

  private showCleared(): void {
    const s = this.game.state;
    const menu = new ListMenu([
      { label: 'Return to Lindholm', onSelect: () => { this.closeOverlay(); this.game.returnToTown(); this.save(); this.enterTown(); } },
      { label: 'Keep exploring', onSelect: () => { this.closeOverlay(); this.enterExplore(); } },
    ]);
    this.save();
    this.openOverlay(
      el('div', { className: 'panel dialog' }, [
        el('h2', { text: `The end of ${LAST_CHAPTER.name}` }),
        el('p', { text: `${ENEMIES[FLOORS[FLOORS.length - 1].boss?.[0] ?? '']?.name ?? 'The last guardian'} has fallen. Every floor of the Rootdeep open so far is yours to walk; the stairs beyond lead to a chapter still being written.` }),
        el('p', { text: `Steps: ${s.steps} · Battles: ${s.battles} · Gold: ${s.gold} G` }),
        menu.el,
      ]),
      menu,
    );
  }

  // ── Menu ───────────────────────────────────────────────────────────────────

  /** Opens the menu fresh, on the Party tab (Esc, C, the ☰ button). */
  openMenu(): void {
    this.openPack('party');
  }

  /** The menu tab last shown, so sub-screens come back to it. */
  private menuTab: MenuTab = 'party';

  /**
   * The one menu (Esc, C or the ☰ button), the same in town, in the dungeon and on expeditions: four tabs,
   * each showing only what can be done here. Sub-screens return to it through `openPack()`.
   */
  openPack(tab: MenuTab = this.menuTab): void {
    this.menuTab = tab;
    const s = this.game.state;
    const inTown = s.location === 'town' && !this.coop;
    const coop = this.coop;
    const close = () => {
      this.closeOverlay();
      if (inTown) {
        this.mode = 'town';
        this.town.show();
      } else this.enterExplore();
    };
    const back = () => this.openPack();
    const quit = (): MenuItem =>
      coop
        ? { label: 'Leave the expedition', description: 'Go home alone. Your adventurer fights on without you and comes home with the others.', onSelect: () => this.confirm('Leave', 'Leave the expedition and head home?', () => coop.leave(), back) }
        : this.trial
          ? { label: 'End the test', description: 'Back to the drafting table.', onSelect: () => this.endTrial() }
          : { label: 'Quit to title', description: 'Return to the title screen. Anything since your last save is lost.', onSelect: () => this.confirm('Quit to title', 'Return to the title screen? Anything since your last save is lost.', () => this.showTitle(), back) };
    const feathers = s.inventory.homingFeather ?? 0;
    const feather: MenuItem = coop
      ? {
          label: 'Homing Feather',
          detail: `×${feathers}`,
          description: coop.isLeader ? 'Take everyone home and end the expedition.' : `Only ${coop.leaderName} can use it.`,
          disabled: !coop.isLeader || feathers <= 0,
          onSelect: () => this.confirm('Homing Feather', 'Take the whole expedition back to Lindholm?', () => { audio.play('spring'); coop.useFeather(); this.enterExplore(); }, back),
        }
      : {
          label: 'Homing Feather',
          detail: `×${feathers}`,
          description: 'Return to Lindholm right away. Saves on arrival.',
          disabled: feathers <= 0,
          onSelect: () =>
            this.confirm('Homing Feather', 'Follow the Homing Feather back to Lindholm?', () => {
              audio.play('spring');
              if (this.wyrd) {
                this.game.state.inventory.homingFeather -= 1;
                return this.endWyrd(false);
              }
              this.game.useFeather();
              this.save();
              this.enterTown();
              this.toast('The feather carries you home. Game saved.');
            }, back),
        };
    const points = s.party.some((m) => unspentPoints(m) > 0);
    const tabs: Record<MenuTab, MenuItem[]> = {
      party: [
        { label: 'Stats & gear', description: 'Everyone\'s stats, weapons and armour.', onSelect: () => this.partyStatus(back) },
        ...(coop
          ? []
          : [
              { label: 'Skill tree', detail: points ? 'points to spend' : undefined, description: 'Spend skill points. Every level brings one; each skill goes up to rank 10.', onSelect: () => this.packSkillTree() },
              { label: 'Patch up', description: 'Your healers mend everyone to at least 80% (and wake the fallen) with their own SP, as far as it goes, sharing the work between them. One press instead of healing one by one. In the dungeon: R.', onSelect: () => this.patchUpParty() },
              { label: 'Use a skill', description: 'Use a healing skill outside of a fight.', onSelect: () => this.packSkills() },
              { label: 'Sagas', description: 'What each adventurer has done, and the bynames they have earned.', onSelect: () => sagas(this.game, (c, m) => this.openOverlay(c, m), () => this.save(), back) },
            ]),
      ],
      bag: [
        ...(coop ? [] : [{ label: 'Items', description: 'Use a potion or tonic on someone.', onSelect: () => this.packItems() }]),
        ...(inTown ? [] : [feather]),
        ...(coop ? [] : [{ label: 'Materials', description: 'Monster parts and gathered goods, to sell in town.', onSelect: () => this.materialsList(back) }]),
      ],
      journal: [
        ...(inTown ? [] : [{ label: 'Map', description: 'Your map of this floor: draw walls, marks and notes.', onSelect: () => { this.closeOverlay(); this.showMapOverlay(); } }]),
        ...(inTown || coop || this.trial
          ? []
          : [
              {
                label: 'Carve a runestone',
                detail: s.carvedOn && s.carvedOn === s.descent ? 'carved' : undefined,
                description: this.runes.carveProblem() ?? 'Leave a short message on this square for other players. One stone per descent.',
                onSelect: () => void this.runes.carve(back),
              },
            ]),
        ...(coop
          ? []
          : [
              {
                label: 'Requests',
                detail: this.activeRequests().length ? `${this.activeRequests().length} taken` : undefined,
                description: 'The requests you took on at the Notice Board, and how far along they are.',
                onSelect: () => this.showRequests(back),
              },
              { label: 'Fragments', detail: `${s.fragments?.length ?? 0}/${FRAGMENTS.length}`, description: 'Pieces of the Rootdeep\'s past you have found.', onSelect: () => this.showFragments(back) },
              ...(shardsFound(this.game)
                ? [{ label: 'Memories', detail: String(shardsFound(this.game)), description: 'The memory shards you have found, each in its place.', onSelect: () => showMemories(this.game, (c, m) => this.openOverlay(c, m), back) }]
                : []),
              { label: 'Take a picture', detail: 'P', description: 'A clean picture of what you see, with your party and the game\'s name under it. Save it, copy it or share it.', onSelect: () => void this.takePhoto(back) },
              { label: 'Chronicle', description: 'The story so far: read every scene again.', onSelect: () => this.showChronicle(back) },
              { label: 'Guidebook', description: 'Read every tip again, and switch tips on or off.', onSelect: () => this.showGuidebook(back) },
              { label: 'Bestiary', description: 'Every monster you have met: where it lives, what it leaves behind, and the weaknesses you have found.', onSelect: () => this.tips(['bestiary'], () => this.showBestiary(back)) },
              { label: 'Book of Deeds', detail: Object.keys(s.deeds ?? {}).length ? String(Object.keys(s.deeds ?? {}).length) : undefined, description: 'The medals you have earned. Nobody will tell you what counts as a deed.', onSelect: () => bookOfDeeds(this.game, (c, m) => this.openOverlay(c, m), back) },
            ]),
      ],
      options: [
        { label: 'Settings', description: 'Sound, speed, keys, map drawing and tips.', onSelect: () => this.settings(back) },
        { label: 'Looks', description: 'Portrait frames and window themes: cosmetic only, they never change how the game plays.', onSelect: () => this.showLooks(back) },
        ...(coop || this.trial
          ? []
          : [
              inTown
                ? {
                    label: 'Save',
                    detail: this.savedNote && Date.now() - this.savedNote.at < 8000 ? this.savedNote.text : undefined,
                    description: this.savedNote && Date.now() - this.savedNote.at < 8000 ? this.savedNote.long : 'Save your progress.',
                    onSelect: () => void this.manualSave(),
                  }
                : { label: 'Save', description: 'In the Rootdeep the game saves at every stair and spring; in town you can save any time.', disabled: true, onSelect: () => {} },
            ]),
        { label: 'Help', description: 'Controls and how to play.', onSelect: () => this.showHelp(back) },
        ...(coop ? [] : [{ label: 'Feedback', description: 'Report a bug or share an idea with the makers.', onSelect: () => this.showFeedback(back) }]),
        ...(STEAM_URL ? [{ label: 'Wishlist on Steam', description: 'Put Ygdrassil on your Steam wishlist: it helps the game more than you would think (opens a new page).', onSelect: () => window.open(STEAM_URL, '_blank', 'noopener') }] : []),
        { label: 'Discord', description: 'Meet other Wayfinders: find a party for an expedition, compare Wyrdweave runs, report bugs (opens a new page).', onSelect: () => window.open(DISCORD_URL, '_blank', 'noopener') },
        { label: 'Privacy & Terms', description: 'What the game stores about you (opens a new page).', onSelect: () => window.open('privacy.html', '_blank', 'noopener') },
        { label: 'Credits', description: 'The photographers, artists and icon makers whose work is in the game (opens a new page).', onSelect: () => window.open('credits.html', '_blank', 'noopener') },
        quit(),
        ...(coop || this.trial ? [] : [this.homepageItem(inTown, back)]),
      ],
    };
    const order: MenuTab[] = ['party', 'bag', 'journal', 'options'];
    const names: Record<MenuTab, string> = { party: 'Party', bag: 'Bag', journal: 'Journal', options: 'Options' };
    const focus = this.packFocus ? tabs[tab].findIndex((it) => it.label === this.packFocus) : -1;
    this.packFocus = null;
    const menu = new ListMenu(tabs[tab], { onCancel: close, backRow: false, startIndex: Math.max(0, focus) });
    // ← → (or tapping a tab) switches tabs.
    const handle = menu.handleKey.bind(menu);
    const step = (d: number) => {
      audio.play('menuMove');
      this.openPack(order[(order.indexOf(tab) + d + order.length) % order.length]);
    };
    menu.handleKey = (key: string): boolean => {
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        step(key === 'ArrowLeft' ? -1 : 1);
        return true;
      }
      return handle(key);
    };
    const bar = el(
      'div',
      { className: 'menu-tabs' },
      order.map((t) => {
        const b = el('button', { className: t === tab ? 'on' : '', text: names[t] });
        b.addEventListener('click', (e) => {
          e.stopPropagation();
          if (t !== tab) this.openPack(t);
        });
        return b;
      }),
    );
    const head: HTMLElement[] = [];
    if (tab === 'party') {
      head.push(
        el(
          'div',
          { className: 'menu-party' },
          s.party.map((m) => {
            const c = el('canvas', { className: 'menu-portrait' });
            c.width = 64;
            c.height = 64;
            drawPortrait(c.getContext('2d')!, 64, m.classId, m.name, CLASSES[m.classId].color, m.look);
            const pts = unspentPoints(m);
            return el('div', { className: 'menu-member' }, [
              c,
              el('div', {}, [
                el('b', { text: fullName(m) }),
                el('span', { text: `Lv ${m.level} ${CLASSES[m.classId].name} · HP ${m.hp} · SP ${m.sp}` }),
              ]),
              el('span', { className: 'menu-points', text: pts ? `${pts} skill point${pts > 1 ? 's' : ''}` : '' }),
            ]);
          }),
        ),
      );
    }
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    const hint = el('div', { className: 'menu-hint', text: TOUCH ? 'Tap a tab to switch' : '← → switch tab · ↑↓ choose · Esc close' });
    this.openOverlay(el('div', { className: 'panel dialog wide game-menu' }, [bar, ...head, menu.el, desc, hint]), menu);
  }

  /** Patch up: the healers heal the party with their own SP, in one go (see `patchUp`). */
  private patchUpParty(): void {
    if (this.noFieldHealing) return this.toast('Bloodless: no healing outside of fights on this floor.');
    const party = this.game.state.party;
    const casts = patchUp(party);
    if (!casts.length) {
      const fine = party.every((m) => isAlive(m) && m.hp >= memberStats(m).hp * 0.8);
      const hurt = party.some((m) => isAlive(m) && m.hp < memberStats(m).hp * 0.8);
      return this.toast(fine ? 'Everyone is in good shape already.' : hurt ? 'Nobody has a healing skill and the SP to use it.' : 'Nobody here can wake the fallen: Kindling Moss or the inn will.');
    }
    const total = new Map<number, number>();
    for (const c of casts) c.targets.forEach((t, i) => total.set(t, (total.get(t) ?? 0) + c.amounts[i]));
    audio.play(casts.some((c) => c.skill.kind === 'revive') ? 'revive' : 'heal');
    for (const [t, amount] of total) {
      const a = this.party.anchor(t);
      floater(this.floaters, a.x, a.y, `+${amount}`, 'heal');
    }
    const used = new Map<string, number>();
    for (const c of casts) {
      const key = `${party[c.caster].name}: ${c.skill.name}`;
      used.set(key, (used.get(key) ?? 0) + 1);
    }
    this.updateHud();
    const down = party.filter((m) => !isAlive(m)).map((m) => m.name);
    const hurt = party.some((m) => isAlive(m) && m.hp < memberStats(m).hp * 0.8);
    const after = [
      ...(hurt ? ['The SP ran out before everyone was mended.'] : []),
      ...(down.length ? [`${down.join(' and ')} ${down.length > 1 ? 'are' : 'is'} still down: Kindling Moss or the inn will wake them.`] : []),
    ].join(' ');
    // Close the menu so the party cards and the note of what was cast can be seen.
    this.closeOverlay();
    if (this.game.state.location === 'town') {
      this.mode = 'town';
      this.town.show();
    } else this.mode = 'explore';
    this.toast(`${[...used].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(', ')}.${after ? ` ${after}` : ''}`, 4200);
  }

  private packSkills(): void {
    if (this.noFieldHealing) return this.toast('Bloodless: no healing outside of fights on this floor.');
    const party = this.game.state.party;
    const items: MenuItem[] = [];
    party.forEach((m) => {
      for (const skill of knownSkills(m).filter((s) => s.field)) {
        items.push({
          label: `${m.name}: ${skill.name}`,
          detail: `${skill.sp} SP`,
          description: skill.description,
          disabled: !isAlive(m) || m.sp < skill.sp,
          onSelect: () => {
            const cast = (targets: number[]) => {
              m.sp -= skill.sp;
              const amount = healAmount(m, skill.power);
              for (const t of targets) {
                const healed = skill.kind === 'revive' ? revive(party[t], skill.power) : healMember(party[t], amount);
                audio.play(skill.kind === 'revive' ? 'revive' : 'heal');
                const a = this.party.anchor(t);
                floater(this.floaters, a.x, a.y, `+${healed}`, 'heal');
              }
              this.updateHud();
              this.packSkills();
            };
            if (skill.target === 'allAllies') cast(party.flatMap((p, i) => (isAlive(p) ? [i] : [])));
            else if (skill.target === 'self') cast([party.indexOf(m)]);
            else this.pickAlly(`${skill.name} on whom?`, (t) => cast([t]), () => this.packSkills(), skill.kind === 'revive', skill.kind === 'revive' ? undefined : 'hp');
          },
        });
      }
    });
    if (items.length === 0) items.push({ label: 'No usable skills', disabled: true, onSelect: () => {} });
    this.subMenu('Skills', items, () => this.openPack());
  }

  private packItems(): void {
    if (this.noFieldHealing) return this.toast('Bloodless: no healing outside of fights on this floor.');
    const party = this.game.state.party;
    const inv = this.game.state.inventory;
    // Ailments only exist in a fight, so cures (and flasks, thrown at enemies) are left out here; feathers and tokens have their own uses.
    const usable = (Object.keys(ITEMS) as ItemId[]).filter((id) => !['home', 'token', 'cure', 'throw'].includes(ITEMS[id].effect));
    const items: MenuItem[] = usable.map((id) => ({
      label: ITEMS[id].name,
      detail: `×${inv[id] ?? 0}`,
      description: ITEMS[id].description,
      disabled: (inv[id] ?? 0) <= 0,
      onSelect: () => {
        if (ITEMS[id].effect === 'hpAll') {
          // Passed round: everyone still standing drinks.
          audio.play('heal');
          inv[id] -= 1;
          count(this.game, 'itemsDescent');
          party.forEach((m, t) => {
            if (!isAlive(m)) return;
            const a = this.party.anchor(t);
            floater(this.floaters, a.x, a.y, `+${healMember(m, ITEMS[id].amount)}`, 'heal');
          });
          this.updateHud();
          return this.packItems();
        }
        this.pickAlly(`Use ${ITEMS[id].name} on whom?`, (t) => {
          const def = ITEMS[id];
          audio.play(def.effect === 'revive' ? 'revive' : 'heal');
          const amount =
            def.effect === 'revive' ? revive(party[t], def.amount) : def.effect === 'hp' ? healMember(party[t], def.amount) : restoreSp(party[t], def.amount);
          inv[id] -= 1;
          count(this.game, 'itemsDescent');
          const a = this.party.anchor(t);
          floater(this.floaters, a.x, a.y, `+${amount}${def.effect === 'sp' ? ' SP' : ''}`, 'heal');
          this.updateHud();
          this.packItems();
        }, () => this.packItems(), ITEMS[id].effect === 'revive', ITEMS[id].effect === 'sp' ? 'sp' : ITEMS[id].effect === 'hp' ? 'hp' : undefined);
      },
    }));
    this.subMenu('Items', items, () => this.openPack());
  }

  materialsList(back: () => void): void {
    const entries = Object.entries(this.game.state.materials).filter(([, n]) => n > 0);
    const items: MenuItem[] = entries.length
      ? entries.map(([id, n]) => ({ label: MATERIALS[id].name, detail: `×${n} · ${MATERIALS[id].price} G each`, description: MATERIALS[id].description, onSelect: () => {} }))
      : [{ label: 'Nothing yet', disabled: true, onSelect: () => {} }];
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: 'Materials' }), el('p', { text: 'Sell them at the shop in Lindholm. Some unlock special gear.' }), menu.el, desc]), menu);
  }

  /** Music and effect volume, each cycling through five steps. */
  /** Volume sliders, battle and text speed, and (for the save in hand) tips. */
  settings(back: () => void, start = 0): void {
    const s = this.game.state;
    // Tips belong to a saved game, so the title screen leaves them out.
    const solo = !this.coop && !this.trial && this.game !== this.titleGame;
    /** A 0–100% slider; keys move it in steps of 5. */
    const slider = (kind: 'music' | 'sfx') => {
      const input = el('input', { className: 'slider' });
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '5';
      input.value = String(Math.round(audio.settings[kind] * 100));
      const value = el('span', { className: 'slider-value', text: `${input.value}%` });
      const set = (pct: number) => {
        const v = Math.max(0, Math.min(100, Math.round(pct / 5) * 5));
        input.value = String(v);
        value.textContent = `${v}%`;
        input.style.setProperty('--fill', `${v}%`);
        audio.setVolume(kind, v / 100);
      };
      input.style.setProperty('--fill', `${input.value}%`);
      input.addEventListener('input', () => set(Number(input.value)));
      input.addEventListener('change', () => kind === 'sfx' && audio.play('chest'));
      // After a drag the slider gives the keyboard back to the menu.
      input.addEventListener('change', () => input.blur());
      return {
        control: el('div', { className: 'slider-wrap' }, [input, value]),
        onAdjust: (step: -1 | 1) => {
          set(Number(input.value) + step * 5);
          if (kind === 'sfx') audio.play('menuMove');
        },
      };
    };
    /** A row of choices; the chosen one is lit. */
    const choices = <T extends string | number>(options: [T, string][], current: () => T, pick: (v: T) => void) => {
      const wrap = el('div', { className: 'choice-set' });
      const draw = () => {
        wrap.replaceChildren(
          ...options.map(([v, label]) => {
            const b = el('button', { className: v === current() ? 'choice on' : 'choice', text: label });
            b.addEventListener('click', (e) => {
              e.stopPropagation();
              pick(v);
              draw();
            });
            return b;
          }),
        );
      };
      draw();
      const step = (dir: -1 | 1) => {
        const i = options.findIndex(([v]) => v === current());
        const next = options[Math.max(0, Math.min(options.length - 1, i + dir))][0];
        pick(next);
        draw();
        audio.play('menuMove');
      };
      return { control: wrap, onAdjust: step, cycle: () => step(options.findIndex(([v]) => v === current()) === options.length - 1 ? -1 : 1) };
    };
    const music = slider('music');
    const sfx = slider('sfx');
    const battle = choices<BattleSpeed>([[0, 'Slow'], [1, 'Normal'], [2, 'Fast'], [3, 'Fastest']], () => prefs.battleSpeed, (v) => setPref('battleSpeed', v));
    const text = choices<TextSpeed>(
      (Object.keys(TEXT_SPEED_NAMES) as TextSpeed[]).map((v) => [v, TEXT_SPEED_NAMES[v]]),
      () => prefs.textSpeed,
      (v) => setPref('textSpeed', v),
    );
    const tips = choices<'on' | 'off'>([['on', 'On'], ['off', 'Off']], () => (s.tipsOff ? 'off' : 'on'), (v) => {
      s.tipsOff = v === 'off';
      this.save();
    });
    const adviceLine = choices<'on' | 'off'>([['on', 'On'], ['off', 'Off']], () => (s.adviceOff ? 'off' : 'on'), (v) => {
      s.adviceOff = v === 'off';
      this.save();
    });
    const keys = choices<'turn' | 'step'>([['turn', 'Turn'], ['step', 'Side-step']], () => (prefs.strafeKeys ? 'step' : 'turn'), (v) => setPref('strafeKeys', v === 'step'));
    const motion = choices<'smooth' | 'fade'>([['smooth', 'Glide'], ['fade', 'Quick']], () => prefs.moveMotion, (v) => setPref('moveMotion', v));
    const font = choices<'pixel' | 'clear'>([['pixel', 'Pixel'], ['clear', 'Clear']], () => (prefs.clearFont ? 'clear' : 'pixel'), (v) => {
      setPref('clearFont', v === 'clear');
      applyFont();
    });
    const sway = choices<'on' | 'off'>([['on', 'On'], ['off', 'Off']], () => (prefs.stepSway ? 'on' : 'off'), (v) => setPref('stepSway', v === 'on'));
    const lights = choices<'living' | 'steady'>([['living', 'Living'], ['steady', 'Steady']], () => (prefs.steadyLights ? 'steady' : 'living'), (v) => setPref('steadyLights', v === 'steady'));
    const look = choices<'detailed' | 'calm'>([['detailed', 'Detailed'], ['calm', 'Calm']], () => (prefs.calmTextures ? 'calm' : 'detailed'), (v) => setPref('calmTextures', v === 'calm'));
    const chart = choices<ChartMode>(
      [['assisted', 'Assisted'], ['manual', 'Manual'], ['auto', 'Auto']],
      () => s.chartMode,
      (v) => {
        s.chartMode = v;
        this.save();
      },
    );
    const items: MenuItem[] = [
      { label: 'Music', description: 'Drag the slider, or use ← →.', control: music.control, onAdjust: music.onAdjust, onSelect: () => music.onAdjust(1) },
      { label: 'Effects', description: 'Drag the slider, or use ← →.', control: sfx.control, onAdjust: sfx.onAdjust, onSelect: () => sfx.onAdjust(1) },
      { label: 'Battle speed', description: 'How fast the rounds of a fight play out. Enter during a round speeds it up even more.', control: battle.control, onAdjust: battle.onAdjust, onSelect: battle.cycle },
      { label: 'Text speed', description: 'How fast story lines appear.', control: text.control, onAdjust: text.onAdjust, onSelect: text.cycle },
      { label: 'Dungeon look', description: 'Detailed: walls and floors as painted. Calm: softer, with less contrast and grain, if the dungeon feels busy or makes you dizzy.', control: look.control, onAdjust: look.onAdjust, onSelect: look.cycle },
      { label: 'Font', description: 'Pixel: the game\'s own pixel font. Clear: a plain font made to be easy to read, with numbers that cannot be mixed up.', control: font.control, onAdjust: font.onAdjust, onSelect: font.cycle },
      { label: 'Lights', description: 'Living: torches flicker and glows pulse softly. Steady: every light in the dungeon holds still, if the flicker distracts you or makes you dizzy.', control: lights.control, onAdjust: lights.onAdjust, onSelect: lights.cycle },
      { label: 'Step sway', description: 'On: the view rises and dips a little with every step, like walking. Off: it glides level, if the movement makes you feel unwell.', control: sway.control, onAdjust: sway.onAdjust, onSelect: sway.cycle },
      { label: 'Walking', description: 'Glide: the view pans when you turn and moves when you step, so you keep your bearings. Quick: a short fade, for fast walkers.', control: motion.control, onAdjust: motion.onAdjust, onSelect: motion.cycle },
      { label: 'A / D keys', description: 'Turn: A and D turn, Q and E side-step. Side-step: the other way round. The arrow keys always turn.', control: keys.control, onAdjust: keys.onAdjust, onSelect: keys.cycle },
      ...(solo
        ? [{ label: 'Map drawing', description: 'Assisted: your steps fill in, and stairs, chests, springs and gathering spots get their mark; you draw the walls. Manual: you draw everything. Auto: the map draws itself.', control: chart.control, onAdjust: chart.onAdjust, onSelect: chart.cycle }]
        : []),
      ...(solo ? [{ label: 'Tips', description: 'Whether tips appear when something new comes up.', control: tips.control, onAdjust: tips.onAdjust, onSelect: tips.cycle }] : []),
      ...(solo ? [{ label: "Brynja's advice", description: 'A line in Lindholm with the next thing worth doing (skill points, a rest, a request to hand in, the next guardian).', control: adviceLine.control, onAdjust: adviceLine.onAdjust, onSelect: adviceLine.cycle }] : []),
      { label: 'Back', onSelect: back },
    ];
    const menu = new ListMenu(items, { onCancel: back, startIndex: start });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(el('div', { className: 'panel dialog wide settings' }, [el('h2', { text: 'Settings' }), menu.el, desc]), menu);
  }

  partyStatus(back: () => void): void {
    const gear = (id?: string) => (id ? EQUIPMENT[id]?.name ?? '—' : '—');
    const row = (m: Member, reserve = false) => {
      const s = memberStats(m);
      const next = m.level >= MAX_LEVEL ? '—' : String(xpForLevel(m.level + 1) - m.xp);
      return `<tr class="${reserve ? 'reserve' : ''}"><td class="name">${escapeHtml(m.name)}</td><td>${CLASSES[m.classId].name}</td><td>${m.level}</td><td>${m.hp}/${s.hp}</td><td>${m.sp}/${s.sp}</td><td>${s.atk}</td><td>${s.def}</td><td>${s.mag}</td><td>${s.res}</td><td>${s.spd}</td><td>${next}</td><td class="gear">${gear(m.weapon)}</td><td class="gear">${gear(m.armor)}</td></tr>`;
    };
    const st = this.game.state;
    const table = el('table', { className: 'stats' });
    table.innerHTML =
      '<thead><tr><th>Name</th><th>Class</th><th>Lv</th><th>HP</th><th>SP</th><th>ATK</th><th>DEF</th><th>MAG</th><th>RES</th><th>SPD</th><th title="Experience needed for the next level">XP to next</th><th class="gear">Weapon</th><th class="gear">Armour</th></tr></thead>' +
      `<tbody>${st.party.map((m) => row(m)).join('')}${st.reserve.length ? `<tr class="divider"><td colspan="13">In the Oath Hall (reserve)</td></tr>${st.reserve.map((m) => row(m, true)).join('')}` : ''}</tbody>`;
    const menu = new ListMenu([{ label: 'Back', onSelect: back }], { onCancel: back });
    this.openOverlay(el('div', { className: 'panel dialog party-status' }, [el('h2', { text: 'Party' }), el('div', { className: 'stats-wrap' }, [table]), menu.el]), menu);
  }

  /** `fallen`: pick among the fallen (for reviving) instead of the living. */
  /**
   * Choose a party member. `fallen`: pick among the fallen (for reviving). `needs`: only those missing HP or SP,
   * so a heal is never wasted on someone who is already full.
   */
  private pickAlly(title: string, pick: (i: number) => void, back: () => void, fallen = false, needs?: 'hp' | 'sp'): void {
    const party = this.game.state.party;
    const full = (m: Member) => (needs === 'hp' ? m.hp >= memberStats(m).hp : needs === 'sp' ? m.sp >= memberStats(m).sp : false);
    const eligible = (m: Member) => isAlive(m) !== fallen && !full(m);
    const items = party.map((m, i) => ({
      label: m.name,
      detail: isAlive(m) ? `${m.hp}/${memberStats(m).hp} HP · ${m.sp} SP` : 'fallen',
      description: !isAlive(m) && !fallen ? 'Fallen: wake them first.' : full(m) ? `Already at full ${needs === 'sp' ? 'SP' : 'HP'}.` : '',
      disabled: !eligible(m),
      onSelect: () => pick(i),
    }));
    this.subMenu(title, items, back, Math.max(0, party.findIndex(eligible)));
  }

  private subMenu(title: string, items: MenuItem[], back: () => void, start = 0): void {
    const menu = new ListMenu(items, { onCancel: back, startIndex: start });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: title }), menu.el, desc]), menu);
  }

  private showMapOverlay(): void {
    if (!this.game.state.tips?.includes('map') && !this.game.state.tipsOff && !this.trial && !this.coop) return this.tips(['map'], () => this.showMapOverlay());
    this.mapEditor = new MapEditor(
      this.game,
      () => {
        this.mapEditor = null;
        this.closeOverlay();
        this.enterExplore();
      },
      () => this.runes.readHere(),
    );
    this.overlay.innerHTML = '';
    this.overlay.appendChild(this.mapEditor.el);
    this.overlay.classList.remove('hidden');
    this.overlayMenu = null;
    this.mode = 'editor';
  }

  private packSkillTree(): void {
    const host = {
      dialog: (title: string, body: HTMLElement[], menu: ListMenu) => {
        const desc = el('div', { className: 'menu-desc' });
        menu.describeInto(desc);
        this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: title }), ...body, menu.el, desc]), menu);
      },
      changed: () => {
        this.save();
        this.updateHud();
      },
    };
    const pick = () => {
      const menu = new ListMenu(memberPicker(this.game.state.party, (m) => showSkillTree(host, m, pick), () => this.openPack()), { onCancel: () => this.openPack() });
      host.dialog('Skill tree', [], menu);
    };
    pick();
  }

  // ── Drafting table ─────────────────────────────────────────────────────────

  private showDesigner(design: ChapterDesign = loadDraft()): void {
    this.designer = new Designer(design, {
      onTest: (d, level) => this.startTrial(d, level),
      onClose: () => {
        this.designer = null;
        this.showTitle();
      },
    });
    this.overlay.innerHTML = '';
    this.overlay.appendChild(this.designer.el);
    this.overlay.classList.remove('hidden');
    this.overlayMenu = null;
    this.mode = 'drafting';
  }

  private startTrial(design: ChapterDesign, level: number): void {
    this.designer = null;
    this.closeOverlay();
    this.trial = design;
    this.game = Game.trial(toFloorDefs(design), level, design.floors[0].monsters, randomSeed());
    this.party.render(this.game.state.party);
    this.enterExplore();
    this.toast(`Testing ${design.name} with a level ${level} party.`);
  }

  private endTrial(): void {
    const design = this.trial ?? undefined;
    this.trial = null;
    this.closeOverlay();
    this.game = Game.newGame(1); // background scenery only
    this.showSide('town');
    this.town.show();
    this.updateHud();
    this.party.render(this.game.state.party);
    audio.music(themeFor({ location: 'title' }));
    this.showDesigner(design);
  }

  // ── Overlay helpers ────────────────────────────────────────────────────────

  /** Yes/no question. Saying no goes back to `back`, or to exploring when there is none. */
  confirm(title: string, text: string, yes: () => void, back?: () => void): void {
    const no = () => {
      this.closeOverlay();
      if (back) back();
      else this.enterExplore();
    };
    const menu = new ListMenu(
      [
        { label: 'Yes', onSelect: () => { this.closeOverlay(); yes(); } },
        { label: 'No', onSelect: no },
      ],
      { onCancel: no },
    );
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: title }), el('p', { text }), menu.el]), menu);
  }

  /** The stairs up on the first floor of a chapter: home to Lindholm, or up to the end of the chapter before. */
  private chapterStairsUp(): void {
    const up = this.game.floors[this.game.state.floor - 1].name;
    const back = () => this.resumeExplore();
    const menu = new ListMenu(
      [
        {
          label: 'Return to Lindholm',
          description: 'The wards at the start of a chapter know the way home. Saves on arrival.',
          onSelect: () => {
            this.closeOverlay();
            audio.play('stairs');
            this.game.goHome();
            this.save();
            this.enterTown();
            this.toast('Back in Lindholm. Game saved.');
          },
        },
        {
          label: `Climb up to ${up}`,
          description: 'Up to the last floor of the chapter before.',
          onSelect: () => {
            this.closeOverlay();
            audio.play('stairs');
            this.game.ascend();
            this.save();
            this.resume();
            this.toast(this.game.floorDef.name);
          },
        },
        { label: 'Stay here', onSelect: back },
      ],
      { onCancel: back, backRow: false },
    );
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: 'Stairs up' }), menu.el]), menu);
  }

  // ── Photo mode ─────────────────────────────────────────────────────────────

  private canPhoto(): boolean {
    if (!this.game || this.game === this.titleGame || this.story) return false;
    if (this.mode === 'combat') return !!this.combatView?.choosing;
    return this.mode === 'explore' || this.mode === 'town';
  }

  /** Where a picture was taken, for its caption. */
  private photoPlace(): string {
    const g = this.game;
    if (g.state.location === 'town') return this.combatView && (this.mode === 'combat' || this.photoOf === 'combat') ? 'The Hall of Echoes, Lindholm' : 'Lindholm';
    if (this.wyrd) return `The Wyrdweave · ${g.floorDef.name}`;
    return `${chapterOf(g.state.floor).name} · ${g.floorDef.name}`;
  }

  /** Photo mode: takes a clean picture of the view and offers to copy, share or save it. `back` returns to a menu. */
  async takePhoto(back?: () => void): Promise<void> {
    const from = this.mode;
    // Freeze the view at once; the frames go on drawing behind the dialog.
    const view = document.createElement('canvas');
    view.width = VIEW_W;
    view.height = VIEW_H;
    const vctx = view.getContext('2d')!;
    // In town: the whole of Lindholm, without a building's caption.
    if (from === 'town' || (this.game.state.location === 'town' && !this.combatView)) drawTownScene(vctx, VIEW_W, VIEW_H, this.now, null, false, false);
    else vctx.drawImage(this.view.canvas, 0, 0);
    const place = this.photoPlace();
    this.mode = 'busy';
    const resume = () => {
      this.closeOverlay();
      this.photoOf = null;
      if (back) return back();
      if (from === 'combat') this.mode = 'combat';
      else if (from === 'town') {
        this.mode = 'town';
        this.town.show();
      } else this.enterExplore();
    };
    const picture = await makePhoto(view, { place, party: this.game.state.party });
    const blob = await photoBlob(picture);
    if (!blob) {
      this.mode = from;
      this.toast('The picture could not be made in this browser.');
      return;
    }
    audio.play('menuSelect');
    const name = photoName();
    const url = URL.createObjectURL(blob);
    const items: MenuItem[] = [
      ...(typeof ClipboardItem !== 'undefined'
        ? [{ label: 'Copy picture', description: 'Paste it straight into Discord or a chat.', onSelect: () => void copyPhoto(blob).then((ok) => this.toast(ok ? 'Copied! Paste it anywhere.' : 'This browser cannot copy pictures: save it instead.')) }]
        : []),
      ...(canSharePhoto(blob, name) ? [{ label: 'Share…', description: 'Send it with your phone\'s share menu.', onSelect: () => void sharePhoto(blob, name) }] : []),
      { label: 'Save picture', description: `Saves it as ${name}.`, onSelect: () => { savePhoto(blob, name); this.toast('Picture saved.'); } },
    ];
    const menu = new ListMenu(items, { onCancel: () => { URL.revokeObjectURL(url); resume(); } });
    if (from === 'combat') this.photoOf = 'combat';
    const img = el('img', { className: 'photo-preview' }) as HTMLImageElement;
    img.src = url;
    img.alt = 'Your picture';
    this.openOverlay(
      el('div', { className: 'panel dialog wide photo' }, [el('h2', { text: 'A picture for the saga' }), img, menu.el]),
      menu,
    );
  }

  openOverlay(content: HTMLElement, menu: ListMenu, mode: Mode = 'overlay'): void {
    this.overlay.innerHTML = '';
    this.overlay.appendChild(content);
    this.overlay.classList.remove('hidden');
    this.overlayMenu = menu;
    this.mode = mode;
  }

  closeOverlay(): void {
    this.overlay.classList.add('hidden');
    this.overlay.innerHTML = '';
    this.overlayMenu = null;
  }

  toast(text: string, ms = 2400): void {
    if (this.story) return; // the story box has the stage
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('hidden'), ms);
  }

  /** News that must not be missed: a dialog while exploring, a long toast in the middle of anything else. */
  /** A fragment of the Rootdeep's past, just found. Kept in the Journal (and on the website). */
  private showFragment(f: FragmentDef, then: () => void): void {
    const ok = () => {
      this.closeOverlay();
      then();
    };
    const n = this.game.state.fragments?.length ?? 1;
    const menu = new ListMenu([{ label: 'Keep it', onSelect: ok }], { onCancel: ok });
    this.openOverlay(
      el('div', { className: 'panel dialog fragment' }, [
        el('p', { className: 'fragment-kind', text: `A fragment · ${n} of ${FRAGMENTS.length}` }),
        el('h2', { text: f.title }),
        el('p', { className: 'fragment-text', text: f.text }),
        el('p', { className: 'small', text: 'Kept in the Journal, under Fragments.' }),
        menu.el,
      ]),
      menu,
    );
    this.noticeTip('fragments');
  }

  /** Cosmetics: pick a portrait frame and a window theme from what the account owns. */
  private showLooks(back: () => void, start = 0): void {
    const owned = ownedCosmetics();
    const packOf = (id: string) => PACKS.find((p) => p.items.includes(id));
    const option = (kind: 'frame' | 'theme', id: string, name: string, description: string): MenuItem => {
      const chosen = (kind === 'frame' ? prefs.frame : prefs.uiTheme) === id;
      const has = !id || owned.has(id);
      const pack = packOf(id);
      const self: MenuItem = {
        label: name,
        detail: chosen ? 'in use' : has ? undefined : pack ? `${pack.name}, ${euros(pack.price)}` : undefined,
        description: has ? description : `${description} Part of the ${pack?.name ?? 'shop'}: see Get more looks.`,
        disabled: !has,
        onSelect: () => {
          chooseLook(kind, id);
          if (!this.coop) this.party.render(this.game.state.party);
          this.showLooks(back, items.indexOf(self));
        },
      };
      return self;
    };
    const items: MenuItem[] = [];
    items.push({ label: 'Portrait frames', disabled: true, onSelect: () => {} });
    for (const [id, name, desc] of [['', 'No frame', 'The plain portrait.'] as const, ...COSMETICS.filter((c) => c.kind === 'frame').map((c) => [c.id, c.name, c.description] as const)]) items.push(option('frame', id, name, desc));
    items.push({ label: 'Window themes', disabled: true, onSelect: () => {} });
    for (const [id, name, desc] of [['', 'Nordic Night', 'The game\'s own deep-blue windows.'] as const, ...COSMETICS.filter((c) => c.kind === 'theme').map((c) => [c.id, c.name, c.description] as const)]) items.push(option('theme', id, name, desc));
    items.push({
      label: 'Get more looks',
      description: 'The Supporter Pack and other packs, and a way to simply support the game (opens a new page). Cosmetic only.',
      onSelect: () => window.open('support.html', '_blank', 'noopener'),
    });
    items.push({
      label: 'Refresh what I own',
      description: 'Bought something? Ask your account again (you need to be signed in).',
      onSelect: () => void refreshOwned().then(() => this.showLooks(back, items.length - 2)),
    });
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back, startIndex: Math.max(1, start) });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    const supporter = owned.has('supporter') ? [el('p', { className: 'gold-line', text: '✦ Supporter: thank you for keeping the lanterns lit.' })] : [];
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: 'Looks' }), ...supporter, menu.el, desc]), menu);
  }

  /** Every fragment found, to read again; the rest as ???. */
  /** Requests taken on at the Notice Board and not handed in yet. */
  private activeRequests(): QuestDef[] {
    return QUESTS.filter((q) => ['active', 'ready'].includes(questStage(this.game, q)));
  }

  /** The Journal's list of requests taken: what is asked, how far along, and who waits for it. */
  private showRequests(back: () => void): void {
    const items: MenuItem[] = this.activeRequests().map((q) => {
      const ready = questStage(this.game, q) === 'ready';
      const { current, target } = questProgress(this.game, q);
      return {
        label: q.title,
        detail: ready ? 'done: hand it in' : `${Math.min(current, target)}/${target}`,
        description: `${questGoal(q)}. For ${q.giver}. Reward: ${rewardText(q)}.${ready ? ' Hand it in at the Notice Board in Lindholm.' : ''}`,
        onSelect: () => {},
      };
    });
    if (!items.length) items.push({ label: 'No requests taken', description: 'Take on requests at the Notice Board in Lindholm.', disabled: true, onSelect: () => {} });
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back });
    const desc = el('div', { className: 'menu-desc' });
    menu.describeInto(desc);
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: 'Requests' }), menu.el, desc]), menu);
  }

  private showFragments(back: () => void, start = 0): void {
    const found = new Set(this.game.state.fragments ?? []);
    const items: MenuItem[] = FRAGMENTS.map((f) => ({
      label: found.has(f.id) ? f.title : '???',
      description: found.has(f.id) ? f.text : 'Not found yet. Fragments lie in old chests and in the hearts of guardians.',
      disabled: !found.has(f.id),
      onSelect: () => {},
    }));
    items.push({ label: 'Back', onSelect: back });
    const menu = new ListMenu(items, { onCancel: back, startIndex: start });
    const desc = el('div', { className: 'menu-desc fragment-text' });
    menu.describeInto(desc);
    this.openOverlay(el('div', { className: 'panel dialog wide' }, [el('h2', { text: `Fragments (${found.size} of ${FRAGMENTS.length})` }), menu.el, desc]), menu);
  }

  notice(title: string, text: string): void {
    if (this.mode !== 'explore') {
      this.toast(text, 6000);
      return;
    }
    const ok = () => {
      this.closeOverlay();
      this.enterExplore();
    };
    const menu = new ListMenu([{ label: 'OK', onSelect: ok }], { onCancel: ok });
    this.openOverlay(el('div', { className: 'panel dialog' }, [el('h2', { text: title }), el('p', { text }), menu.el]), menu);
  }

  private prowlerName(index: number): string {
    return ENEMIES[this.game.floorDef.prowlers[index].enemies[0]].name;
  }

  /** Test/debug hook: force a random encounter on the current floor. */
  debugEncounter(): void {
    if (this.mode !== 'explore') return;
    this.handleStep({ type: 'encounter', enemies: this.game.floorDef.encounters[0].enemies });
  }
}

function describeLoot(loot: Loot): string {
  if ('gold' in loot) return `${loot.gold} gold`;
  return `${loot.qty}× ${ITEMS[loot.item].name}`;
}

/** Text made safe to put inside HTML (player-chosen names). */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** [id, count] pairs for a list with repeats, in order of first appearance. */
function tally(ids: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts];
}
