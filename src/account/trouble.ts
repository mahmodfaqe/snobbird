/** Why something did not work, as far as a visitor can do anything about it. */
export type Trouble = 'taken' | 'wrong' | 'weak' | 'email' | 'many' | 'offline' | 'again' | 'another' | 'stale' | 'other';

export class Refused extends Error {
  readonly trouble: Trouble;

  constructor(trouble: Trouble, detail: string = trouble) {
    super(detail);
    this.trouble = trouble;
  }
}

/** A request that tells a missing connection from an answer. */
export async function ask(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (error) {
    throw new Refused('offline', String(error));
  }
}
