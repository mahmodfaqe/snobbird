import { FIREBASE_PROJECT } from './config.ts';
import { ask, Refused } from './trouble.ts';

const SERVER = 'https://firestore.googleapis.com/v1/';
const DOCUMENTS = `projects/${FIREBASE_PROJECT}/databases/(default)/documents`;

/** One document for each account. Who may open it is decided by firestore.rules. */
const place = (uid: string): string => `${DOCUMENTS}/saves/${uid}`;

/** What is stored, and the moment it was, which tells later whether somebody else has changed it. */
export interface Stored {
  data: object;
  seen: string;
}

interface Answer {
  fields?: { data?: { stringValue?: string } };
  updateTime?: string;
  writeResults?: { updateTime?: string }[];
  error?: { status?: string; message?: string };
}

/** The document is not there, or not the one that was expected. */
const ELSEWHERE = ['NOT_FOUND', 'FAILED_PRECONDITION', 'ALREADY_EXISTS', 'ABORTED'];

/** Returns null where the document is missing or another device was faster. */
async function call(token: string, method: string, path: string, body?: object): Promise<Answer | null> {
  const response = await ask(SERVER + path, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    // the last request of a visit may go on after the page is closed
    keepalive: document.hidden,
  });
  const answer = (await response.json().catch(() => ({}))) as Answer;
  if (response.ok) return answer;
  const { status = '', message = `status ${response.status}` } = answer.error ?? {};
  if (response.status === 401) throw new Refused('stale', message);
  // a project without a database also answers that nothing was found
  if (ELSEWHERE.includes(status) && !/database .* does not exist/i.test(message)) return null;
  throw new Refused('other', message);
}

export async function read(token: string, uid: string): Promise<Stored | null> {
  const answer = await call(token, 'GET', place(uid));
  const text = answer?.fields?.data?.stringValue;
  if (!answer?.updateTime || text === undefined) return null;
  return { data: JSON.parse(text) as object, seen: answer.updateTime };
}

/**
 * Stores data in place of the version from the moment seen, or as the first one where seen is null.
 * Returns the new moment, or null when another device was faster.
 */
export async function write(token: string, uid: string, data: object, seen: string | null): Promise<string | null> {
  const answer = await call(token, 'POST', `${DOCUMENTS}:commit`, {
    writes: [{
      update: { name: place(uid), fields: { data: { stringValue: JSON.stringify(data) } } },
      currentDocument: seen === null ? { exists: false } : { updateTime: seen },
    }],
  });
  return answer?.writeResults?.[0]?.updateTime ?? null;
}

export async function wipe(token: string, uid: string): Promise<void> {
  await call(token, 'DELETE', place(uid));
}
