import { READY } from '../account/config.ts';
import { googleReply } from '../account/google.ts';
import { keepOffline, setUpInstall } from '../app/install.ts';
import { comma, joined, lines, lower, num, setUpLanguages, t, translate } from '../i18n/language.ts';
import { Cursor } from '../shared/cursor.ts';
import { all, find } from '../shared/dom.ts';
import { called, change, isOnNeck, KNITS } from './closet.ts';
import type { Dinner } from './dinner.ts';
import type { Dish, Tally } from './game/rules.ts';
import { Sounds } from './game/sounds.ts';
import { DANCE } from './dance.ts';
import { APPLAUSE, judge, Jury } from './jury.ts';
import { BURST, SOBER } from './laugh.ts';
import { day } from './mail.ts';
import { award, NO_DEEDS } from './medals.ts';
import { receive, setUpMention } from './mention.ts';
import { Mimic } from './mimic.ts';
import { setUpNav } from './nav.ts';
import { answer, isQuestion } from './oracle.ts';
import { CHOO, Performer, type Act, type Mood } from './performer.ts';
import { Play } from './play.ts';
import { Portrait } from './portrait.ts';
import { Rooms, type RoomName } from './rooms.ts';
import { Route } from './route.ts';
import { Runway } from './runway.ts';
import { follow as followStorage, keep, load } from './save.ts';
import { Festival, feast, LENGTH, type Feast } from './festival.ts';
import { Weather } from './season.ts';
import { Temper } from './temper.ts';
import { found, isWrapped, TROVE } from './trove.ts';
import type { Unboxing } from './unboxing.ts';
import { View } from './view.ts';

document.documentElement.classList.add('is-awake');
// before anybody takes the address for the name of a room
const reply = READY ? googleReply() : null;
const dare = receive();

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;
/** the side on which the words stand, 1 on the right of the bird and -1 on the left */
const WORDS = joined ? -1 : 1;

const stage = find<HTMLElement>('#stage');
const arrow = find<SVGElement>('#arrow');
const sideEye = find<HTMLElement>('#side-eye');

for (const line of all<HTMLElement>('[data-letters]')) {
  const second = line.classList.contains('line-b');
  const offset = second ? 5 : 0;
  const heading = line.parentElement?.getAttribute('aria-label') ?? '';
  const words = lines(heading)[second ? 1 : 0] || line.textContent;
  // joined letters have to stay together, so there it is the words that come one by one
  line.replaceChildren(...(joined ? words.match(/\S+\s*/g) ?? [] : [...words]).map((letter, i) => {
    const span = document.createElement('span');
    span.textContent = letter;
    span.style.setProperty('--i', String(i + offset));
    return span;
  }));
}

translate(document.body);
setUpLanguages(find('#language'), find('#languages'));
document.title = `snobbird: ${lower(find('#title').getAttribute('aria-label') ?? '')}`;

const save = load();
// some medals are won on the other page
award(save, NO_DEEDS);
const performer = new Performer(calm);
performer.mirror = joined;
const temper = new Temper();
const cursor = new Cursor(find('#cursor'), 'a, button, input');
const view = new View(touch);
const runway = new Runway(calm, view);
const portrait = new Portrait();
const jury = new Jury();
const weather = calm ? null : new Weather();
// on the day itself nobody has asked for it, so it stays silent until something has woken the sound
const festival = new Festival(calm, () => sounds.boom());
const sounds = new Sounds(save.sound);
const { head } = view;

let pointer: { x: number; y: number } | null = null;
let keyboard = false;
addEventListener('keydown', () => { keyboard = true; }, true);
addEventListener('pointerdown', () => { keyboard = false; }, true);
let lastPoke = -Infinity;
let inside: ReturnType<typeof part> = null;
let script: number[] = [];
/** what is still to come of a laugh, a sneeze or a dance */
let turn: number[] = [];
let lastGame: Tally | null = null;
let dinner: Dinner | null = null;
let kitchen: 'coming' | 'open' | 'never' = 'coming';
/** what somebody asked for before the kitchen was open */
let ordered: Dish | null = null;
let unboxing: Unboxing | null = null;
/** the same for the table with the box; without one its things come out unseen */
let stand: 'coming' | 'open' | 'never' = 'coming';

