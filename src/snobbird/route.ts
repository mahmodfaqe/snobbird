interface Step {
  /** this step of the history belongs to a game, running or just lost */
  game?: boolean;
}

/** Rooms and games as steps in the browser's history, so that Back does not lead away from the page. */
export class Route {
  constructor(onStep: (room: string) => void) {
    // after a reload in the middle of a game there is no game any more
    if (this.step.game) history.replaceState(null, '');
    addEventListener('popstate', () => onStep(this.room));
  }

  /** The room the address asks for. */
  get room(): string {
    return location.hash.slice(1) || 'lobby';
  }

  enter(room: string): void {
    history.pushState(null, '', room === 'lobby' ? location.pathname + location.search : `#${room}`);
  }

  /** The next game takes the place of the last one. */
  startGame(): void {
    if (!this.step.game) history.pushState({ game: true }, '');
  }

  leaveGame(): void {
    if (this.step.game) history.back();
  }

  private get step(): Step {
    return (history.state ?? {}) as Step;
  }
}
