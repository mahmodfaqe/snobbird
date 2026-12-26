import { comma, figures, lang, lower, num, t } from '../i18n/language.ts';
import { all, find } from '../shared/dom.ts';
import { change, EXTRAS, face, FLOCK, kind, KNITS, metres, tint, type Character } from './closet.ts';
import { DISHES, TOYS, type Dish } from './game/rules.ts';
import { standing } from './level.ts';
import { day, openMail, today, worth } from './mail.ts';
import { HOUSE, Mansion } from './mansion.ts';
import { award, MEDALS, NO_DEEDS } from './medals.ts';
import { VERDICTS } from './menu.ts';
import { isDone, open, ready, type Mission } from './missions.ts';
import type { Act, Mood } from './performer.ts';
import { keep, short, type Save } from './save.ts';
import { draw, found, isWrapped, leftover, PRICE, TRINKETS, TROVE, type Trinket } from './trove.ts';

export type RoomName = 'lobby' | 'flock' | 'drama' | 'runway' | 'shame' | 'shop' | 'box' | 'dinner' | 'missions' | 'mansion' | 'mention' | 'over';

/** What a hand has brought up from the box: a piece, or fans when there is nothing else left. */
export interface Catch {
  what: Trinket | null;
  fans: number;
  /** it had to be unwrapped first */
  wrapped: boolean;
}

export interface RoomHooks {
  /** Puts the saved bird, sweater and extras on the model. */
  dress(): void;
  act(name: Act): void;
  say(mood: Mood): void;
  walk(): void;
  serve(dish: Dish): void;
  /** The visitor wants something out of the box. */
  pull(): void;
  opened(name: RoomName): void;
  /** Leads to another room, as a click in the menu would. */
  go(room: string): void;
  /** The visitor has reached a new level. */
  rose(level: number): void;
}

const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

/** The right-hand column. Every item of the menu opens another room there. */
export class Rooms {
  current: RoomName = 'lobby';
  private readonly mansion = new Mansion();
  private readonly stage = find<HTMLElement>('#stage');
  private level: number;
  private readonly save: Save;
  private readonly hooks: RoomHooks;
  /** on its way out of the box, so that nobody may see it yet */
  private coming: Trinket | null = null;
  /** What a hand will find next. It is chosen early, so that it can be made before anybody reaches for it. */
  next: Trinket | null = null;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly rooms = new Map(all<HTMLElement>('[data-room]').map((e) => [e.dataset.room as RoomName, e]));

  constructor(save: Save, hooks: RoomHooks) {
    this.save = save;
    this.hooks = hooks;
    this.level = standing(save).level;
    this.fillFlock();
    this.fillShame();
    this.fillMedals();
    this.fillShop();
    this.fillTrove();
    this.fillMenu();
    this.fillHouse();
    all<HTMLButtonElement>('[data-act]').forEach((button) => {
      button.addEventListener('click', () => hooks.act(button.dataset.act as Act));
    });
    find('#walk').addEventListener('click', () => hooks.walk());
    for (const button of all('[data-pull]')) button.addEventListener('click', () => hooks.pull());
    // the one over the jar is there for the pointer only
    find('.reach').addEventListener('mousedown', (e) => e.preventDefault());
    this.refresh();
  }

  get character(): Character {
    return FLOCK.find((c) => c.id === this.save.bird) ?? FLOCK[0];
  }

  open(name: RoomName): void {
    const from = this.rooms.get(this.current);
    const to = this.rooms.get(name);
    if (!to || from === to) return;
    this.current = name;
    if (from) from.hidden = true;
    to.hidden = false;
    to.classList.remove('is-here');
    void to.offsetWidth;
    to.classList.add('is-here');
    this.mansion.enter(name === 'mansion');
    this.refresh();
    this.hooks.opened(name);
  }

  /** The heading of the open room, for people who hear the page. */
  get title(): string {
    return this.rooms.get(this.current)?.querySelector('.headline')?.getAttribute('aria-label') ?? '';
  }

