export interface Chapter {
  title: string;
  /** hour of the sky it is told under: 0 night, 1 sunset, 2 day */
  hour: number;
  lines: string[];
}

/** The first chapter stands in the page itself; these follow it. */
export const LATER: Chapter[] = [
  {
    title: 'The Long Walk',
    hour: 1.45,
    lines: [
      'Word travelled faster than smoke. From seven valleys they set out in winter, barefoot, with nothing in their hands.',
      'The water let some of them cross. It kept the others, and on still evenings their lanterns can be seen under the surface.',
      'Each was allowed one question at the roots. No one ever told what they had asked, only that the tree answered first.',
    ],
  },
  {
    title: 'The Vigil',
    hour: 0.2,
    lines: [
      'When the last king came to cut it down, the axe took leaf in his hands, and he stood there until the bark closed.',
      'Since then somebody always sits awake at the shore. The watch has changed nine hundred times and was never late.',
      'They say the flame leans toward whoever is lying. The watchers speak very little, and they always sit downwind.',
    ],
  },
  {
    title: 'The Quiet Year',
    hour: 2,
    lines: [
      'One spring the blossom fell all at once, and for a whole year the tree stood bare under an ordinary sky.',
      'People learned what shade was. They slept until noon, forgot the old names, and began to think the story had ended.',
      'Then a child found one warm coal in the sand and blew on it. The count of ages starts again from there.',
    ],
  },
];
