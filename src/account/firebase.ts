import { FIREBASE_KEY } from './config.ts';
import { ask, Refused, type Trouble } from './trouble.ts';

/** Sign-in with the plain HTTP interface of Firebase Authentication, which spares the page its library. */
const ACCOUNTS = 'https://identitytoolkit.googleapis.com/v1/accounts';
const TOKENS = 'https://securetoken.googleapis.com/v1/token';

export interface Visitor {
  uid: string;
  email: string;
  /** proves for an hour who somebody is */
  token: string;
  until: number;
  /** gets the next token */
  refresh: string;
  /** the account was made just now */
  isNew: boolean;
}

const REASONS: [RegExp, Trouble][] = [
  [/^EMAIL_EXISTS/, 'taken'],
  [/^(INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|USER_DISABLED|MISSING_PASSWORD)/, 'wrong'],
  [/^(WEAK_PASSWORD|PASSWORD_DOES_NOT_MEET_REQUIREMENTS)/, 'weak'],
  [/^(INVALID_EMAIL|MISSING_EMAIL)/, 'email'],
  [/^(TOO_MANY_ATTEMPTS_TRY_LATER|QUOTA_EXCEEDED|RESET_PASSWORD_EXCEED_LIMIT)/, 'many'],
  [/^(TOKEN_EXPIRED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN|INVALID_ID_TOKEN|CREDENTIAL_TOO_OLD_LOGIN_AGAIN)/, 'again'],
];

interface Answer {
  localId?: string;
  email?: string;
  idToken?: string;
  refreshToken?: string;
  expiresIn?: string;
  needConfirmation?: boolean;
  isNewUser?: boolean;
  id_token?: string;
  refresh_token?: string;
  expires_in?: string;
  error?: { message?: string };
}

async function post(url: string, body: BodyInit, type: string): Promise<Answer> {
  const response = await ask(`${url}?key=${encodeURIComponent(FIREBASE_KEY)}`, {
    method: 'POST', headers: { 'Content-Type': type }, body,
  });
  const answer = (await response.json().catch(() => ({}))) as Answer;
  if (response.ok) return answer;
  const why = answer.error?.message ?? `status ${response.status}`;
  throw new Refused(REASONS.find(([pattern]) => pattern.test(why))?.[1] ?? 'other', why);
}

const account = (action: string, body: object): Promise<Answer> =>
  post(`${ACCOUNTS}:${action}`, JSON.stringify(body), 'application/json');

/** A minute early, so that a token does not run out on its way. */
const lasts = (seconds = '3600'): number => Date.now() + (Number(seconds) - 60) * 1000;

const visitor = (a: Answer, email = ''): Visitor => ({
  uid: a.localId ?? '', email: a.email ?? email, token: a.idToken ?? '', until: lasts(a.expiresIn), refresh: a.refreshToken ?? '',
  isNew: a.isNewUser === true,
});

/** create makes a new account, otherwise an existing one is opened. */
export async function enter(create: boolean, email: string, password: string): Promise<Visitor> {
  return visitor(await account(create ? 'signUp' : 'signInWithPassword', { email, password, returnSecureToken: true }), email);
}

/** Opens the account of whoever Google says it is, and makes one at the first visit. */
export async function enterWithGoogle(googleToken: string): Promise<Visitor> {
  const a = await account('signInWithIdp', {
    postBody: new URLSearchParams({ access_token: googleToken, providerId: 'google.com' }).toString(),
    requestUri: 'http://localhost', returnSecureToken: true,
  });
  // Firebase would rather have the password of the account that this address has already
  if (a.needConfirmation || !a.idToken) throw new Refused('taken');
  return visitor(a);
}

export async function renew(refresh: string): Promise<Pick<Visitor, 'token' | 'until' | 'refresh'>> {
  const form = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refresh });
  const a = await post(TOKENS, form.toString(), 'application/x-www-form-urlencoded');
  return { token: a.id_token ?? '', until: lasts(a.expires_in), refresh: a.refresh_token ?? refresh };
}

/** Lets Firebase send a letter with a link for a new password. */
export async function forgot(email: string): Promise<void> {
  await account('sendOobCode', { requestType: 'PASSWORD_RESET', email });
}

/** Only works with a token that is a few minutes old at most. */
export async function erase(token: string): Promise<void> {
  await account('delete', { idToken: token });
}
