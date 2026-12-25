const MAX_LAG = 12;

/** Ring and dot that stand in for the system pointer on devices with a mouse. */
export class Cursor {
  private readonly element: HTMLElement;
  private x = 0;
  private y = 0;
  private lagX = 0;
  private lagY = 0;
  private ring = 1;
  private ringTo = 1;
  private seen = false;
  private drawn = '';
  private readonly mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

  constructor(element: HTMLElement, interactive: string) {
    this.element = element;
    if (!this.mouse) return;
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      document.documentElement.classList.add('has-cursor');
      this.follow(e.clientX, e.clientY);
      const over = e.target instanceof Element && e.target.closest(interactive) !== null;
      if (e.buttons === 0) this.ringTo = over ? 0.72 : 1;
    }, { passive: true });
    addEventListener('pointerdown', () => { this.ringTo = 0.6; });
    addEventListener('pointerup', () => { this.ringTo = 1; });
    document.documentElement.addEventListener('pointerleave', () => this.hide());
  }

  /** Moves the ring. The game also calls this for a finger and for the arrow keys. */
  follow(x: number, y: number): void {
    if (this.seen) {
      this.lagX += this.x - x;
      this.lagY += this.y - y;
      const long = Math.hypot(this.lagX, this.lagY);
      if (long > MAX_LAG) {
        this.lagX *= MAX_LAG / long;
        this.lagY *= MAX_LAG / long;
      }
    } else {
      this.seen = true;
      this.element.classList.add('is-seen');
    }
    this.x = x;
    this.y = y;
    this.place();
  }

  hide(): void {
    this.seen = false;
    this.element.classList.remove('is-seen');
  }

  /** Fills the ring from 0 to 1. */
  fill(done: number): void {
    const value = done.toFixed(3);
    if (value === this.drawn) return;
    this.drawn = value;
    this.element.style.setProperty('--done', value);
  }

  update(dt: number): void {
    const settle = Math.exp(-dt * 24);
    this.lagX *= settle;
    this.lagY *= settle;
    this.ring += (this.ringTo - this.ring) * (1 - Math.exp(-dt * 16));
    if (!this.seen) return;
    this.place();
  }

  private place(): void {
    const { style } = this.element;
    style.transform = `translate3d(${this.x}px, ${this.y}px, 0)`;
    style.setProperty('--lag-x', this.lagX.toFixed(2));
    style.setProperty('--lag-y', this.lagY.toFixed(2));
    style.setProperty('--ring', this.ring.toFixed(3));
  }
}
