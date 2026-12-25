import { all, find, wait } from '../shared/dom.ts';
import { LATER, type Chapter } from './chapters.ts';

/** Turns the pages of the story with the two arrows or the arrow keys. */
export function setUpStory(calm: boolean, onTurn: (chapter: Chapter, index: number) => void): void {
  const story = find<HTMLElement>('#story');
  const title = find<HTMLElement>('#chapter');
  const number = find<HTMLElement>('#number');
  const says = find<HTMLElement>('#says');
  const book = find<HTMLElement>('.pages', story);
  const first = find<HTMLElement>('.columns', book);
  const chapters: Chapter[] = [
    { title: title.textContent, hour: 1, lines: all('p', first).map((p) => p.textContent) },
    ...LATER,
  ];
  // every page lies in the same place, so the longest one sets the height and the arrows never move
  const pages = [first, ...LATER.map(({ lines }) => {
    const page = document.createElement('div');
    page.className = 'columns is-off';
    page.append(...lines.map((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      return p;
    }));
    book.append(page);
    return page;
  })];
  let at = 0;
  let turn = 0;

  const show = async (to: number): Promise<void> => {
    at = (to + chapters.length) % chapters.length;
    const mine = ++turn;
    const chapter = chapters[at];
    onTurn(chapter, at);
    story.classList.add('is-turning');
    if (!calm) await wait(320);
    if (mine !== turn) return;
    pages.forEach((page, i) => page.classList.toggle('is-off', i !== at));
    title.textContent = chapter.title;
    number.textContent = `0${at + 1}`;
    says.textContent = `Chapter ${at + 1} of ${chapters.length}: ${chapter.title}`;
    story.classList.remove('is-turning', 'is-turned');
    void story.offsetWidth;
    story.classList.add('is-turned');
  };

  find('#back').addEventListener('click', () => void show(at - 1));
  find('#next').addEventListener('click', () => void show(at + 1));
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
    if (story.closest('.is-film')) return;
    if (e.key === 'ArrowRight') void show(at + 1);
    if (e.key === 'ArrowLeft') void show(at - 1);
  });
}
