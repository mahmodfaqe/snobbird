import { num, t } from '../i18n/language.ts';
import { all, find } from '../shared/dom.ts';
import { EXTRAS, face, FLOCK, KNITS, tint, type Character } from './closet.ts';
import type { Save } from './save.ts';
import { isTrinket, TROVE, WORTH } from './trove.ts';

export interface Mark {
  judge: Character;
  points: number;
  words: string;
}

/** What each of them has a weakness for. */
const WEAKNESS: Record<string, string> = {
  snobsworth: 'crown', disdain: 'pearls', meh: 'shades', pfft: 'bow', nope: 'chain', ugh: 'diamond',
};
/** fans in clothes for one more point */
const PRICE = 9000;
const FAVOUR = 2;
const VERDICTS: [number, string[]][] = [
  [10, ['I would wear it.', 'I felt something.']],
  [8, ['Acceptable.', 'Fine. Fine!']],
  [6, ['I have seen worse.', 'It is clothing.']],
  [4, ['Was it dark?', 'Bold. Not good.']],
  [0, ['My eyes.', 'Is that a sweater?']],
];
/** fans for each point */
export const APPLAUSE = 10;

/** Any three of them, in the order of the flock. */
function bench(without: string): Character[] {
  const all = FLOCK.filter(({ id }) => id !== without);
  while (all.length > 3) all.splice(Math.floor(Math.random() * all.length), 1);
  return all;
}

/** Three of the flock look at what the visitor's bird has on. */
export function judge(save: Save): Mark[] {
  const { knit, extras, bird } = save;
  const spent = [...KNITS, ...EXTRAS]
    .filter(({ id }) => id === knit || (extras as string[]).includes(id))
    .reduce((sum, { price }) => sum + price, 0)
    + extras.filter(isTrinket).reduce((sum, id) => sum + WORTH[TROVE[id].rank], 0);
  return bench(bird).map((judge) => {
    const liked = (extras as string[]).includes(WEAKNESS[judge.id]) ? FAVOUR : 0;
    const points = Math.min(10, Math.max(1, Math.round(2.5 + Math.min(6, spent / PRICE) + liked + (Math.random() - 0.5) * 2)));
    const [, lines] = VERDICTS.find(([least]) => points >= least)!;
    return { judge, points, words: lines[Math.floor(Math.random() * lines.length)] };
  });
}

/** Their bench under the runway. */
export class Jury {
  private readonly list = find<HTMLElement>('#jury');

  clear(): void {
    this.list.hidden = true;
  }

  show(marks: Mark[]): void {
    all('li', this.list).forEach((li) => li.remove());
    marks.forEach(({ judge, points, words }, i) => {
      const li = document.createElement('li');
      li.innerHTML = `${face(judge)}<b></b><span></span><strong></strong>`;
      li.style.setProperty('--i', String(i));
      tint(li, judge);
      find('b', li).textContent = t(judge.name);
      find('span', li).textContent = t(words);
      find('strong', li).textContent = num(points);
      this.list.append(li);
    });
    this.list.hidden = false;
  }
}
