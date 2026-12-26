/**
 * Keeps both pages on the device, so that they open without a connection.
 * The build fills in the list of files and a version made from their contents (vite.config.ts).
 */
declare const FILES: string[];
declare const VERSION: string;

interface Lasting extends Event {
  waitUntil(work: Promise<unknown>): void;
}
interface Asking extends Lasting {
  readonly request: Request;
  respondWith(answer: Promise<Response>): void;
}

const NAME = `snobbird-${VERSION}`;
/** How long a page may take from the network before the stored one is shown, in milliseconds. */
const PATIENCE = 4000;
const HOME = new URL('./', location.href);

const full = (file: string): string => new URL(file, HOME).href;

/** Files with a fingerprint in their name never change, so an older store may still have them. */
async function fill(): Promise<void> {
  const store = await caches.open(NAME);
  await Promise.all(FILES.map(async (file) => {
    const url = full(file);
    const known = file.startsWith('assets/') ? await caches.match(url) : undefined;
    if (known) await store.put(url, known);
    else await store.add(new Request(url, { cache: 'reload' }));
  }));
}

async function tidy(): Promise<void> {
  const names = await caches.keys();
  await Promise.all(names.filter((n) => n.startsWith('snobbird-') && n !== NAME).map((n) => caches.delete(n)));
}

/** The stored page for an address, or the page for lost visitors. */
async function storedPage(url: URL): Promise<Response> {
  const inside = url.pathname.slice(HOME.pathname.length).replace(/index\.html$/, '');
  const page = inside === '' || inside === 'veldrah/' ? `${inside}index.html` : '404.html';
  const store = await caches.open(NAME);
  return (await store.match(full(page))) ?? Response.error();
}

/** Pages come from the network while there is one, so that a new version shows at once. */
async function page(request: Request): Promise<Response> {
  const late = new Promise<never>((_, reject) => { setTimeout(() => reject(new Error('late')), PATIENCE); });
  try {
    return await Promise.race([fetch(request), late]);
  } catch {
    return storedPage(new URL(request.url));
  }
}

async function file(request: Request): Promise<Response> {
  const store = await caches.open(NAME);
  // a module is asked for with other headers than those it was stored with, which some servers tell apart
  return (await store.match(request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request);
}

addEventListener('install', (e) => (e as Lasting).waitUntil(fill()));
addEventListener('activate', (e) => (e as Lasting).waitUntil(tidy()));
addEventListener('fetch', (e) => {
  const event = e as Asking;
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(HOME.href)) return;
  event.respondWith(request.mode === 'navigate' ? page(request) : file(request));
});
