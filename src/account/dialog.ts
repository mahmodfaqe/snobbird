import { dismiss, present } from '../shared/dialog.ts';
import { t, translate } from '../i18n/language.ts';
import { all, find } from '../shared/dom.ts';
import type { Save } from '../snobbird/save.ts';
import { Account, type State } from './Account.ts';
import { askGoogle, googleOpen, type Reply } from './google.ts';
import { Refused, type Trouble } from './trouble.ts';

type Page = 'join' | 'open' | 'mine' | 'erase' | 'wait';

const SAYS: Record<Trouble, string> = {
  taken: 'This e-mail has an account already. Sign in instead.',
  wrong: 'Wrong e-mail or password.',
  weak: 'At least 6 characters, please.',
  email: 'That is not an e-mail address.',
  many: 'Too many attempts. Try again in a while.',
  offline: 'No connection. Try again later.',
  again: 'Please sign in again.',
  another: 'That is another account at Google. Nothing was deleted.',
  stale: 'It did not work. Try again later.',
  other: 'It did not work. Try again later.',
};

const STANDS: Record<State, string> = {
  out: '',
  kept: 'Everything is kept.',
  saving: 'Saving.',
  waiting: 'Kept on this device for now. It goes to your account as soon as it can.',
  again: 'Please sign in again.',
};

const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/></svg>';
const CROSS = '<svg viewBox="0 0 28 28" aria-hidden="true"><path d="m7 7 14 14M21 7 7 21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';

const G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#ea4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285f4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#fbbc05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34a853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

const MARKUP = `
<h2 id="account-title"></h2>
<div class="account-tabs" data-on="join open" role="group" aria-label="Account">
  <button type="button" data-page="join">New here</button>
  <button type="button" data-page="open">I have one</button>
</div>
<p class="account-lead" id="account-lead"></p>
<div class="account-google" data-on="join open">
  <button type="button" data-google>${G}Continue with Google</button>
  <p aria-hidden="true">or</p>
</div>
<form novalidate aria-describedby="account-lead">
  <label data-on="join open">E-mail
    <input type="email" name="email" autocomplete="username" inputmode="email" autocapitalize="none" spellcheck="false" maxlength="200">
  </label>
  <label data-on="join open erase">Password
    <span class="account-secret">
      <input type="password" name="password" maxlength="200">
      <button type="button" data-show aria-pressed="false" aria-label="Show the password">${EYE}</button>
    </span>
  </label>
  <p class="account-note" role="alert"></p>
  <div class="frame-tools">
    <button type="submit" data-on="join open mine erase"></button>
    <button type="button" data-close aria-label="Close">${CROSS}</button>
  </div>
</form>
<p class="account-more">
  <span data-on="join">The bird learns your e-mail address, nothing more.</span>
  <button type="button" data-on="open" data-forgot>Forgot the password?</button>
  <button type="button" data-on="mine" data-page="erase">Delete the account</button>
  <button type="button" data-on="erase" data-page="mine">Keep the account</button>
</p>`;

const TITLES: Record<Page, string> = { join: 'Keep your fans', open: 'Welcome back', mine: 'You are kept', erase: 'Leave for good', wait: 'One moment' };
const LEADS: Record<Page, string> = {
  join: 'An account keeps your fans, sweaters, medals and dinners, on every device.',
  open: 'Sign in, and everything you left comes back.',
  mine: '',
  erase: 'This deletes the account and all it keeps. What is on this device stays. Type your password to go on.',
  wait: 'Google has answered. The bird is checking the list.',
};
const ERASE_WITH_GOOGLE = 'This deletes the account and all it keeps. What is on this device stays. Google asks once more who you are.';
const DOES: Record<Page, string> = { join: 'CREATE ACCOUNT', open: 'SIGN IN', mine: 'SIGN OUT', erase: 'DELETE', wait: '' };