/** Puts the focus on a button for people with a keyboard. Others would only see a stray ring. */
function land(button: string, heading: string): void {
  find<HTMLElement>(keyboard ? button : heading).focus({ preventScroll: true });
}

function dress(): void {
  const knit = KNITS.find((k) => k.id === save.knit) ?? KNITS[0];
  view.bird?.dress(rooms.character, knit.wool);
  sounds.deep = !rooms.character.lady;
  view.bird?.wardrobe.wear(save.extras);
  performer.jewelled = save.extras.some(isOnNeck);
  const worn = save.extras.map((id) => lower(t(called(id)))).filter(Boolean);
  const extras = worn.length ? t(', with {list}', { list: worn.join(comma) }) : '';
  find('#canvas').setAttribute('aria-label', t('{name}, a sulking ostrich in a knitted turtleneck ({knit}){extras}, wings folded. Eyes and head follow your pointer.', {
      name: t(rooms.character.name), knit: lower(t(knit.name)), extras,
    }));
}

/** It laughs, and is ashamed of it at once. */
function crackUp(): void {
  sounds.wake();
  sounds.laugh();
  temper.hush();
  turn = [
    window.setTimeout(() => temper.say('ha ha ha', (SOBER - BURST) * 1000 - 200), BURST * 1000),
    window.setTimeout(() => {
      temper.say('hmph', 2000);
      sober();
    }, SOBER * 1000),
  ];
}

function sneeze(): void {
  sounds.wake();
  sounds.sneeze(CHOO);
  temper.hush();
  turn = [
    window.setTimeout(() => temper.say('choo', 1100), CHOO * 1000),
    window.setTimeout(() => {
      temper.say('hmph', 1600);
      sober();
    }, 2700),
  ];
}

function dance(play: () => void): void {
  sounds.wake();
  play();
  temper.hush();
  turn = [window.setTimeout(() => {
    temper.say('meh', 2000);
    sober();
  }, DANCE * 1000 + 250)];
}

/** Ends whatever has a sound of its own, also when something else has interrupted it. */
function sober(): void {
  if (turn.length === 0) return;
  turn.forEach((id) => clearTimeout(id));
  turn = [];
  sounds.hush();
  sounds.rest();
}

/** Remembers that something has happened, for the missions. */
function witness(what: string): void {
  if (save.seen.includes(what)) return;
  save.seen.push(what);
  // during a game the medals are handed out there, with a word about each
  if (!play.on) award(save, NO_DEEDS);
  keep(save);
  rooms.refresh();
}

/** The jury on what the visitor's own bird has on. */
function score(): void {
  const marks = judge(save);
  const total = marks.reduce((sum, { points }) => sum + points, 0);
  jury.show(marks);
  save.fans += total * APPLAUSE;
  keep(save);
  rooms.refresh();
  find('#look').textContent = t('{n} of 30. {fans} new fans.', { n: total, fans: total * APPLAUSE });
  sounds.applause(1 + total / 14);
  turn = [window.setTimeout(sober, 3200)];
  if (total >= 24) witness('jury');
  performer.react(total >= 18 ? 'pfft' : 'ugh', WORDS);
  temper.say(total >= 18 ? 'pfft' : 'ugh');
}

function walk(): void {
  sober();
  if (view.bird) {
    jury.clear();
    // an address that leads straight here comes without the click that sound needs
    if (navigator.userActivation?.hasBeenActive !== false) sounds.wake();
    const length = runway.start(view.bird, performer, rooms.character, () => {
      dress();
      if (rooms.current === 'runway') score();
    });
    sounds.strut(length);
    turn = [window.setTimeout(sober, length * 1000 - 100)];
    witness('runway');
  } else temper.say('nope');
}

