export const find = <T extends Element>(selector: string, root: ParentNode = document): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing element: ${selector}`);
  return element;
};

export const all = <T extends Element>(selector: string, root: ParentNode = document): T[] =>
  [...root.querySelectorAll<T>(selector)];

/** iPhones put an English word in place of a name they do not know. This keeps what was typed. */
export const verbatim = (field: HTMLInputElement): void => field.setAttribute('autocorrect', 'off');

export const wait = (ms: number): Promise<void> =>
  new Promise((done) => setTimeout(done, ms));