  /** Marks the dish on the table, or none. */
  serve(dish: Dish | null): void {
    all<HTMLButtonElement>('#menu button').forEach((b) => mark(b, b.dataset.id === dish));
    if (dish) find('#verdict').textContent = '';
  }

  /** Counts an empty plate and lets the bird have the last word. */
  finish(dish: Dish): void {
    const { save } = this;
    const many = save.eaten[dish] ?? 0;
    save.eaten[dish] = many + 1;
    const medal = award(save, NO_DEEDS);
    keep(save);
    this.serve(null);
    this.refresh();
    const words = VERDICTS[dish][many % VERDICTS[dish].length];
    const line = find<HTMLElement>('#verdict');
    line.textContent = medal ? `${t(words)} ${t('Medal: {name}', { name: t(medal.name) })}.` : t(words);
    // on a short phone it may be behind the bar of the browser
    line.scrollIntoView({ block: 'nearest', behavior: this.calm ? 'auto' : 'smooth' });
  }

  /** What the visitor has found and may see. */
  private get shown(): Trinket[] {
    return found(this.save).filter((id) => id !== this.coming);
  }

  /** Lets a hand into the box, once a day for nothing and after that for fans. Nothing happens when they do not suffice. */
  pull(): Catch | null {
    const { save } = this;
    const button = find<HTMLElement>('#pull');
    const wrapped = isWrapped(save);
    const what = this.next;
    if (this.coming || (!wrapped && (!what || save.fans < PRICE))) {
      this.refuse(button);
      return null;
    }
    if (wrapped) save.box = day();
    else save.fans -= PRICE;
    const fans = what ? 0 : leftover(save.box);
    save.fans += fans;
    if (what) save.owned.push(this.coming = what);
    award(save, NO_DEEDS);
    keep(save);
    this.refresh();
    find('#found').textContent = '';
    return { what, fans, wrapped };
  }

  /** Says what it is, as soon as it can be seen. */
  reveal({ what, fans }: Catch): void {
    this.coming = null;
    const line = find<HTMLElement>('#found');
    if (what) this.describe(what);
    else line.textContent = t('Nothing but {n} fans at the bottom.', { n: fans });
    this.refresh();
    line.scrollIntoView({ block: 'nearest', behavior: this.calm ? 'auto' : 'smooth' });
  }

  private describe(id: Trinket): void {
    const { name, words } = TROVE[id];
    find('#found').replaceChildren(text('b', `${t(name)}. `), t(words));
  }

  /** Brings every number and mark on the page in line with what is saved. */
  refresh(): void {
    const { save, character } = this;
    find('#who-number').textContent = `${kind(character)}${comma}${place(FLOCK.indexOf(character))}`;
    find('#who-name').textContent = t(character.name);
    find('#who-neck').textContent = metres(character.neck);
    find('#who-fans').textContent = short(save.fans);
    find('#best').textContent = num(save.best);
    const { level: reached } = standing(save);
    all<HTMLButtonElement>('#birds button').forEach((b, i) => {
      const { id, level = 1 } = FLOCK[i];
      const locked = reached < level && id !== character.id;
      mark(b, id === character.id);
      b.classList.toggle('is-locked', locked);
      find('small', b).textContent = `${kind(FLOCK[i])}${comma}${locked ? t('FROM LEVEL {n}', { n: level }) : place(i)}`;
    });
    all<HTMLElement>('#obstacles li').forEach((li, i) => {
      const many = save.judged[TOYS[i]] ?? 0;
      find('b', li).textContent = num(many);
      li.classList.toggle('is-unseen', many === 0);
    });
    all<HTMLButtonElement>('#menu button').forEach((b) => {
      const many = save.eaten[b.dataset.id as Dish] ?? 0;
      find('small', b).textContent = many ? t('x{n}', { n: many }) : t('Not yet');
    });
    all<HTMLButtonElement>('#medals button').forEach((b, i) => {
      const won = save.medals.includes(MEDALS[i].id);
      b.classList.toggle('is-won', won);
      b.setAttribute('aria-label', t(won ? '{name}, won' : '{name}, not yet', { name: t(MEDALS[i].name) }));
    });
    find('#medal').textContent = t('{n} of {all} medals', { n: save.medals.length, all: MEDALS.length });
    this.rank();
    this.fillMissions();
    this.mansion.furnish(save.owned, character);
    all<HTMLButtonElement>('#house button').forEach((b, i) => {
      const { id, name, price, level, does } = HOUSE[i];
      const owned = save.owned.includes(id);
      const state = owned ? t(does ?? 'Yours') : this.level < level ? t('Level {n}', { n: level }) : short(price);
      mark(b, owned);
      b.classList.toggle('is-locked', !owned && this.level < level);
      find('small', b).textContent = state;
      b.setAttribute('aria-label', owned ? `${t(name)}: ${lower(t(does ?? 'Yours'))}` : t('{name}, {price} fans, from level {n}', { name: t(name), price, n: level }));
    });
    find('#purse').textContent = short(save.fans);
    this.treasure();
    all<HTMLButtonElement>('#knits button, #extras button').forEach((b) => {
      const id = b.dataset.id ?? '';
      const worn = save.knit === id || (save.extras as string[]).includes(id);
      const owned = save.owned.includes(id);
      mark(b, worn);
      b.classList.toggle('is-owned', owned);
      const cost = Number(b.dataset.price);
      find('small', b).textContent = worn ? t('On') : owned ? t('Yours') : short(cost);
      b.setAttribute('aria-label', owned ? `${b.dataset.name}: ${lower(t('Yours'))}` : t('{name}, {price} fans', { name: b.dataset.name ?? '', price: cost }));
    });
  }

