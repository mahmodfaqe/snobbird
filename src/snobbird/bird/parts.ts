import type { Strands } from './fur.ts';
import type { Sculpt } from './meshFile.ts';

export interface BirdParts {
  head: Sculpt;
  beak: Sculpt;
  down: Strands;
}

/** Unpacks the sculpt and grows the down in the background. */
export function fetchParts(url: string, strands: number): Promise<BirdParts> {
  const worker = new Worker(new URL('./bird.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<BirdParts>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent<BirdParts>) => resolve(e.data);
    worker.onerror = (e) => reject(new Error(e.message));
    worker.postMessage({ url: new URL(url, location.href).href, strands });
  }).finally(() => worker.terminate());
}
