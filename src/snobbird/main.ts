import { READY } from '../account/config.ts';
import { googleReply } from '../account/google.ts';
import { keepOffline, setUpInstall } from '../app/install.ts';
import { Cursor } from '../shared/cursor.ts';
import { all, find } from '../shared/dom.ts';
import { EXTRAS, isNecklace, KNITS } from './closet.ts';
import type { Dinner } from './dinner.ts';
import type { Dish, Tally } from './game/rules.ts';
import { Sounds } from './game/sounds.ts';
import { DANCE } from './dance.ts';
import { BURST, SOBER } from './laugh.ts';
import { award, NO_DEEDS } from './medals.ts';
import { receive, setUpMention } from './mention.ts';
import { setUpNav } from './nav.ts';
import { CHOO, Performer, type Mood } from './performer.ts';
import { Play } from './play.ts';
import { Portrait } from './portrait.ts';
import { Rooms, type RoomName } from './rooms.ts';
import { Route } from './route.ts';
import { Runway } from './runway.ts';
import { follow as followStorage, keep, load } from './save.ts';
import { Temper } from './temper.ts';
import { View } from './view.ts';

document.documentElement.classList.add('is-awake');
// before anybody takes the address for the name of a room
const reply = READY ? googleReply() : null;
const dare = receive();

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch = matchMedia('(pointer: coarse)').matches;

const stage = find<HTMLElement>('#stage');
const arrow = find<SVGElement>('#arrow');
const sideEye = find<HTMLElement>('#side-eye');

for (const line of all<HTMLElement>('[data-letters]')) {
  const offset = line.classList.contains('line-b') ? 5 : 0;
  line.replaceChildren(...[...line.textContent].map((letter, i) => {
    const span = document.createElement('span');
    span.textContent = letter;
    span.style.setProperty('--i', String(i + offset));
    return span;
  }));
}

const save = load();
// some medals are won on the other page
award(save, NO_DEEDS);
const performer = new Performer(calm);
const temper = new Temper();
const cursor = new Cursor(find('#cursor'), 'a, button, input');
const view = new View(touch);
const runway = new Runway(calm, view);
const portrait = new Portrait();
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

/** Puts the focus on a button for people with a keyboard. Others would only see a stray ring. */
function land(button: string, heading: string): void {
  find<HTMLElement>(keyboard ? button : heading).focus({ preventScroll: true });
}

