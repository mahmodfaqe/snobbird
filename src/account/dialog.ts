import { dismiss, present } from '../shared/dialog.ts';
import { all, find } from '../shared/dom.ts';
import type { Save } from '../snobbird/save.ts';
import { Account, type State } from './Account.ts';
import { Refused, type Trouble } from './trouble.ts';

type Page = 'join' | 'open' | 'mine' | 'erase';

const SAYS: Record<Trouble, string> = {
  taken: 'This e-mail has an account already. Sign in instead.',
  wrong: 'Wrong e-mail or password.',
  weak: 'At least 6 characters, please.',
  email: 'That is not an e-mail address.',
  many: 'Too many attempts. Try again in a while.',
  offline: 'No connection. Try again later.',
  again: 'Please sign in again.',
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

const MARKUP = `
<h2 id="account-title"></h2>
<div class="account-tabs" data-on="join open" role="group" aria-label="Account">
  <button type="button" data-page="join">New here</button>
  <button type="button" data-page="open">I have one</button>
</div>
<p class="account-lead" id="account-lead"></p>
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
    <button type="submit"></button>
    <button type="button" data-close aria-label="Close">${CROSS}</button>
  </div>
</form>
<p class="account-more">
  <span data-on="join">It takes an e-mail and a password, nothing more.</span>
  <button type="button" data-on="open" data-forgot>Forgot the password?</button>
  <button type="button" data-on="mine" data-page="erase">Delete the account</button>
  <button type="button" data-on="erase" data-page="mine">Keep the account</button>
</p>`;

const TITLES: Record<Page, string> = { join: 'Keep your fans', open: 'Welcome back', mine: 'You are kept', erase: 'Leave for good' };
const LEADS: Record<Page, string> = {
  join: 'An account keeps your fans, sweaters, medals and dinners, on every device.',
  open: 'Sign in, and everything you left comes back.',
  mine: '',
  erase: 'This deletes the account and all it keeps. What is on this device stays. Type your password to go on.',
};
const DOES: Record<Page, string> = { join: 'CREATE ACCOUNT', open: 'SIGN IN', mine: 'SIGN OUT', erase: 'DELETE' };

/** Builds the window for the account and wakes every button that opens it. */
export function setUpAccount(save: Save, changed: () => void): void {
  const dialog = document.createElement('dialog');
  dialog.className = 'frame account';
  dialog.setAttribute('aria-labelledby', 'account-title');
  dialog.innerHTML = MARKUP;
  document.body.append(dialog);

  const form = find<HTMLFormElement>('form', dialog);
  const email = find<HTMLInputElement>('[name=email]', dialog);
  const password = find<HTMLInputElement>('[name=password]', dialog);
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

  const show = (next: Page): void => {
    page = next;
    for (const part of all<HTMLElement>('[data-on]', dialog)) part.hidden = !part.dataset.on?.split(' ').includes(page);
    for (const tab of all<HTMLElement>('.account-tabs button', dialog)) tab.setAttribute('aria-pressed', String(tab.dataset.page === page));
    find('h2', dialog).textContent = TITLES[page];
    lead.textContent = page === 'mine' ? `${account.email}\n${STANDS[account.state]}` : LEADS[page];
    send.textContent = DOES[page];
    password.autocomplete = page === 'join' ? 'new-password' : 'current-password';
    password.value = '';
    note.textContent = '';
    reveal(false);
  };

  const told = (): void => {
    const known = account.state !== 'out' && account.state !== 'again';
    for (const door of doors) {
      door.hidden = known && door.dataset.account === 'guest';
      if (door.dataset.account === 'word') door.textContent = known ? 'Your account' : 'Sign in';
      if (door.dataset.account === 'sign') door.setAttribute('aria-label', known ? 'Your account' : 'Sign in');
    }
    if (busy) return;
    if (page === 'mine' || page === 'erase') {
      if (known) lead.textContent = page === 'mine' ? `${account.email}\n${STANDS[account.state]}` : LEADS.erase;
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
      note.textContent = SAYS[trouble];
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
      note.textContent = 'Signed out.';
      return;
    }
    if (page === 'erase') {
      await account.erase(password.value);
      show('join');
      note.textContent = 'The account is gone.';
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
    try {
      await account.enter(page === 'join', email.value.trim(), password.value);
    } catch (error) {
      // signed in all the same: what is new goes to the account later
      if (account.state !== 'waiting') throw error;
    }
    show('mine');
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
      if (keyboard()) (page === 'erase' ? password : email).focus();
    } else if (button === eye) reveal(password.type === 'password');
    else if (button?.hasAttribute('data-forgot')) {
      void work(async () => {
        const to = email.value.trim();
        if (!to) {
          email.focus();
          throw new Refused('email');
        }
        await account.forgot(to);
        note.textContent = 'If that address has an account, a letter with a link is on its way.';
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
}

/** On a phone the keyboard would cover half of the window before anybody has read it. */
const keyboard = (): boolean => !matchMedia('(pointer: coarse)').matches;
