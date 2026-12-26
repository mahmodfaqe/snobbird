import type { Dish } from './game/rules.ts';

/** What the bird has to say once the plate is empty, one line after the other. */
export const VERDICTS: Record<Dish, string[]> = {
  pasta: ['Al dente. Barely.', 'A nonna somewhere is weeping.', 'It needed more drama.'],
  shawarma: ['Extra garlic. As it should be.', 'Acceptable. Wrap another.', 'Nobody saw this.'],
  pizza: ['No pineapple. You may live.', 'Cold in the middle. Like me.', 'One slice? How modest.'],
  burger: ['Next time, a knife and fork.', 'Tall. I respect that.', 'My compliments to nobody.'],
  dolma: ['Rolled by hand. Judged by me.', 'Grandmother, you may continue.', 'Three? Bring the whole pot.'],
  gelato: ['Brain freeze. How dare it.', 'Sweet. Unlike me.', 'It melted before I was impressed.'],
};
