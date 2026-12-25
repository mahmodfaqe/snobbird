import { GOOGLE_CLIENT, GOOGLE_RETURN } from './config.ts';

/**
 * Sign-in with Google by way of its own page and back, in the same window. That works in every browser and
 * in the installed app on an iPhone, and it needs neither Google's script nor Firebase's library.
 */
const DOOR = 'https://accounts.google.com/o/oauth2/v2/auth';
const KEY = 'snobbird-google';
/** how long somebody may take there, in milliseconds */
const PATIENCE = 15 * 60 * 1000;

/** What Google was asked for: to let somebody in, or to make sure who wants to delete the account. */
export type Errand = 'enter' | 'erase';

export interface Reply {
  errand: Errand;
  /** null when the visitor has turned back */
  token: string | null;
}

interface Errands {
  errand: Errand;
  state: string;
  since: number;
  /** the room the visitor was in */
  room: string;
}

/** Google sends people back to no other address than the one it was told about. */
export const googleOpen = (): boolean => GOOGLE_CLIENT !== '' && new URL('./', location.href).href === GOOGLE_RETURN;

export function askGoogle(errand: Errand, email: string): void {
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(KEY, JSON.stringify({ errand, state, since: Date.now(), room: location.hash } satisfies Errands));
  const question = new URLSearchParams({
    client_id: GOOGLE_CLIENT, redirect_uri: GOOGLE_RETURN, response_type: 'token', scope: 'openid email',
    state, prompt: 'select_account',
  });
  if (email) question.set('login_hint', email);
  location.assign(`${DOOR}?${question}`);
}

/**
 * Takes Google's answer out of the address. Has to run before anything else reads the address, which
 * otherwise would be taken for the name of a room. An answer nobody here has asked for is thrown away.
 */
export function googleReply(): Reply | null {
  const said = new URLSearchParams(location.hash.slice(1));
  if (!said.has('state') || !(said.has('access_token') || said.has('error'))) return null;
  let asked: Errands | null = null;
  try {
    asked = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Errands | null;
    localStorage.removeItem(KEY);
  } catch {
    // without storage there is no question this could be the answer to
  }
  const mine = asked !== null && asked.state === said.get('state') && Date.now() - asked.since < PATIENCE;
  history.replaceState(null, '', location.pathname + location.search + (mine ? asked?.room ?? '' : ''));
  return mine && asked ? { errand: asked.errand, token: said.get('access_token') } : null;
}