/** Builds the window for the account and wakes every button that opens it. reply is what Google has sent along. */
export function setUpAccount(save: Save, changed: () => void, reply: Reply | null): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'frame account';
  dialog.setAttribute('aria-labelledby', 'account-title');
  dialog.innerHTML = MARKUP;
  translate(dialog);
  document.body.append(dialog);

  const form = find<HTMLFormElement>('form', dialog);
  const email = find<HTMLInputElement>('[name=email]', dialog);
  const password = find<HTMLInputElement>('[name=password]', dialog);
  const secret = password.closest('label')!;
  const eye = find<HTMLButtonElement>('[data-show]', dialog);
  const note = find<HTMLElement>('.account-note', dialog);
  const send = find<HTMLButtonElement>('[type=submit]', dialog);
  const lead = find<HTMLElement>('.account-lead', dialog);
  const doors = all<HTMLElement>('[data-account]');
  let page: Page = 'join';
  let busy = false;

  const reveal = (on: boolean): void => {
    password.type = on ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(on));
  };

  const words = (): string => {
    if (page === 'mine') return `\u2066${account.email}\u2069\n${STANDS[account.state] && t(STANDS[account.state])}`;
    return page === 'erase' && account.google ? t(ERASE_WITH_GOOGLE) : t(LEADS[page]);
  };

  const show = (next: Page): void => {
    page = next;
    for (const part of all<HTMLElement>('[data-on]', dialog)) part.hidden = !part.dataset.on?.split(' ').includes(page);
    if (!googleOpen()) find<HTMLElement>('.account-google', dialog).hidden = true;
    if (page === 'erase' && account.google) secret.hidden = true;
    for (const tab of all<HTMLElement>('.account-tabs button', dialog)) tab.setAttribute('aria-pressed', String(tab.dataset.page === page));
    find('h2', dialog).textContent = t(TITLES[page]);
    lead.textContent = words();
    send.textContent = DOES[page] && t(DOES[page]);
    password.autocomplete = page === 'join' ? 'new-password' : 'current-password';
    password.value = '';
    note.textContent = '';
    reveal(false);
  };

  const told = (): void => {
    const known = account.state !== 'out' && account.state !== 'again';
    for (const door of doors) {
      door.hidden = known && door.dataset.account === 'guest';
      if (door.dataset.account === 'word') door.textContent = t(known ? 'Your account' : 'Sign in');
      if (door.dataset.account === 'sign') door.setAttribute('aria-label', t(known ? 'Your account' : 'Sign in'));
    }
    if (busy) return;
    if (page === 'mine' || page === 'erase') {
      if (known) lead.textContent = words();
      else show('open');
    }
  };

  const account = new Account(save, changed, () => told());

  const work = async (job: () => Promise<void>): Promise<void> => {
    if (busy) return;
    busy = true;
    note.textContent = '';
    send.setAttribute('aria-busy', 'true');
    try {
      await job();
    } catch (error) {
      const trouble = error instanceof Refused ? error.trouble : 'other';
      if (trouble === 'taken') {
        const typed = password.value;
        show('open');
        password.value = typed;
      }
      note.textContent = t(SAYS[trouble]);
      if (trouble === 'other' || trouble === 'stale') console.warn('Account:', error);
    } finally {
      busy = false;
      send.removeAttribute('aria-busy');
    }
  };

  const submit = async (): Promise<void> => {
    if (page === 'mine') {
      await account.leave();
      show('open');
      note.textContent = t('Signed out.');
      return;
    }
    if (page === 'erase' && account.google) {
      askGoogle('erase', account.email);
      return;
    }
    if (page === 'erase') {
      await account.erase(password.value);
      show('join');
      note.textContent = t('The account is gone.');
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.value.trim())) {
      email.focus();
      throw new Refused('email');
    }
    if (password.value.length < 6) {
      password.focus();
      throw new Refused(page === 'join' ? 'weak' : 'wrong');
    }
    await enter(() => account.enter(page === 'join', email.value.trim(), password.value));
  };

  const enter = async (how: () => Promise<void>): Promise<void> => {
    try {
      await how();
    } catch (error) {
      // signed in all the same: what is new goes to the account later
      if (account.state !== 'waiting') throw error;
    }
    show('mine');
  };

  /** Goes on where the visitor has left for Google. */
  const carryOn = async ({ errand, token }: Reply): Promise<void> => {
    if (token === null) {
      show(errand === 'erase' ? 'mine' : 'open');
      return;
    }
    show('wait');
    try {
      if (errand === 'enter') await enter(() => account.enterWithGoogle(token));
      else {
        await account.eraseWithGoogle(token);
        show('join');
        note.textContent = t('The account is gone.');
      }
    } catch (error) {
      show(errand === 'erase' ? 'mine' : 'open');
      throw error;
    }
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void work(submit);
  });
  dialog.addEventListener('click', (e) => {
    const target = e.target as Element;
    const button = target.closest<HTMLButtonElement>('button');
    if (target === dialog || button?.hasAttribute('data-close')) dismiss(dialog);
    else if (button?.dataset.page && !busy) {
      show(button.dataset.page as Page);
      if (keyboard() && page !== 'mine') (page === 'erase' ? account.google ? send : password : email).focus();
    } else if (button?.hasAttribute('data-google') && !busy) askGoogle('enter', account.email || email.value.trim());
    else if (button === eye) reveal(password.type === 'password');
    else if (button?.hasAttribute('data-forgot')) {
      void work(async () => {
        const to = email.value.trim();
        if (!to) {
          email.focus();
          throw new Refused('email');
        }
        await account.forgot(to);
        note.textContent = t('If that address has an account, a letter with a link is on its way.');
      });
    }
  });
  dialog.addEventListener('close', () => { password.value = ''; });
  for (const door of doors) {
    door.addEventListener('click', () => {
      const known = account.state !== 'out' && account.state !== 'again';
      if (account.state === 'again') email.value = account.email;
      show(known ? 'mine' : account.state === 'again' || door.dataset.account !== 'guest' ? 'open' : 'join');
      present(dialog);
      if (known || !keyboard()) find<HTMLElement>('h2', dialog).focus();
      else email.focus();
    });
  }
  find('h2', dialog).setAttribute('tabindex', '-1');
  account.start();
  told();
  if (reply) {
    void work(() => carryOn(reply));
    present(dialog);
    find<HTMLElement>('h2', dialog).focus();
  }
}

/** On a phone the keyboard would cover half of the window before anybody has read it. */
const keyboard = (): boolean => !matchMedia('(pointer: coarse)').matches;