function react(mood: Mood, cost: number, side = WORDS): void {
  performer.react(mood, side);
  temper.say(mood);
  temper.spend(cost);
}

/** The bird has no eyes for the pointer while it plays, eats or shows its signs. */
const occupied = (): boolean => play.on || mimic.on || dinner?.busy === true || unboxing?.busy === true;

/** Takes something out of the box, and the bird puts it on. */
function pull(): void {
  if (unboxing?.busy) return;
  const button = find('#pull');
  if (stand === 'coming') {
    button.setAttribute('aria-busy', 'true');
    return;
  }
  button.removeAttribute('aria-busy');
  stopScript();
  sober();
  // the sound has to begin with the click itself
  sounds.wake();
  const got = rooms.pull();
  if (!got) return;
  performer.endAct();
  temper.hush();
  const { what } = got;
  const seen = (): void => {
    rooms.reveal(got);
    temper.say(!what ? 'meh' : TROVE[what].rank === 2 ? 'hmph' : TROVE[what].rank ? 'pfft' : 'meh');
  };
  const wear = (): void => {
    if (what && !save.extras.includes(what)) {
      save.extras = change(save.extras, what);
      keep(save);
    }
    rooms.refresh();
    dress();
  };
  const done = (): void => {
    sounds.rest();
    if (pointer && !touch) look(pointer.x, pointer.y);
    else performer.release();
    unboxing?.expect(rooms.next);
  };
  if (unboxing) unboxing.open(got, found(save).length, seen, wear, done);
  else for (const step of [seen, wear, done]) step();
}

/** Shows on the table what the visitor has left of the box. */
function lay(): void {
  unboxing?.set(isWrapped(save), found(save).length);
  if (rooms.current === 'box') unboxing?.expect(rooms.next);
}

function serve(dish: Dish): void {
  if (!dinner) {
    if (kitchen === 'never') react('nope', 3);
    else rooms.serve(ordered = dish);
    return;
  }
  stopScript();
  sober();
  performer.endAct();
  temper.hush();
  sounds.wake();
  rooms.serve(dish);
  dinner.serve(dish, () => temper.say('nom', 900), () => {
    rooms.finish(dish);
    temper.say('meh');
    sounds.rest();
    if (pointer && !touch) look(pointer.x, pointer.y);
    else performer.release();
  });
}

let danced = 0;

/** Plays a scene with its words and its sound. */
function act(name: Act): void {
  sober();
  performer.release();
  // every second dance is a halparke
  if (name === 'dance' && danced++ % 2) name = 'halparke';
  const loud = {
    laugh: crackUp, sneeze, dance: () => dance(() => sounds.tune()), halparke: () => dance(() => sounds.halparke()),
  }[name as string];
  loud?.();
  performer.perform(name);
  witness(name);
  if (loud) return;
  if (name === 'gasp' || name === 'faint') temper.hush();
  else temper.say(name === 'roll' ? 'ugh' : name === 'stop' ? 'nope' : name === 'clap' ? 'meh' : 'hmph', 2000);
}

const rooms = new Rooms(save, {
  dress,
  act: (name) => (mimic.on ? mimic.press(name) : act(name)),
  say: (mood) => {
    performer.react(mood, WORDS);
    temper.say(mood);
  },
  walk,
  serve,
  pull,
  opened: (name) => {
    const box = name === 'box';
    stage.classList.toggle('is-box', box);
    view.withdraw(box);
    if (box) {
      lay();
      unboxing?.enter();
    } else unboxing?.leave();
    if (name !== 'drama') mimic.stop();
    if (name !== 'dinner' && (ordered || dinner?.busy)) {
      ordered = null;
      dinner?.stop();
      rooms.serve(null);
      sounds.rest();
    }
    if (runway.walking && name !== 'runway') {
      sober();
      runway.stop();
      performer.endAct();
      dress();
    }
    if (name === 'runway' && view.bird) walk();
  },
  go: (room) => visit(room),
  rose: (level) => temper.announce(`${t('You are level {n}', { n: level })}.`),
});

