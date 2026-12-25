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

  constructor(element: HTMLElement, interactive: string) {
    this.element = element;
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (this.seen) {
        this.lagX += this.x - e.clientX;
        this.lagY += this.y - e.clientY;
        const long = Math.hypot(this.lagX, this.lagY);
        if (long > MAX_LAG) {
          this.lagX *= MAX_LAG / long;
          this.lagY *= MAX_LAG / long;
        }
      } else {
        this.seen = true;
        document.documentElement.classList.add('has-cursor');
        element.classList.add('is-seen');
      }
      this.x = e.clientX;
      this.y = e.clientY;
      const over = e.target instanceof Element && e.target.closest(interactive) !== null;
      if (e.buttons === 0) this.ringTo = over ? 0.72 : 1;
      this.place();
    }, { passive: true });
    addEventListener('pointerdown', () => { this.ringTo = 0.6; });
    addEventListener('pointerup', () => { this.ringTo = 1; });
    document.documentElement.addEventListener('pointerleave', () => {
      this.seen = false;
      element.classList.remove('is-seen');
    });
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