  /** The box: what has come out of it, what is worn, and what the next one costs. */
  private treasure(): void {
    const { save, shown } = this;
    if (!this.next || save.owned.includes(this.next)) this.next = draw(save);
    all<HTMLButtonElement>('#trove button').forEach((b) => {
      const id = b.dataset.id as Trinket;
      const here = shown.includes(id);
      mark(b, here && save.extras.includes(id));
      b.classList.toggle('is-hidden', !here);
      b.setAttribute('aria-label', here ? t(TROVE[id].name) : t('Still in the box'));
    });
    const wrapped = isWrapped(save);
    const empty = found(save).length === TRINKETS.length;
    const button = find<HTMLButtonElement>('#pull');
    find('#pull-word').textContent = t(wrapped ? 'OPEN THE BOX' : empty ? 'COME BACK TOMORROW' : 'TAKE ONE OUT');
    button.classList.toggle('is-over', empty && !wrapped);
    find('#pull-price').textContent = wrapped ? t('Free today') : empty ? '' : t('{n} fans. You have {all}.', { n: short(PRICE), all: short(save.fans) });
    find('#tally').textContent = t('{n} of {all} found', { n: shown.length, all: TRINKETS.length });
    const link = find<HTMLElement>('[data-go="box"]');
    link.dataset.ready = wrapped ? num(1) : '';
    link.setAttribute('aria-label', t(wrapped ? 'Box, one to open' : 'Box'));
  }

  /** The level, wherever it is shown. During a game the card counts the levels of the game. */
  private rank(): void {
    const { level, has, needs } = standing(this.save);
    const card = find<HTMLElement>('#level');
    if (!this.stage.classList.contains('is-playing')) card.textContent = t('LVL {n}', { n: level });
    find('#rank').textContent = t('Level {n}', { n: level });
    find('#rank-points').textContent = `${num(has)} / ${num(needs)}`;
    find<HTMLElement>('#rank-bar').style.setProperty('--v', (has / needs).toFixed(3));
    const rose = level > this.level;
    this.level = level;
    if (!rose) return;
    card.classList.remove('is-up');
    void card.offsetWidth;
    card.classList.add('is-up');
    this.hooks.rose(level);
  }