const mimic = new Mimic({
  began: () => {
    stopScript();
    sober();
    performer.endAct();
    temper.hush();
    sounds.wake();
  },
  sign: (gesture, seconds, which, n) => {
    performer.sign(gesture, seconds, joined ? 1 - which : which);
    sounds.key(n);
  },
  tell: (words) => temper.announce(words),
  right: (length, fans) => {
    save.fans += fans;
    save.copied = Math.max(save.copied, length);
    keep(save);
    rooms.refresh();
    temper.say(length < 5 ? 'meh' : 'hmph', 1300);
  },
  wrong: () => {
    sounds.bonk();
    react('nope', 3);
  },
  ended: () => sounds.rest(),
});

const play = new Play(view, performer, temper, cursor, sounds, save, {
  began: () => {
    stopScript();
    sober();
    if (runway.walking) runway.stop();
    unboxing?.leave();
    dress();
  },
  ended: (result) => {
    rooms.refresh();
    pointer = null;
    performer.release();
    if (!result) {
      show('lobby');
      land('#start', '#title');
      return;
    }
    lastGame = result;
    performer.perform('faint');
    find('#won').textContent = `+${num(result.score)}`;
    find('#judged').textContent = num(result.judged);
    find('#record').textContent = num(play.rush ? save.rush : save.best);
    find('#over-tag').textContent = t(play.rush ? 'A rush of 60 seconds' : 'A snobbird game');
    if (!play.rush) settleDare(result.score);
    rooms.open('over');
    land('#again', '#over-title');
  },
  struck: witness,
  glared: () => {
    runway.fire();
    witness('glare');
  },
  left: () => route.leaveGame(),
});

const nav = setUpNav(visit, obey);

/** Words in the search that are no room but something the bird can do. */
const ORDERS: [RegExp, Act][] = [
  [/laugh|ha ?ha|joke|funny|پێکەن|پێبکەن|نوکتە|ضحک|نکتة|gül|kahkaha|şaka|خند|جوک/, 'laugh'], [/halpark|kurd|kürt|halay|govend|هەڵپەڕ|کورد|شایی|کرد|دبکة/, 'halparke'],
  [/danc|music|party|سەما|مۆسیقا|گۆرانی|رقص|موسیق|dans|müzik|parti/, 'dance'], [/sneez|choo|bless|پژم|عطس|hapş|çok yaşa/, 'sneeze'],
  [/faint|die|dead|بوورا|ببوورێ|إغماء|اغماء|bayıl|غش/, 'faint'], [/gasp|omg|shock|what|سەرسام|سەرسو|وای|شهق|صدمة|şaş|حیرت/, 'gasp'], [/clap|bravo|applau|چەپڵە|دەست ?خۆش|ئافەرین|تصفیق|برافو|alkış|تشویق|آفرین/, 'clap'],
  [/roll|bored|boring|بێزار|چاوسوو|تقلیب|ملل|devir|sıkıl|چشم ?.?غره|چرخاندن|حوصله/, 'roll'], [/side|eye|چاو|سەیر|نظرة|عین|bakış|göz|نگاه|چشم/, 'side'], [/hand|stop|talk|بوەستە|دەست|بەسە|قف|(^| )ید( |$)|\bdur|el işareti|ایست|دست/, 'stop'],
];

/** The feast comes to whoever asks for it, on any day of the year. */
function celebrate(which: Feast): void {
  if (rooms.current !== 'lobby') visit('lobby');
  sober();
  sounds.wake();
  festival.start(which);
  turn = [window.setTimeout(sober, LENGTH * 1000)];
  performer.sign('startle', 0.8);
  temper.say('ugh');
  witness('feast');
}

