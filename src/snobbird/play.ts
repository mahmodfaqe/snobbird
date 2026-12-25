import { all, find } from '../shared/dom.ts';
import type { Cursor } from '../shared/cursor.ts';
import type { Game } from './game/Game.ts';
import { LOVE, times, TOYS, type Tally } from './game/rules.ts';
import { Sounds } from './game/sounds.ts';
import type { Performer } from './performer.ts';
import { keep, type Save } from './save.ts';
import type { Temper } from './temper.ts';
import type { View } from './view.ts';

const KEY_SPEED = 900;
/** Opening the sound device can hold up the page, so the bird gets into place first. */
const SOUND_AFTER = 650;
/** how long a hint stays, in milliseconds */
const HINT = 3800;
/** long enough for the last notes */
const QUIET_AFTER = 2500;
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
  KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1],
};

export interface PlayHooks {
  began(): void;
  /** result is null when the visitor walked out */
  ended(result: Tally | null): void;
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
  private readonly held = new Set<string>();
  private paused = false;
  private shown = -1;
  private telling = 0;
  private readonly stage = find<HTMLElement>('#stage');
  private readonly hud = find<HTMLElement>('#hud');
  private readonly score = find<HTMLElement>('#score');
  private readonly factor = find<HTMLElement>('#times');
  private readonly hint = find<HTMLElement>('#hint');
  private readonly level = find<HTMLElement>('#level');
  private readonly view: View;
  private readonly performer: Performer;
  private readonly temper: Temper;
  private readonly cursor: Cursor;
  private readonly save: Save;
  private readonly hooks: PlayHooks;

  constructor(view: View, performer: Performer, temper: Temper, cursor: Cursor, save: Save, hooks: PlayHooks) {
    this.view = view;
    this.performer = performer;
    this.temper = temper;
    this.cursor = cursor;
    this.save = save;
    this.hooks = hooks;
    this.sounds = new Sounds(save.sound);
    const sound = find<HTMLButtonElement>('#sound');
    sound.setAttribute('aria-pressed', String(save.sound));
    sound.addEventListener('click', () => {
      save.sound = this.sounds.on = !this.sounds.on;
      sound.setAttribute('aria-pressed', String(save.sound));
      if (save.sound) this.sounds.wake();
      keep(save);
    });
    find('#leave').addEventListener('click', () => this.quit());
    addEventListener('keydown', (e) => {
      if (!this.on) return;
      this.carryOn();
      if (e.key === 'Escape') this.quit();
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
      this.tell('Paused', true);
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
      sent: (kind) => {
        if (kind === 'heart' && !this.knowsHearts) this.tell('Let the hearts in');
      },
      judged: (kind, x, y, points, row) => {
        this.save.judged[kind] = (this.save.judged[kind] ?? 0) + 1;
        this.sounds.pop(row);
        this.float(`+${points}`, x, y);
        if (row % 5 === 0) this.temper.say(row % 10 === 0 ? 'pfft' : 'ugh', 1100);
      },
      hit: (side) => {
        this.performer.react('hmph', side);
        this.temper.say('hmph', 1300);
        this.sounds.bonk();
        this.stage.classList.remove('is-shaken');
        void this.stage.offsetWidth;
        this.stage.classList.add('is-shaken');
      },
      loved: (x, y) => {
        this.knowsHearts = true;
        this.sounds.love();
        this.float(`+${LOVE}`, x, y);
      },
      broke: () => {
        this.knowsHearts = false;
        this.sounds.crack();
        this.tell('Not the hearts!');
      },
      levelled: (level) => {
        this.sounds.level();
        this.level.textContent = `LVL ${level}`;
      },
      over: (tally) => {
        this.sounds.over();
        this.end(tally);
      },
    });
    await bird.warm();
    this.game = game;
    // one model at a time, so that none of them holds up a frame
    [...TOYS, 'heart' as const].forEach((kind, i) => {
      setTimeout(() => createToy(kind).material.dispose(), 40 * i);
    });
  }

  start(): void {
    const { game } = this;
    if (!game || this.on) return;
    this.on = true;
    this.paused = false;
    this.held.clear();
    window.setTimeout(() => this.sounds.wake(), SOUND_AFTER);
    this.temper.pause();
    this.temper.hush();
    this.performer.endAct();
    // points that were still rising when the last game ended
    all('.gain', this.hud).forEach((note) => note.remove());
    this.hud.hidden = false;
    this.stage.classList.add('is-playing');
    document.documentElement.classList.add('is-gaming');
    this.level.textContent = 'LVL 1';
    this.view.glide(true);
    this.view.setPlaying(true);
    const { x, y } = this.aim ?? { x: innerWidth / 2, y: innerHeight * 0.25 };
    this.point(x, y, this.touched);
    game.start();
    this.tell('Stare at them until they pop');
    this.hooks.began();
    this.hud.focus({ preventScroll: true });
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
    this.performer.setStare(this.on && game.staring);
    if (!this.on) return;
    const { tally } = game;
    temper.judgement.put(tally.judgement);
    temper.drama.put(tally.drama);
    temper.gauge.put(tally.patience);
    cursor.fill(tally.judgement / 100);
    if (tally.score !== this.shown) {
      this.shown = tally.score;
      this.score.textContent = tally.score.toLocaleString('en');
    }
    const factor = `x${times(tally.drama)}`;
    if (this.factor.textContent !== factor) this.factor.textContent = factor;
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
      this.save.best = Math.max(this.save.best, result.score);
      keep(this.save);
    }
    this.hud.hidden = true;
    this.cursor.fill(0);
    if (this.touched) this.cursor.hide();
    this.stage.classList.remove('is-playing', 'is-shaken');
    document.documentElement.classList.remove('is-gaming');
    this.level.textContent = 'LVL 99';
    this.performer.setStare(false);
    this.view.setPlaying(false);
    this.temper.reset();
    window.setTimeout(() => {
      if (!this.on) this.sounds.sleep();
    }, QUIET_AFTER);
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