  private fillMissions(): void {
    const { save } = this;
    const list = find<HTMLElement>('#mission-list');
    const held = [...list.querySelectorAll('button')].indexOf(document.activeElement as HTMLButtonElement);
    list.replaceChildren(this.mail(), ...open(save).map((mission) => {
      const done = isDone(mission, save);
      const has = Math.min(mission.goal, mission.has(save));
      const button = make('button', { type: 'button' });
      button.classList.toggle('is-done', done);
      button.append(
        text('b', t(mission.what, { n: mission.goal })),
        text('small', done ? t('Collect {n}', { n: mission.fans }) : `${num(has)} / ${num(mission.goal)}`),
      );
      const bar = document.createElement('i');
      bar.style.setProperty('--v', (has / mission.goal).toFixed(3));
      button.append(bar);
      button.addEventListener('click', () => (done ? this.collect(mission) : this.hooks.go(mission.room)));
      return wrap(button);
    }));
    if (held >= 0) all<HTMLButtonElement>('button', list)[held]?.focus({ preventScroll: true });
    const many = ready(save).length + Number(today(save).waits);
    const link = find<HTMLElement>('[data-go="missions"]');
    link.dataset.ready = many ? num(many) : '';
    link.setAttribute('aria-label', many ? t('Missions, {n} to collect', { n: many }) : t('Missions'));
  }

  /** The first line of the list: something for everybody who comes back. */
  private mail(): HTMLLIElement {
    const { save } = this;
    const { row, waits } = today(save);
    const button = make('button', { type: 'button' });
    button.classList.toggle('is-done', waits);
    button.append(
      text('b', row > 1 ? t('Fan mail, day {n} in a row', { n: row }) : t('Fan mail')),
      text('small', t(waits ? 'Collect {n}' : 'Tomorrow {n}', { n: worth(waits ? row : row + 1) })),
    );
    button.addEventListener('click', () => {
      if (!today(save).waits) {
        this.hooks.say('nope');
        return;
      }
      openMail(save);
      award(save, NO_DEEDS);
      keep(save);
      this.hooks.say('pfft');
      this.refresh();
    });
    return wrap(button);
  }

  private collect(mission: Mission): void {
    const { save } = this;
    // another window may have been faster
    if (save.missions.includes(mission.id)) return;
    save.missions.push(mission.id);
    save.fans += mission.fans;
    award(save, NO_DEEDS);
    keep(save);
    this.hooks.say('pfft');
    this.refresh();
  }

  private fillHouse(): void {
    find('#house').append(...HOUSE.map(({ id, name, price, level, art, does }) => {
      const button = make('button', { type: 'button' });
      const picture = document.createElement('i');
      picture.innerHTML = art('-shop');
      button.append(picture, text('b', t(name)), text('small', ''));
      button.addEventListener('click', () => {
        const { save } = this;
        if (save.owned.includes(id)) {
          if (does) this.hooks.act('dance');
          else this.hooks.say('pfft');
        }
        else if (this.level < level) this.refuse(button);
        else if (this.buy(id, price, button)) this.changed('hmph');
      });
      return wrap(button);
    }));
  }

  private fillFlock(): void {
    const list = find<HTMLElement>('#birds');
    list.append(...FLOCK.map((c) => {
      const button = make('button', { type: 'button', 'data-id': c.id });
      button.innerHTML = face(c);
      tint(button, c);
      button.append(text('b', t(c.name)), text('small', ''));
      button.addEventListener('click', () => {
        if (button.classList.contains('is-locked')) {
          this.refuse(button);
          return;
        }
        this.save.bird = c.id;
        this.changed('pfft');
      });
      return wrap(button);
    }));
  }

  private fillShame(): void {
    find('#obstacles').append(...TOYS.map((kind, i) => {
      const li = document.createElement('li');
      const picture = make('i', { role: 'img', 'aria-label': t(kind) });
      thumb(picture, i);
      li.append(picture, text('b', figures('0')));
      return li;
    }));
  }

  private fillMedals(): void {
    const line = find<HTMLElement>('#medal');
    find('#medals').append(...MEDALS.map(({ name, how, sign }) => {
      const button = make('button', { type: 'button' });
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${sign}"/></svg>`;
      const tell = (): void => { line.textContent = `${t(name)}: ${lang === 'en' ? how.charAt(0).toLowerCase() + how.slice(1) : t(how)}`; };
      button.addEventListener('click', tell);
      button.addEventListener('pointerenter', tell);
      button.addEventListener('focus', tell);
      return wrap(button);
    }));
  }