function obey(word: string): void {
  mimic.stop();
  if (runway.walking || occupied()) return;
  if (isQuestion(word)) {
    const [words, mood] = answer(word);
    sober();
    performer.endAct();
    performer.react(mood, WORDS);
    temper.reply(words);
    witness('question');
    return;
  }
  if (/sleep|nap|night|خەو|بنوو|نوم|(^| )نم( |$)|uyu|خواب/.test(word)) {
    nod();
    witness('word');
    return;
  }
  if (/tickl|rub|ختووک|دغدغ|gıdık|قلقلک/.test(word)) {
    act('laugh');
    witness('tickle');
    witness('word');
    return;
  }
  const wish: Feast | null = /new ?year|firework|سەری ساڵ|ئاگربازی|ألعاب ناریة|العاب ناریة|رأس السنة|havai ?fişek|yılbaşı|آتش ?.?بازی|سال نو/.test(word) ? 'new year' : /new ?roz|nowruz|fire|نەورۆز|ئاگر|نوروز|نیروز|nevruz|ateş|آتش/.test(word) ? 'newroz' : null;
  if (wish) {
    celebrate(wish);
    witness('word');
    return;
  }
  const order = ORDERS.find(([pattern]) => pattern.test(word));
  if (!order) {
    react('nope', 3);
    return;
  }
  act(order[1]);
  witness('word');
}

/** when the visitor last did anything */
let stirred = performance.now();
let sleeping = false;
/** how long nothing has to happen, in milliseconds */
const BORING = 45000;

function nod(): void {
  if (sleeping) return;
  sleeping = true;
  stopScript();
  sober();
  performer.endAct();
  performer.release();
  performer.sleep(true);
  // stays until it wakes up
  temper.say('zzz', 2 ** 31 - 1);
  // an order in the search is given by hand, and that hand is still moving
  stirred = performance.now() + 1500;
  witness('sleep');
}

