import { arrangeTree } from './arrange.ts';

self.onmessage = (e: MessageEvent<number>) => {
  const parts = arrangeTree(e.data);
  self.postMessage(parts, { transfer: Object.values(parts).map((a) => a.buffer as ArrayBuffer) });
};
