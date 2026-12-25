import type { Dish } from './game/rules.ts';

/** What the bird has to say once the plate is empty, one line after the other. */
export const VERDICTS: Record<Dish, string[]> = {
  pasta: ['Al dente. Barely.', 'A nonna somewhere is weeping.', 'It needed more drama.'],
  shawarma: ['Extra garlic. As it should be.', 'Acceptable. Wrap another.', 'Nobody saw this.'],
  pizza: ['No pineapple. You may live.', 'Cold in the middle. Like me.', 'One slice? How modest.'],
};
