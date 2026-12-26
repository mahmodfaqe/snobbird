import type { Mood } from './performer.ts';

type Answer = [string, Mood];

const ENGLISH: Answer[] = [
  ['Obviously not.', 'nope'], ['Yes. Sadly.', 'ugh'], ['Ask a pigeon.', 'pfft'], ['Not in that outfit.', 'nope'],
  ['Everybody knows but you.', 'hmph'], ['After dinner.', 'pfft'], ['If you must.', 'ugh'], ['I saw this coming.', 'hmph'],
  ['Yes, but not for you.', 'pfft'], ['Never.', 'nope'], ['Ask me nicely.', 'hmph'], ['That is a question?', 'ugh'],
];
const KURDISH: Answer[] = [
  ['بێگومان نا.', 'nope'], ['بەڵێ. بەداخەوە.', 'ugh'], ['لە کۆترێک بپرسە.', 'pfft'], ['بەو جلانەوە؟ نا.', 'nope'],
  ['هەموو کەس دەیزانێت، تۆ نەبێت.', 'hmph'], ['دوای نانخواردن.', 'pfft'], ['ئەگەر هەر دەبێت.', 'ugh'], ['دەمزانی وا دەبێت.', 'hmph'],
  ['بەڵێ، بەڵام بۆ تۆ نا.', 'pfft'], ['هەرگیز.', 'nope'], ['بە جوانی بپرسە.', 'hmph'], ['ئەمە پرسیارە؟', 'ugh'],
];

export const isQuestion = (words: string): boolean => /[?؟]\s*$/.test(words);

/** Answers in the language of the question. The same question always gets the same answer: it does not change its mind. */
export function answer(question: string): Answer {
  const answers = /[\u0600-\u06ff]/.test(question.replace(/؟/g, '')) ? KURDISH : ENGLISH;
  let sum = 7;
  for (const letter of question.replace(/[\s?؟]+/g, '')) sum = (sum * 31 + letter.codePointAt(0)!) % 1000003;
  return answers[sum % answers.length];
}
