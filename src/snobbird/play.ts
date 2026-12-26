import { lang, num, t } from '../i18n/language.ts';
import { all, find } from '../shared/dom.ts';
import type { Cursor } from '../shared/cursor.ts';
import type { Game } from './game/Game.ts';
import { isDish, LOVE, RUSH, times, TOYS, type Tally } from './game/rules.ts';
import type { Sounds } from './game/sounds.ts';
import { standing } from './level.ts';
import { award, NO_DEEDS, type Deeds } from './medals.ts';
import { ready } from './missions.ts';
import type { Performer } from './performer.ts';
import { keep, type Save } from './save.ts';
import type { Temper } from './temper.ts';
import type { View } from './view.ts';

const KEY_SPEED = 900;
/** Opening the sound device can hold up the page, so the bird gets into place first. */
const SOUND_AFTER = 650;
/** how long a hint stays, in milliseconds */
const HINT = 3800;
/** seconds the bird chews on what flew into its bill */
const CHEW = 0.6;
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
};

export interface PlayHooks {
  began(): void;
  /** result is null when the visitor walked out */
  ended(result: Tally | null): void;
  /** a golden one or a giant was judged */
  struck(what: 'gold' | 'giant'): void;
  /** everything in sight was judged with one look */
  glared(): void;
  /** the visitor pressed the cross or Escape */
  left(): void;
}

/** Runs the game on the page: display, aim, sound and score. */
export class Play {
  on = false;
  private game: Game | null = null;
  private readonly sounds: Sounds;
  private aim: { x: number; y: number } | null = null;
  /** the last sign came from a finger, which needs no ring outside the game */
  private touched = matchMedia('(pointer: coarse)').matches;
  private knowsHearts = false;
  private knowsFood = false;
  private knowsMirror = false;
  private deeds: Deeds = NO_DEEDS;
  private vain = false;
  /** the visitor's own level, and the missions that are done, as last told */
  private rank = 1;
  private done = 0;
  private charged = false;
  /** the game that is running, or the last one, is a rush */
  rush = false;
  private seconds = 0;
  private readonly held = new Set<string>();
  private paused = false;
  private shown = -1;
  private telling = 0;
  private readonly stage = find<HTMLElement>('#stage');
  private readonly hud = find<HTMLElement>('#hud');
  private readonly score = find<HTMLElement>('#score');
  private readonly factor = find<HTMLElement>('#times');
  private readonly hint = find<HTMLElement>('#hint');
  private readonly clock = find<HTMLElement>('#clock');
  private readonly power = find<HTMLButtonElement>('#power');
  private readonly level = find<HTMLElement>('#level');
  private readonly view: View;
  private readonly performer: Performer;
  private readonly temper: Temper;
  private readonly cursor: Cursor;
  private readonly save: Save;
  private readonly hooks: PlayHooks;

