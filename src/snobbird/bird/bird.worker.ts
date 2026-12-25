import { growFur } from './fur.ts';
import { decode } from './meshFile.ts';
import type { BirdParts } from './parts.ts';

self.onmessage = async (e: MessageEvent<{ url: string; strands: number }>) => {
  const answer = await fetch(e.data.url);
  if (!answer.ok) throw new Error(`${e.data.url}: ${answer.status}`);
  const [head, beak] = decode(await answer.arrayBuffer());
  const parts: BirdParts = { head, beak, down: growFur(head, e.data.strands) };
  const buffers = [head, beak, parts.down].flatMap((part) => Object.values(part))
    .filter((v): v is Float32Array | Uint16Array => ArrayBuffer.isView(v))
    .map((v) => v.buffer as ArrayBuffer);
  self.postMessage(parts, { transfer: buffers });
};

self.addEventListener('unhandledrejection', (e) => {
  throw e.reason;
});