function stir(): void {
  if (sleeping && performance.now() < stirred) return;
  stirred = performance.now();
  if (!sleeping) return;
  sleeping = false;
  performer.sleep(false);
  temper.say('hmph');
}
for (const sign of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(sign, stir, { capture: true, passive: true });

/** Goes to a room because the visitor wants to. */
function visit(room: string): void {
  stopScript();
  const from = rooms.current;
  if (from === room) return;
  show(room);
  if (from === 'over' && room === 'lobby') route.leaveGame();
  else route.enter(room);
  // the wing beside the box stays where it is
  if (room !== 'runway') react('pfft', 3, room === 'box' ? WORDS : -WORDS);
  temper.announce(rooms.title);
  if (view.compact.matches) scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
}

/** Says at the end of a game who has won, if somebody has sent the visitor here with a number to beat. */
function settleDare(score: number): void {
  if (!dare?.beat) return;
  const rival = dare.from ? `@${dare.from}` : t('your friend');
  find('#over-tag').textContent = score > dare.beat ? t('You beat {rival}', { rival }) : t('{n} short of beating {rival}', { n: dare.beat - score + 1, rival });
}

/** Opens a room by name; a name that does not exist leads to the lobby. */
function show(room: string): void {
  const name = nav.show(room) ? room : 'lobby';
  if (name !== room) nav.show(name);
  rooms.open(name as RoomName);
  document.title = `snobbird: ${lower(rooms.title)}`;
}

const route = new Route((room) => {
  portrait.close();
  play.leave();
  show(room);
});

function look(x: number, y: number): void {
  if (dinner?.busy || unboxing?.busy) return;
  performer.watch((x - head.x) / head.unit, (head.y - y) / head.unit);
}

function stopScript(): void {
  script.forEach((id) => clearTimeout(id));
  script = [];
}

/** Which part of the bird a point is on. */
function part(x: number, y: number): 'face' | 'wool' | 'wing' | null {
  const dx = (x - head.x) / head.unit;
  const dy = (y - head.y) / head.unit;
  if (dx * dx / 0.86 + (dy + 0.02) ** 2 / 0.5 < 1) return 'face';
  if (Math.abs(dx) < 0.62 && dy > 2.05 && dy < 2.85) return 'wing';
  if (dy > 1.2 && Math.abs(dx) < Math.min(0.92, 0.4 + (dy - 1.2) * 0.75)) return 'wool';
  return null;
}

function touchBird(x: number, y: number, pressed: boolean): void {
  const now = performance.now();
  const at = part(x, y);
  const entered = at !== inside;
  inside = at;
  if (!at || (!entered && !pressed) || performer.acting || occupied()) return;
  if (now - lastPoke < (pressed ? 350 : 1500)) return;
  lastPoke = now;
  const side = x < head.x ? -1 : 1;
  if (at === 'face') react('hmph', 28, side);
  else react(at === 'wing' ? 'nope' : 'ugh', 28, side);
}

/** Turns of a finger or pointer that rubs the bird, and where the last one was. */
const rub = { x: 0, way: 0, turns: 0, since: 0 };
const TICKLISH = 6;
/** shortest stroke that counts, in head units, and how long all of them may take, in milliseconds */
const STROKE = 0.12;
const RUBBING = 1800;

/** Back and forth, back and forth: nobody can keep a straight face. */
function tickle(x: number, y: number): void {
  const now = performance.now();
  if (!part(x, y) || performer.acting || occupied() || now - rub.since > RUBBING) {
    Object.assign(rub, { x, way: 0, turns: 0, since: now });
    return;
  }
  const way = Math.sign(x - rub.x);
  if (way === rub.way) {
    rub.x = x;
    return;
  }
  if (Math.abs(x - rub.x) < STROKE * head.unit) return;
  Object.assign(rub, { x, way, turns: rub.turns + 1 });
  if (rub.turns < TICKLISH) return;
  rub.turns = 0;
  act('laugh');
  witness('tickle');
}

const CONTROLS = 'a, button, input, .card, .room';

function follow(e: PointerEvent, pressed: boolean): void {
  // a second finger or the palm of a hand must not pull the gaze away
  if (!e.isPrimary) return;
  stopScript();
  pointer = { x: e.clientX, y: e.clientY };
  play.point(e.clientX, e.clientY, e.pointerType === 'touch');
  if (play.on) return;
  look(e.clientX, e.clientY);
  if (e.pointerType !== 'touch') tickle(e.clientX, e.clientY);
  if (e.target instanceof Element && e.target.closest(CONTROLS)) inside = null;
  else {
    if (pressed) inside = null;
    touchBird(e.clientX, e.clientY, pressed);
  }
}

addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch' || play.on) follow(e, false);
}, { passive: true });
addEventListener('pointerdown', (e) => follow(e, true), { passive: true });

// laptops with a touch screen send these too
addEventListener('touchmove', (e) => {
  if (play.on) return;
  const t = e.touches[0];
  pointer = { x: t.clientX, y: t.clientY };
  look(t.clientX, t.clientY);
  tickle(t.clientX, t.clientY);
}, { passive: true });
addEventListener('touchend', () => {
  window.setTimeout(() => {
    if (occupied()) return;
    pointer = null;
    performer.release();
  }, 1600);
}, { passive: true });
document.addEventListener('focusin', (e) => {
  if (play.on || !(e.target instanceof HTMLElement) || !e.target.matches(':focus-visible')) return;
  const r = e.target.getBoundingClientRect();
  stopScript();
  look(r.left + r.width / 2, r.top + r.height / 2);
});
document.documentElement.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'touch' || play.on) return;
  pointer = null;
  inside = null;
  if (!occupied()) performer.release();
});

