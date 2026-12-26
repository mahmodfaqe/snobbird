import { lower } from '../i18n/language.ts';
import { all, find } from '../shared/dom.ts';

export interface Nav {
  /** Marks a room without opening it. False when there is no such room. */
  show(room: string): boolean;
  replay(): void;
}

/** Menu pills with a highlight that glides to the current one, and a search over them. What is no room goes to onWord. */
export function setUpNav(onPick: (room: string) => void, onWord: (word: string) => void): Nav {
  const nav = find<HTMLElement>('#nav');
  const glide = find<HTMLElement>('#glide');
  const buttons = all<HTMLButtonElement>('button', nav);
  let current = buttons[0];

  const rest = (at: HTMLButtonElement, move: boolean): void => {
    glide.classList.toggle('is-moving', move);
    glide.style.setProperty('--x', String(at.offsetLeft));
    glide.style.setProperty('--w', String(at.offsetWidth));
  };

  const pick = (button: HTMLButtonElement): void => {
    buttons.forEach((b) => b.removeAttribute('aria-current'));
    button.setAttribute('aria-current', 'page');
    current = button;
    rest(button, true);
    if (nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo({ left: button.offsetLeft - (nav.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
    }
  };

  nav.addEventListener('click', (e) => {
    const button = (e.target as Element).closest('button');
    if (!button) return;
    pick(button);
    onPick(button.dataset.go ?? '');
  });
  new ResizeObserver(() => rest(current, false)).observe(nav);
  void document.fonts.ready.then(() => rest(current, false));

  const form = find<HTMLFormElement>('#search');
  const input = find<HTMLInputElement>('#query');
  const toggle = find<HTMLButtonElement>('#find');
  const setOpen = (open: boolean): void => {
    form.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    input.tabIndex = open ? 0 : -1;
    if (open) input.focus();
    else input.value = '';
  };
  /** Small letters, one kind of i, and the Kurdish letters for those of an Arabic keyboard. */
  const plain = (words: string): string => lower(words.trim()).replace(/i\u0307|ı/g, 'i').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک');
  const match = (): HTMLButtonElement | undefined => {
    const wanted = plain(input.value);
    return wanted ? buttons.find((b) => plain(`${b.textContent} ${b.dataset.go ?? ''} ${b.dataset.words ?? ''}`).includes(wanted)) : undefined;
  };
  input.addEventListener('input', () => rest(match() ?? current, true));
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    setOpen(false);
    toggle.focus();
    rest(current, true);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!form.classList.contains('is-open')) {
      setOpen(true);
      return;
    }
    const found = match();
    if (found) {
      pick(found);
      onPick(found.dataset.go ?? '');
    } else if (input.value.trim()) onWord(plain(input.value));
    setOpen(false);
  });
  form.addEventListener('focusout', (e) => {
    if (e.relatedTarget instanceof Node && form.contains(e.relatedTarget)) return;
    if (!input.value) setOpen(false);
  });

  const more = find<HTMLButtonElement>('#more');
  const designs = find<HTMLElement>('#designs');
  const show = (open: boolean): void => {
    designs.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
  };
  more.addEventListener('click', () => show(designs.hidden !== false));
  designs.addEventListener('click', () => show(false));
  document.addEventListener('pointerdown', (e) => {
    if (!designs.hidden && e.target instanceof Element && !e.target.closest('#more, #designs')) show(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !designs.hidden) {
      show(false);
      more.focus();
    }
  });

  return {
    show: (room) => {
      const button = buttons.find((b) => b.dataset.go === room);
      if (button) pick(button);
      return button !== undefined;
    },
    replay: () => {
      rest(buttons[(buttons.indexOf(current) + 1) % buttons.length], false);
      setTimeout(() => rest(current, true), 1050);
    },
  };
}
