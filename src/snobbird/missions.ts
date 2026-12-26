import { isNecklace } from './closet.ts';
import type { Dish, Toy } from './game/rules.ts';
import type { Save } from './save.ts';
import { found, TRINKETS } from './trove.ts';

export interface Mission {
  id: string;
  /** in English, with the goal as {n} */
  what: string;
  goal: number;
  /** what it pays, in fans */
  fans: number;
  /** the room where it can be done */
  room: string;
  has(save: Save): number;
}

/** What has to be seen once. The acts have the names they have in the drama club. */
export const ACTS = ['side', 'roll', 'gasp', 'faint', 'stop', 'clap', 'laugh', 'sneeze', 'dance'];

const total = (counts: Partial<Record<string, number>>): number => Object.values(counts).reduce<number>((all, n) => all + (n ?? 0), 0);
const judge = (kind: Toy, many: string, goal: number, fans: number): Mission => ({
  id: `judge-${kind}`, what: `Judge {n} ${many}`, goal, fans, room: 'lobby', has: (save) => save.judged[kind] ?? 0,
});
const crowd = (goal: number, fans: number): Mission => ({
  id: `judge-${goal}`, what: 'Judge {n} things in all', goal, fans, room: 'lobby', has: (save) => total(save.judged),
});
const score = (goal: number, fans: number): Mission => ({
  id: `score-${goal}`, what: 'Win {n} fans in one game', goal, fans, room: 'lobby', has: (save) => save.best,
});
const eat = (dish: Dish, what: string, fans: number): Mission => ({
  id: `eat-${dish}`, what, goal: 1, fans, room: 'dinner', has: (save) => save.eaten[dish] ?? 0,
});
const once = (seen: string, what: string, fans: number, room: string): Mission => ({
  id: `once-${seen}`, what, goal: 1, fans, room, has: (save) => Number(save.seen.includes(seen)),
});
const furnish = (goal: number, fans: number): Mission => ({
  id: `home-${goal}`, what: goal === 1 ? 'Put something into the mansion' : 'Put {n} things into the mansion', goal, fans, room: 'mansion',
  has: (save) => save.owned.filter((id) => id.startsWith('home-')).length,
});

const collect = (goal: number, fans: number): Mission => ({
  id: `box-${goal}`, what: goal === 1 ? 'Take something out of the box' : 'Find {n} things in the box', goal, fans, room: 'box', has: (save) => found(save).length,
});

const MISSIONS: Mission[] = [
  crowd(5, 300),
  collect(1, 500),
  once('laugh', 'Make it laugh', 300, 'drama'),
  eat('pizza', 'Serve a pizza', 300),
  judge('cactus', 'cacti', 10, 600),
  furnish(1, 500),
  once('runway', 'Send it down the runway', 400, 'runway'),
  score(2000, 800),
  { id: 'acts', what: 'See every act of the drama club', goal: ACTS.length, fans: 800, room: 'drama', has: (save) => ACTS.filter((act) => save.seen.includes(act)).length },
  once('dance', 'Make it dance', 500, 'drama'),
  once('mention', 'Mention a friend#mission', 500, 'mention'),
  { id: 'copy', what: 'Copy the bird, a row of {n}', goal: 5, fans: 1000, room: 'drama', has: (save) => save.copied },
  judge('duck', 'ducks', 15, 900),
  once('glare', 'Use the glare in a game', 700, 'lobby'),
  { id: 'necklace', what: 'Buy a necklace', goal: 1, fans: 1000, room: 'shop', has: (save) => Number(save.owned.some(isNecklace)) },
  crowd(100, 1500),
  once('gold', 'Judge something made of gold', 1200, 'lobby'),
  collect(5, 1500),
  once('word', 'Type "dance" into the search', 600, 'lobby'),
  once('question', 'Ask a question in the search', 600, 'lobby'),
  once('portrait', 'Take its portrait', 400, 'lobby'),
  furnish(4, 2000),
  once('sleep', 'Bore it to sleep', 800, 'lobby'),
  once('jury', 'Get 24 points from the jury', 2000, 'runway'),
  score(5000, 2000),
  { id: 'rush', what: 'Win {n} fans in a rush', goal: 3000, fans: 2000, room: 'lobby', has: (save) => save.rush },
  { id: 'plates', what: 'Empty {n} plates', goal: 20, fans: 1500, room: 'dinner', has: (save) => total(save.eaten) },
  judge('disco', 'disco balls', 25, 1500),
  { id: 'medals', what: 'Win {n} medals', goal: 5, fans: 2500, room: 'shame', has: (save) => save.medals.length },
  once('giant', 'Stare down a giant', 2500, 'lobby'),
  once('halparke', 'Find its Kurdish dance', 1500, 'drama'),
  once('feast', 'Search for fireworks', 900, 'lobby'),
  { id: 'copy-10', what: 'Copy the bird, a row of {n}', goal: 10, fans: 4000, room: 'drama', has: (save) => save.copied },
  furnish(8, 5000),
  score(10000, 4000),
  furnish(12, 8000),
  collect(TRINKETS.length, 6000),
];

/** how many are open at the same time */
const OPEN = 3;

/** After the last mission there is always one more. */
function* endless(): Generator<Mission> {
  yield* MISSIONS;
  for (let goal = 500; ; goal += 250) yield crowd(goal, 3000);
}

/** The missions that are open now. */
export function open(save: Save): Mission[] {
  const now: Mission[] = [];
  for (const mission of endless()) {
    if (!save.missions.includes(mission.id)) now.push(mission);
    if (now.length === OPEN) break;
  }
  return now;
}

export const isDone = (mission: Mission, save: Save): boolean => mission.has(save) >= mission.goal;

export const ready = (save: Save): Mission[] => open(save).filter((mission) => isDone(mission, save));

/** What a mission pays, for the account, which must not pay it twice. */
export function pay(id: string): number {
  const mission = MISSIONS.find((m) => m.id === id);
  return mission?.fans ?? (id.startsWith('judge-') ? 3000 : 0);
}