  constructor(view: View, performer: Performer, temper: Temper, cursor: Cursor, sounds: Sounds, save: Save, hooks: PlayHooks) {
    this.view = view;
    this.performer = performer;
    this.temper = temper;
    this.cursor = cursor;
    this.save = save;
    this.hooks = hooks;
    this.sounds = sounds;
    const switches = all<HTMLButtonElement>('[data-sound]');
    const mark = (): void => switches.forEach((b) => b.setAttribute('aria-pressed', String(save.sound)));
    mark();
    for (const button of switches) {
      button.addEventListener('click', () => {
        save.sound = sounds.on = !sounds.on;
        mark();
        if (save.sound) sounds.wake();
        else sounds.hush();
        keep(save);
      });
    }
    this.power.addEventListener('click', () => this.glare());
    find('#leave').addEventListener('click', () => this.quit());
    addEventListener('keydown', (e) => {
      if (!this.on) return;
      this.carryOn();
      if (e.key === 'Escape') this.quit();
      // on a button the space bar presses that button
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        if (!e.repeat) this.glare();
      }
      if (!(e.code in KEYS) || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      this.held.add(e.code);
    });
    addEventListener('keyup', (e) => this.held.delete(e.code));
    addEventListener('blur', () => this.held.clear());
    for (const press of ['pointerup', 'keydown']) {
      addEventListener(press, () => {
        if (this.on) this.sounds.resume();
      });
    }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.sounds.sleep();
      if (!this.on) return;
      this.paused = true;
      this.tell(t('Paused'), true);
    });
    // whoever leaves in the middle of a game keeps what it has earned so far
    addEventListener('pagehide', () => this.leave());
  }

  /** Fetches and builds the game while the visitor is still looking around. */
  async prepare(): Promise<void> {
    const { bird } = this.view;
    if (!bird || this.game) return;
    const [{ Game: Rules }, { createToy }] = await Promise.all([import('./game/Game.ts'), import('./bird/toys.ts')]);
    const game = new Rules(bird.front, {
      arena: () => this.arena(),
      depth: (z) => bird.depth(z),
      sent: (kind, rare) => {
        if (rare === 'gold') this.tell(t('Gold! Five times the fans'));
        if (rare === 'giant') {
          this.sounds.giant();
          this.tell(t('A giant {kind}! Do not look away', { kind: t(kind) }));
        }
        if (kind === 'heart' && !this.knowsHearts) this.tell(t('Let the hearts in'));
        if (isDish(kind) && !this.knowsFood) this.tell(t('{dish}! Let it in', { dish: lang === 'en' ? kind.charAt(0).toUpperCase() + kind.slice(1) : t(kind) }));
        if (kind === 'mirror' && !this.knowsMirror) this.tell(t('A mirror! Look into it'));
      },
      judged: (kind, x, y, points, row, rare) => {
        this.save.judged[kind] = (this.save.judged[kind] ?? 0) + 1;
        this.sounds.pop(row);
        if (rare) {
          this.sounds.jackpot();
          this.hooks.struck(rare);
        }
        this.float(`+${num(points)}`, x, y);
        this.performer.sign('flick', 0.5, x < 0 ? 0 : 1);
        if (row % 5 === 0) this.temper.say(row % 10 === 0 ? 'pfft' : 'ugh', 1100);
        this.deeds.row = row;
        this.earn();
      },
      hit: (side) => {
        this.deeds.row = 0;
        this.deeds.hits++;
        this.performer.react('hmph', side);
        this.performer.sign('startle', 0.7);
        this.temper.say('hmph', 1300);
        this.sounds.bonk();
        this.stage.classList.remove('is-shaken');
        void this.stage.offsetWidth;
        this.stage.classList.add('is-shaken');
      },
      loved: (x, y) => {
        this.knowsHearts = true;
        this.performer.sign('touched', 1.3);
        this.sounds.love();
        this.float(`+${num(LOVE)}`, x, y);
      },
      ate: (dish, x, y) => {
        this.knowsFood = true;
        this.save.eaten[dish] = (this.save.eaten[dish] ?? 0) + 1;
        this.performer.bite(CHEW);
        this.temper.say('nom', 900);
        if (dish === 'pasta') this.sounds.slurp(0.35);
        else this.sounds.crunch();
        this.sounds.gulp(CHEW);
        this.float(`+${num(LOVE)}`, x, y);
        this.earn();
      },
      broke: (kind) => {
        if (kind === 'heart') this.knowsHearts = false;
        else this.knowsFood = false;
        this.deeds.row = 0;
        this.sounds.crack();
        this.tell(t('Not the {kind}!', { kind: t(kind === 'heart' ? 'hearts' : kind) }));
      },
      admired: () => {
        this.knowsMirror = true;
        this.deeds.mirrors++;
        this.sounds.shimmer();
        this.performer.perform('vain');
        this.tell(t('Time slows for beauty'));
        this.earn();
      },
      levelled: (level) => {
        this.sounds.level();
        this.level.textContent = t('LVL {n}', { n: level });
        this.performer.sign('clap', 1.9);
        this.earn();
      },
      over: (tally) => {
        this.sounds.over();
        this.end(tally);
      },
    });
    await bird.warm();
    this.game = game;
    // one model at a time, so that none of them holds up a frame
    [...TOYS, 'heart' as const, 'mirror' as const].forEach((kind, i) => {
      setTimeout(() => createToy(kind).material.dispose(), 40 * i);
    });
  }

  start(rush: boolean): void {
    const { game } = this;
    if (!game || this.on) return;
    this.on = true;
    this.rush = rush;
    this.seconds = RUSH.seconds;
    this.paused = false;
    this.held.clear();
    window.setTimeout(() => this.sounds.wake(), SOUND_AFTER);
    this.temper.pause();
    this.temper.hush();
    this.performer.endAct();
    // points that were still rising when the last game ended
    all('.gain', this.hud).forEach((note) => note.remove());
    this.hud.hidden = false;
    this.clock.hidden = !rush;
    this.clock.textContent = num(RUSH.seconds);
    this.clock.classList.remove('is-late');
    this.stage.classList.add('is-playing');
    document.documentElement.classList.add('is-gaming');
    this.level.textContent = t('LVL {n}', { n: 1 });
    this.view.glide(true);
    this.view.setPlaying(true);
    const { x, y } = this.aim ?? { x: innerWidth / 2, y: innerHeight * 0.25 };
    this.point(x, y, this.touched);
    game.start(rush);
    this.deeds = { ...NO_DEEDS, tally: game.tally };
    this.rank = standing(this.save).level;
    this.done = ready(this.save).length;
    this.tell(t(rush ? 'Sixty seconds. Hits cost time, hearts and food give some back' : 'Stare at them until they pop'));
    this.hooks.began();
    this.hud.focus({ preventScroll: true });
  }

  /** Uses the charged look, if there is anything to use it on. */
  private glare(): void {
    if (!this.on || this.paused || !this.game?.glare()) return;
    this.sounds.glare();
    this.hint.classList.remove('is-told');
    this.temper.say('nope', 1300);
    this.performer.sign('stop', 0.9);
    this.hooks.glared();
  }

  /** Where the visitor points, in page pixels. */
  point(x: number, y: number, touch: boolean): void {
    this.touched = touch;
    this.aim = { x, y };
    if (!this.on) return;
    this.carryOn();
    this.cursor.follow(x, y);
  }

  /** After a break the game waits for the first sign of the player. */
  private carryOn(): void {
    if (!this.paused || document.hidden) return;
    this.paused = false;
    this.hint.classList.remove('is-told');
    this.sounds.wake();
  }

  /** The most pressing thing on its way, in page pixels, for the arrow. */
  get urgent(): { x: number; y: number } | null {
    const at = this.on ? this.game?.urgent : null;
    return at ? this.toPage(at.x, at.y) : null;
  }

  update(dt: number): void {
    const { game, view, temper, cursor } = this;
    if (!game || (this.paused && this.on)) return;
    if (this.on && this.aim) {
      let dx = 0;
      let dy = 0;
      for (const key of this.held) {
        dx += KEYS[key][0];
        dy += KEYS[key][1];
      }
      if (dx || dy) {
        const step = (KEY_SPEED * dt) / Math.hypot(dx, dy);
        this.point(
          Math.min(innerWidth, Math.max(0, this.aim.x + dx * step)),
          Math.min(innerHeight, Math.max(0, this.aim.y + dy * step)),
          false,
        );
      }
      const { head } = view;
      game.aim.x = (this.aim.x - head.x) / head.unit;
      game.aim.y = (head.y - this.aim.y) / head.unit;
      const roomy = innerWidth / head.unit;
      game.size = roomy < 6.2 ? 1.35 : 1.25;
      game.reach = roomy < 6.2 ? 0.62 : 0.5;
      this.performer.watch(game.aim.x, game.aim.y);
    }
    game.update(dt);
    if (this.vain !== (this.on && game.vain > 0)) {
      this.vain = !this.vain;
      this.stage.classList.toggle('is-vain', this.vain);
    }
    this.performer.setStare(this.on && game.staring);
    if (this.on) this.performer.open(game.appetite);
    if (!this.on) return;
    const { tally } = game;
    temper.judgement.put(tally.judgement);
    temper.drama.put(tally.drama);
    temper.gauge.put(tally.patience);
    cursor.fill(tally.judgement / 100);
    if (this.rush) this.count(Math.ceil((tally.patience * RUSH.seconds) / 100));
    this.power.style.setProperty('--v', game.power.toFixed(3));
    const charged = game.power >= 1;
    if (charged !== this.charged) {
      this.charged = charged;
      this.power.setAttribute('aria-disabled', String(!charged));
      if (charged) {
        this.sounds.charged();
        this.tell(t(this.touched ? 'The glare is ready: tap the eye' : 'The glare is ready: press the space bar'));
      }
    }
    if (tally.score !== this.shown) {
      this.shown = tally.score;
      this.score.textContent = num(tally.score);
    }
    const factor = t('x{n}', { n: times(tally.drama) });
    if (this.factor.textContent !== factor) this.factor.textContent = factor;
  }

  /** The seconds that are left, in the place of the level. */
  private count(seconds: number): void {
    if (seconds === this.seconds) return;
    if (seconds < this.seconds && seconds <= 10 && seconds > 0) this.sounds.tick();
    this.seconds = seconds;
    this.clock.textContent = num(seconds);
    this.clock.classList.toggle('is-late', seconds <= 10);
  }

  /** Ends the game without a result. */
  leave(): void {
    this.end(null);
  }

  private quit(): void {
    this.leave();
    this.hooks.left();
  }

  private end(tally: Tally | null): void {
    if (!this.on) return;
    this.on = false;
    const result = tally ?? (this.game && this.game.tally.score > 0 ? this.game.tally : null);
    if (!tally) this.game?.stop();
    if (result) {
      this.save.fans += result.score;
      if (this.rush) this.save.rush = Math.max(this.save.rush, result.score);
      else this.save.best = Math.max(this.save.best, result.score);
      keep(this.save);
    }
    this.hud.hidden = true;
    this.cursor.fill(0);
    if (this.touched) this.cursor.hide();
    this.stage.classList.remove('is-playing', 'is-shaken');
    document.documentElement.classList.remove('is-gaming');
    this.level.textContent = t('LVL {n}', { n: standing(this.save).level });
    this.performer.setStare(false);
    this.performer.open(0);
    this.performer.endAct();
    this.view.setPlaying(false);
    this.temper.reset();
    this.sounds.rest();
    this.hooks.ended(tally);
  }

  private arena(): { left: number; right: number; top: number; bottom: number } {
    const { x, y, unit } = this.view.head;
    return { left: -x / unit, right: (innerWidth - x) / unit, top: y / unit, bottom: -(innerHeight - y) / unit };
  }

  private toPage(x: number, y: number): { x: number; y: number } {
    const { head } = this.view;
    return { x: head.x + x * head.unit, y: head.y - y * head.unit };
  }

  private earn(): void {
    const medal = award(this.save, this.deeds);
    const { level } = standing(this.save);
    const done = ready(this.save).length;
    const news = medal ? t('Medal: {name}', { name: t(medal.name) })
      : level > this.rank ? t('You are level {n}', { n: level })
        : done > this.done ? t('Mission done') : '';
    this.rank = level;
    this.done = done;
    if (!news) return;
    this.sounds.level();
    this.tell(news);
  }

  private tell(words: string, stay = false): void {
    const { hint } = this;
    hint.textContent = words;
    hint.classList.add('is-told');
    clearTimeout(this.telling);
    if (!stay) this.telling = window.setTimeout(() => hint.classList.remove('is-told'), HINT);
  }

  /** Points that rise from the place where something was judged. */
  private float(words: string, x: number, y: number): void {
    const at = this.toPage(x, y);
    const note = document.createElement('span');
    note.className = 'gain';
    note.textContent = words;
    note.style.left = `${Math.min(innerWidth - 44, Math.max(44, at.x))}px`;
    note.style.top = `${Math.min(innerHeight - 30, Math.max(60, at.y))}px`;
    note.addEventListener('animationend', () => note.remove());
    this.hud.append(note);
  }
}
