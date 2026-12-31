/**
 * The site moved from biio.dev/snobbird to an address of its own, and what a browser keeps belongs to the
 * address it was kept for. So the first visit here asks a small page over there (bird-save.html in the
 * portfolio) for it. Has to be imported before anything that reads the storage.
 */
const HERE = 'https://bird.biio.dev';
const THERE = 'https://biio.dev';
const ASKED = 'moved';
const BROUGHT = 'moved-things';
/** How long after the start a page may still be opened anew, in milliseconds. */
const SOON = 4000;

type Things = Record<string, string>;

const isThings = (x: unknown): x is Things =>
  typeof x === 'object' && x !== null && Object.values(x).every((v) => typeof v === 'string');

const fans = (kept: string | null): number => {
  try {
    return Number((JSON.parse(kept ?? 'null') as { fans?: unknown } | null)?.fans) || 0;
  } catch {
    return 0;
  }
};

/** Whoever has already played here keeps the better of the two games. */
function unpack(): void {
  const things: unknown = JSON.parse(localStorage.getItem(BROUGHT) ?? 'null');
  localStorage.removeItem(BROUGHT);
  if (!isThings(things)) return;
  for (const [key, value] of Object.entries(things)) {
    const own = localStorage.getItem(key);
    if (own === null || (key === 'snobbird' && fans(value) >= fans(own))) localStorage.setItem(key, value);
  }
}

function ask(): void {
  const start = performance.now();
  const frame = document.createElement('iframe');
  frame.hidden = true;
  frame.title = '';
  frame.src = `${THERE}/bird-save.html`;
  addEventListener('message', (e) => {
    if (e.origin !== THERE || e.source !== frame.contentWindow || !isThings(e.data)) return;
    frame.remove();
    localStorage.setItem(ASKED, '1');
    if (Object.keys(e.data).length === 0) return;
    localStorage.setItem(BROUGHT, JSON.stringify(e.data));
    if (performance.now() - start < SOON) location.reload();
  });
  document.body.append(frame);
}

try {
  unpack();
  if (location.origin === HERE && localStorage.getItem(ASKED) === null) ask();
} catch {
  // without storage there is nothing to bring
}