/** Opening sequence. Until the visitor moves, the bird eyes each part as it arrives. */
function open(): void {
  stopScript();
  temper.hush();
  temper.reset();
  stage.classList.remove('play');
  void stage.offsetWidth;
  stage.classList.add('play');
  nav.replay();
  if (pointer && !touch) return;
  const glance = (ms: number, x: number, y: number): void => {
    script.push(window.setTimeout(() => performer.watch(joined ? -x : x, y), ms));
  };
  glance(0, 0, 0);
  if (view.compact.matches) {
    glance(550, 0.6, -2.2);
    glance(1500, -1.2, -2.6);
  } else {
    glance(420, 2, 0.3);
    glance(1250, 2.6, -1.5);
    glance(1750, -2.8, 0.2);
    glance(2500, -2.6, -1.9);
  }
  script.push(window.setTimeout(() => performer.release(), 3500));
}

const start = find<HTMLButtonElement>('#start');
let game: 'coming' | 'ready' | 'never' = 'coming';
/** the kind of game that was asked for last */
let rush = false;
const begin = (): void => {
  if (game === 'coming') start.setAttribute('aria-busy', 'true');
  else if (game === 'never') react('nope', 28);
  else {
    route.startGame();
    play.start(rush);
  }
};
/** Answers a visitor who pressed START before the game was there. */
function settle(outcome: 'ready' | 'never'): void {
  game = outcome;
  if (!start.hasAttribute('aria-busy')) return;
  start.removeAttribute('aria-busy');
  begin();
}
start.addEventListener('click', () => {
  rush = false;
  begin();
});
find('#again').addEventListener('click', begin);
for (const button of all<HTMLButtonElement>('[data-rush]')) {
  button.addEventListener('click', () => {
    rush = true;
    begin();
  });
}
find('#dare').addEventListener('click', () => visit('mention'));
find('#home').addEventListener('click', () => {
  show('lobby');
  route.leaveGame();
});
for (const button of all<HTMLButtonElement>('[data-portrait]')) {
  button.addEventListener('click', () => {
    if (!view.bird) {
      react('nope', 3);
      return;
    }
    runway.fire();
    const tally = rooms.current === 'over' ? lastGame : null;
    witness('portrait');
    void portrait.take({ bird: view.bird, character: rooms.character, fans: save.fans, tally });
  });
}
find('#watch').addEventListener('click', () => {
  pointer = null;
  open();
});

let aim = -40;
function pointArrow(dt: number): void {
  const r = sideEye.getBoundingClientRect();
  const { x, y } = play.urgent ?? pointer ?? head;
  const to = (Math.atan2(y - r.top - r.height / 2, x - r.left - r.width / 2) * 180) / Math.PI;
  const turn = ((to - aim + 540) % 360) - 180;
  aim += turn * (1 - Math.exp(-dt * 9));
  arrow.style.setProperty('--aim', `${aim.toFixed(1)}deg`);
}

/** Answers whoever has ordered before there was a kitchen. */
function openKitchen(table: Dinner | null): void {
  dinner = table;
  kitchen = table ? 'open' : 'never';
  if (!ordered) return;
  const dish = ordered;
  ordered = null;
  rooms.serve(null);
  serve(dish);
}

async function setTable(): Promise<void> {
  const { bird } = view;
  if (!bird) return;
  const cook = async (): Promise<void> => {
    const { Dinner: Table } = await import('./dinner.ts');
    const table = new Table(bird, performer, sounds);
    await table.prepare();
    openKitchen(table);
  };
  const wrap = async (): Promise<void> => {
    const { Unboxing: Stand } = await import('./unboxing.ts');
    const box = new Stand(bird, performer, sounds, -WORDS, calm);
    await box.prepare();
    setStand(box);
  };
  // first whatever somebody is already waiting for
  for (const make of rooms.current === 'box' ? [wrap, cook] : [cook, wrap]) await make();
  await bird.grow();
}

