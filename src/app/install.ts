import { dismiss, present } from '../shared/dialog.ts';
import { all, find } from '../shared/dom.ts';

/** Chrome's offer to install the page, which it lets the page make at a time of its own. */
interface Offer extends Event {
  prompt(): Promise<unknown>;
}

/** Safari on iPhone and iPad; an iPad calls itself a Mac. */
const apple = (): boolean =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const installed = (): boolean =>
  matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches
  || (navigator as { standalone?: boolean }).standalone === true;

/** Stores the pages on the device once nothing more important is loading. home is the way to the first page. */
export function keepOffline(home: string): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  const register = (): void => {
    navigator.serviceWorker.register(new URL(`${home}sw.js`, location.href)).catch((error: unknown) => {
      console.warn('Not available offline', error);
    });
  };
  setTimeout(register, 2500);
}

/**
 * An iPhone shows white while an installed page starts, unless the page has offered a picture of exactly
 * the size of the screen by the time it is installed. So it is painted here, once for each way of holding it.
 */
async function offerSplash(): Promise<void> {
  const bird = new Image();
  bird.src = find<HTMLLinkElement>('link[rel="apple-touch-icon"]').href;
  await bird.decode();
  const [short, long] = [screen.width, screen.height].sort((a, b) => a - b);
  for (const [way, wide, high] of [['portrait', short, long], ['landscape', long, short]] as const) {
    const canvas = document.createElement('canvas');
    canvas.width = wide * devicePixelRatio;
    canvas.height = high * devicePixelRatio;
    const c = canvas.getContext('2d');
    if (!c) return;
    c.scale(devicePixelRatio, devicePixelRatio);
    c.fillStyle = '#c4a963';
    c.fillRect(0, 0, wide, high);
    const size = 116;
    c.beginPath();
    rounded(c, (wide - size) / 2, (high - size) / 2, size, 27);
    c.clip();
    c.drawImage(bird, (wide - size) / 2, (high - size) / 2, size, size);
    const link = document.createElement('link');
    link.rel = 'apple-touch-startup-image';
    // it takes nothing but a PNG whose media query names the device
    link.media = `screen and (device-width: ${short}px) and (device-height: ${long}px) and (-webkit-device-pixel-ratio: ${devicePixelRatio}) and (orientation: ${way})`;
    link.href = canvas.toDataURL('image/png');
    document.head.append(link);
  }
}

/** A square with round corners; roundRect is too young for the oldest phones. */
function rounded(c: CanvasRenderingContext2D, x: number, y: number, size: number, r: number): void {
  c.moveTo(x + r, y);
  c.arcTo(x + size, y, x + size, y + size, r);
  c.arcTo(x + size, y + size, x, y + size, r);
  c.arcTo(x, y + size, x, y, r);
  c.arcTo(x, y, x + size, y, r);
}

/** Shows the install buttons where the page can be installed and is not yet. */
export function setUpInstall(): void {
  const buttons = all<HTMLButtonElement>('[data-install]');
  const how = find<HTMLDialogElement>('#how');
  let offer: Offer | null = null;
  const show = (on: boolean): void => buttons.forEach((b) => { b.hidden = !on; });

  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer = e as Offer;
    show(true);
  });
  addEventListener('appinstalled', () => show(false));
  // Safari has no offer to pass on, only a way that has to be explained
  if (apple() && !installed()) {
    show(true);
    setTimeout(() => void offerSplash().catch(() => { /* then the start stays white */ }), 3000);
  }

  buttons.forEach((button) => button.addEventListener('click', () => {
    if (!offer) {
      present(how);
      return;
    }
    // an offer can be made only once; the browser brings a new one if it sees fit
    void offer.prompt();
    offer = null;
    show(false);
  }));
  how.addEventListener('click', (e) => {
    if (e.target === how || (e.target as Element).closest('[data-close]')) dismiss(how);
  });
}