function dress(): void {
  const knit = KNITS.find((k) => k.id === save.knit) ?? KNITS[0];
  view.bird?.dress(rooms.character.coat, knit.wool);
  view.bird?.wardrobe.wear(save.extras);
  performer.jewelled = save.extras.some(isNecklace);
  const worn = EXTRAS.filter(({ id }) => save.extras.includes(id)).map(({ name }) => name.toLowerCase());
  const extras = worn.length ? `, with ${worn.join(' and ')}` : '';
  find('#canvas').setAttribute('aria-label', `${rooms.character.name}, a sulking ostrich in a knitted turtleneck (${knit.name.toLowerCase()})${extras}, wings folded. Eyes and head follow your pointer.`);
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

function dance(): void {
  sounds.wake();
  sounds.tune();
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
  keep(save);
  rooms.refresh();
}

function walk(): void {
  sober();
  if (view.bird) {
    runway.start(view.bird, performer, rooms.character, dress);
    witness('runway');
  } else temper.say('nope');
}

function react(mood: Mood, cost: number, side = 1): void {
  performer.react(mood, side);
  temper.say(mood);
  temper.spend(cost);
}

/** The bird has no eyes for the pointer while it plays or eats. */
const occupied = (): boolean => play.on || dinner?.busy === true;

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

const rooms = new Rooms(save, {
  dress,
  act: (name) => {
    sober();
    performer.release();
    const loud = { laugh: crackUp, sneeze, dance }[name as string];
    loud?.();
    performer.perform(name);
    witness(name);
    if (loud) return;
    if (name === 'gasp' || name === 'faint') temper.hush();
    else temper.say(name === 'roll' ? 'ugh' : name === 'stop' ? 'nope' : name === 'clap' ? 'meh' : 'hmph', 2000);
  },
  say: (mood) => {
    performer.react(mood, 1);
    temper.say(mood);
  },
  walk,
  serve,
  opened: (name) => {
    if (name !== 'dinner' && (ordered || dinner?.busy)) {
      ordered = null;
      dinner?.stop();
      rooms.serve(null);
      sounds.rest();
    }
    if (runway.walking && name !== 'runway') {
      runway.stop();
      performer.endAct();
      dress();
    }
    if (name === 'runway' && view.bird) walk();
  },
  go: (room) => visit(room),
  rose: (level) => temper.announce(`You are level ${level}.`),
});

const play = new Play(view, performer, temper, cursor, sounds, save, {
  began: () => {
    stopScript();
    sober();
    if (runway.walking) runway.stop();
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
    find('#won').textContent = `+${result.score.toLocaleString('en')}`;
    find('#judged').textContent = String(result.judged);
    find('#record').textContent = save.best.toLocaleString('en');
    settleDare(result.score);
    rooms.open('over');
    land('#again', '#over-title');
  },
  struck: () => witness('gold'),
  glared: () => {
    runway.fire();
    witness('glare');
  },
  left: () => route.leaveGame(),
});

const nav = setUpNav(visit);

/** Goes to a room because the visitor wants to. */
function visit(room: string): void {
  stopScript();
  const from = rooms.current;
  if (from === room) return;
  show(room);
  if (from === 'over' && room === 'lobby') route.leaveGame();
  else route.enter(room);
  if (room !== 'runway') react('pfft', 3, -1);
  temper.announce(rooms.title);
  if (view.compact.matches) scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
}

/** Says at the end of a game who has won, if somebody has sent the visitor here with a number to beat. */
function settleDare(score: number): void {
  if (!dare?.beat) return;
  const rival = dare.from ? `@${dare.from}` : 'your friend';
  find('#over-tag').textContent = score > dare.beat ? `You beat ${rival}` : `${(dare.beat - score + 1).toLocaleString('en')} short of beating ${rival}`;
}

/** Opens a room by name; a name that does not exist leads to the lobby. */
function show(room: string): void {
  const name = nav.show(room) ? room : 'lobby';
  if (name !== room) nav.show(name);
  rooms.open(name as RoomName);
  document.title = `snobbird: ${rooms.title.toLowerCase()}`;
}

const route = new Route((room) => {
  portrait.close();
  play.leave();
  show(room);
});

function look(x: number, y: number): void {
  if (dinner?.busy) return;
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
  if (!at || (!entered && !pressed) || performer.acting || dinner?.busy) return;
  if (now - lastPoke < (pressed ? 350 : 1500)) return;
  lastPoke = now;
  const side = x < head.x ? -1 : 1;
  if (at === 'face') react('hmph', 28, side);
  else react(at === 'wing' ? 'nope' : 'ugh', 28, side);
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
    script.push(window.setTimeout(() => performer.watch(x, y), ms));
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
const begin = (): void => {
  if (game === 'coming') start.setAttribute('aria-busy', 'true');
  else if (game === 'never') react('nope', 28);
  else {
    route.startGame();
    play.start();
  }
};
/** Answers a visitor who pressed START before the game was there. */
function settle(outcome: 'ready' | 'never'): void {
  game = outcome;
  if (!start.hasAttribute('aria-busy')) return;
  start.removeAttribute('aria-busy');
  begin();
}
start.addEventListener('click', begin);
find('#again').addEventListener('click', begin);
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
  const { Dinner: Table } = await import('./dinner.ts');
  const table = new Table(bird, performer, sounds);
  await table.prepare();
  openKitchen(table);
  await bird.grow();
}

let last = performance.now();
function frame(now: number): void {
  const ms = now - last;
  last = now;
  const dt = Math.min(ms / 1000, 0.1);
  cursor.update(dt);
  play.update(dt);
  dinner?.update(dt);
  performer.waiting = !occupied();
  pointArrow(dt);
  runway.update(dt);
  view.frame(ms, performer);
  requestAnimationFrame(frame);
}

if (import.meta.env.DEV) Object.assign(window, { snobbird: { play, view, performer, save, rooms, serve, keep: () => keep(save) } });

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
  openKitchen(null);
});
if (dare) {
  const rival = dare.from ? `@${dare.from}` : 'A friend';
  find('#lobby-tag').textContent = dare.beat ? `${rival} dares you: ${dare.beat.toLocaleString('en')} fans` : `${rival} mentioned you`;
  window.setTimeout(() => {
    if (occupied() || rooms.current !== 'lobby') return;
    performer.react('hmph', 1);
    temper.call(dare.to, 4200);
  }, 3300);
}
setUpMention({
  best: () => save.best,
  bird: () => rooms.character.name,
  mentioned: (name) => {
    performer.react('hmph', 1);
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
};
followStorage(save, catchUp);
if (READY) {
  import('../account/dialog.ts').then(({ setUpAccount }) => setUpAccount(save, catchUp, reply), (error: unknown) => {
    console.warn('Accounts unavailable', error);
  });
}