/** The table with the box is there, or it never will be. */
function setStand(box: Unboxing | null): void {
  unboxing = box;
  stand = box ? 'open' : 'never';
  if (rooms.current === 'box') {
    lay();
    unboxing?.enter();
  }
  if (find('#pull').hasAttribute('aria-busy')) pull();
}

let last = performance.now();
function frame(now: number): void {
  const ms = now - last;
  last = now;
  const dt = Math.min(ms / 1000, 0.1);
  cursor.update(dt);
  play.update(dt);
  dinner?.update(dt);
  unboxing?.update(dt);
  performer.waiting = !occupied();
  if (occupied() || runway.walking || performer.acting || document.hidden || document.querySelector('dialog[open]')) {
    stirred = Math.max(stirred, now);
  } else if (now - stirred > BORING && view.bird) nod();
  pointArrow(dt);
  runway.update(dt);
  const lobby = !play.on && rooms.current === 'lobby';
  weather?.update(dt, lobby && !festival.on);
  festival.update(dt, lobby, head);
  view.frame(ms, performer);
  requestAnimationFrame(frame);
}

if (import.meta.env.DEV) Object.assign(window, { snobbird: { play, view, performer, save, rooms, serve, mimic, pull, box: () => unboxing, keep: () => keep(save) } });

requestAnimationFrame(frame);
void Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1200))]).then(() => {
  open();
  if (route.room !== 'lobby') show(route.room);
});
view.wake(performer).then(() => {
  dress();
  // the address may have led straight to the runway, before there was anyone to walk
  if (rooms.current === 'runway') walk();
  return play.prepare();
}).then(() => {
  settle('ready');
  return setTable();
}).catch((error: unknown) => {
  // without WebGL the still picture stays in place, without the game the bird only says nope
  console.warn(view.bird ? 'Game unavailable' : '3D bird unavailable', error);
  if (game === 'coming') settle('never');
  if (kitchen === 'coming') openKitchen(null);
  if (stand === 'coming') setStand(null);
});
if (dare) {
  const rival = dare.from ? `@${dare.from}` : t('A friend');
  find('#lobby-tag').textContent = dare.beat ? t('{rival} dares you: {n} fans', { rival, n: dare.beat }) : t('{rival} mentioned you', { rival });
  window.setTimeout(() => {
    if (occupied() || rooms.current !== 'lobby') return;
    performer.react('hmph', WORDS);
    temper.call(dare.to, 4200);
  }, 3300);
}
/** On its own day a feast begins by itself. */
function keepFeast(): void {
  const which = feast();
  if (which && rooms.current === 'lobby' && !play.on) festival.start(which);
}
// a mention has the first word
if (!dare) window.setTimeout(keepFeast, 3600);
setUpMention({
  best: () => save.best,
  bird: () => t(rooms.character.name),
  mentioned: (name) => {
    performer.react('hmph', WORDS);
    temper.call(name);
    witness('mention');
  },
  missing: () => react('nope', 3),
});
setUpInstall();
keepOffline('./');
/** Something else has changed what is saved: another window, or the account. */
const catchUp = (): void => {
  rooms.refresh();
  if (!runway.walking) dress();
  lay();
};
followStorage(save, () => {
  award(save, NO_DEEDS);
  catchUp();
});

/** the day that mail and box are of; a window may stay open for longer than that */
let date = day();
const newDay = (): void => {
  if (document.hidden || day() === date) return;
  date = day();
  catchUp();
  keepFeast();
};
document.addEventListener('visibilitychange', newDay);
addEventListener('focus', newDay);
if (READY) {
  import('../account/dialog.ts').then(({ setUpAccount }) => setUpAccount(save, catchUp, reply), (error: unknown) => {
    console.warn('Accounts unavailable', error);
  });
}