  private fillShop(): void {
    find('#knits').append(...KNITS.map((k) => {
      const button = make('button', { type: 'button', 'data-id': k.id, 'data-price': String(k.price), 'data-name': t('{name} sweater', { name: t(k.name) }) });
      const dot = document.createElement('i');
      dot.style.background = `linear-gradient(120deg, ${css(k.wool.lit)} 30%, ${css(k.wool.deep)} 110%)`;
      button.append(dot, text('small', ''));
      button.addEventListener('click', () => {
        if (!this.buy(k.id, k.price, button)) return;
        this.save.knit = k.id;
        this.changed('hmph');
      });
      return wrap(button);
    }));
    find('#extras').append(...EXTRAS.map((x, i) => {
      const button = make('button', { type: 'button', 'data-id': x.id, 'data-price': String(x.price), 'data-name': t(x.name) });
      const picture = document.createElement('i');
      thumb(picture, TOYS.length + i);
      button.append(picture, text('b', t(x.name)), text('small', ''));
      button.addEventListener('click', () => {
        if (!this.buy(x.id, x.price, button)) return;
        this.save.extras = change(this.save.extras, x.id);
        this.changed('hmph');
      });
      return wrap(button);
    }));
  }

  private fillTrove(): void {
    find('#trove').append(...TRINKETS.map((id, i) => {
      const button = make('button', { type: 'button', 'data-id': id, 'aria-pressed': 'false' });
      const picture = document.createElement('i');
      picture.style.setProperty('--x', String(i % 7));
      picture.style.setProperty('--y', String(Math.floor(i / 7)));
      button.append(picture);
      button.addEventListener('click', () => {
        if (!this.shown.includes(id)) {
          find('#found').textContent = t('Still in the box.');
          this.refuse(button);
          return;
        }
        this.save.extras = change(this.save.extras, id);
        this.describe(id);
        this.changed('hmph');
      });
      return wrap(button);
    }));
  }

  private fillMenu(): void {
    find('#menu').append(...DISHES.map((dish, i) => {
      const button = make('button', { type: 'button', 'data-id': dish, 'aria-pressed': 'false' });
      const picture = document.createElement('i');
      thumb(picture, TOYS.length + EXTRAS.length + i);
      button.append(picture, text('b', t(dish)), text('small', ''));
      button.addEventListener('click', () => this.hooks.serve(dish));
      return wrap(button);
    }));
  }

  private buy(id: string, cost: number, button: HTMLElement): boolean {
    const { save } = this;
    if (save.owned.includes(id)) return true;
    if (save.fans < cost) {
      this.refuse(button);
      return false;
    }
    save.fans -= cost;
    save.owned.push(id);
    return true;
  }

  private refuse(button: HTMLElement): void {
    button.classList.remove('is-refused');
    void button.offsetWidth;
    button.classList.add('is-refused');
    this.hooks.say('nope');
  }

  private changed(mood: Mood): void {
    award(this.save, NO_DEEDS);
    keep(this.save);
    this.refresh();
    this.hooks.dress();
    this.hooks.say(mood);
  }
}

/** Picks one picture out of thumbs.webp, four in a row. */
const thumb = (picture: HTMLElement, n: number): void => {
  picture.style.setProperty('--x', String(n % 4));
  picture.style.setProperty('--y', String(Math.floor(n / 4)));
};

/** PLAYER 01 and so on. */
const place = (i: number): string => t('PLAYER {n}', { n: figures(`0${i + 1}`) });

const mark = (button: HTMLButtonElement, on: boolean): void => button.setAttribute('aria-pressed', String(on));

function make<K extends keyof HTMLElementTagNameMap>(tag: K, attributes: Record<string, string>): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function text<K extends keyof HTMLElementTagNameMap>(tag: K, content: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = content;
  return element;
}

const wrap = (button: HTMLElement): HTMLLIElement => {
  const li = document.createElement('li');
  li.append(button);
  return li;
};
