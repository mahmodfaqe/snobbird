import { lang, type Lang } from '../i18n/language.ts';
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

const ARABIC: Answer[] = [
  ['طبعًا لا.', 'nope'], ['نعم. للأسف.', 'ugh'], ['اسأل حمامة.', 'pfft'], ['بهذه الملابس؟ لا.', 'nope'],
  ['الجميع يعرف إلا أنت.', 'hmph'], ['بعد العشاء.', 'pfft'], ['إن كان لا بد.', 'ugh'], ['كنت أتوقع ذلك.', 'hmph'],
  ['نعم، لكن ليس لك.', 'pfft'], ['أبدًا.', 'nope'], ['اسألني بلطف.', 'hmph'], ['أهذا سؤال؟', 'ugh'],
];
const TURKISH: Answer[] = [
  ['Tabii ki hayır.', 'nope'], ['Evet. Ne yazık ki.', 'ugh'], ['Bir güvercine sor.', 'pfft'], ['Bu kıyafetle mi? Hayır.', 'nope'],
  ['Senden başka herkes biliyor.', 'hmph'], ['Yemekten sonra.', 'pfft'], ['Mecbursan.', 'ugh'], ['Bunu bekliyordum.', 'hmph'],
  ['Evet, ama sana değil.', 'pfft'], ['Asla.', 'nope'], ['Kibarca sor.', 'hmph'], ['Bu bir soru mu?', 'ugh'],
];
const PERSIAN: Answer[] = [
  ['معلوم است که نه.', 'nope'], ['بله. متأسفانه.', 'ugh'], ['از یک کبوتر بپرس.', 'pfft'], ['با این لباس؟ نه.', 'nope'],
  ['همه می‌دانند جز تو.', 'hmph'], ['بعد از شام.', 'pfft'], ['اگر مجبوری.', 'ugh'], ['می‌دانستم این‌طور می‌شود.', 'hmph'],
  ['بله، ولی نه برای تو.', 'pfft'], ['هرگز.', 'nope'], ['مؤدبانه بپرس.', 'hmph'], ['این هم شد سؤال؟', 'ugh'],
];
const ANSWERS: Record<Lang, Answer[]> = { en: ENGLISH, ckb: KURDISH, ar: ARABIC, tr: TURKISH, fa: PERSIAN };

/** The language of a question, by its letters first and then by that of the page. */
function language(question: string): Lang {
  const words = question.replace(/؟/g, '');
  if (!/[\u0600-\u06ff]/.test(words)) return /[ğışç]/.test(words) || lang === 'tr' ? 'tr' : 'en';
  if (/[ەڕڵۆێڤ]/.test(words)) return 'ckb';
  if (lang === 'ar' || lang === 'fa' || lang === 'ckb') return lang;
  if (/[ةأإ]|(^|\s)(هل|لماذا|این)\s/.test(words)) return 'ar';
  return /[پچژگآ]/.test(words) ? 'fa' : 'ckb';
}

export const isQuestion = (words: string): boolean => /[?؟]\s*$/.test(words);

/** Answers in the language of the question. The same question always gets the same answer: it does not change its mind. */
export function answer(question: string): Answer {
  const answers = ANSWERS[language(question)];
  let sum = 7;
  for (const letter of question.replace(/[\s?؟]+/g, '')) sum = (sum * 31 + letter.codePointAt(0)!) % 1000003;
  return answers[sum % answers.length];
}
