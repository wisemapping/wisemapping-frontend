/*
 *    Copyright [2007-2025] [wisemapping]
 *
 *   Licensed under WiseMapping Public License, Version 1.0 (the "License").
 *   It is basically the Apache License, Version 2.0 (the "License") plus the
 *   "powered by wisemapping" text requirement on every single page;
 *   you may not use this file except in compliance with the License.
 *   You may obtain a copy of the license at
 *
 *       https://github.com/wisemapping/wisemapping-open-source/blob/main/LICENSE.md
 *
 *   Unless required by applicable law or agreed to in writing, software
 *   distributed under the License is distributed on an "AS IS" BASIS,
 *   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *   See the License for the specific language governing permissions and
 *   limitations under the License.
 */

import { safeRedirectPath } from './redirect';

/**
 * Where a person goes once signed in, while they move between the login and the registration.
 *
 * The address carries it (`?redirect=`), but the activation email of a new account opens a page
 * that knows nothing of how the registration started, so the registration also leaves it here.
 */
const STORAGE_KEY = 'wisemapping.after-sign-up';
/** As long as the WiseMapping app waits for the session of a new account (its `browserSignIn.ts`). */
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

type AfterSignUp = { redirect: string; savedAt: number };

/** The `redirect` of an address: a path on this site only, or undefined. */
export const redirectIn = (search: string): string | undefined =>
  safeRedirectPath(new URLSearchParams(search).get('redirect') ?? undefined, '') || undefined;

/** The path of a page that goes on to `redirect` once the person signs in. */
export const withRedirect = (path: string, redirect: string | undefined): string =>
  redirect ? `${path}?redirect=${encodeURIComponent(redirect)}` : path;

/** Called when an account is registered; without a redirect it forgets that of an earlier one. */
export const rememberAfterSignUp = (redirect: string | undefined): void => {
  try {
    if (redirect) {
      const saved: AfterSignUp = { redirect, savedAt: Date.now() };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } else {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // No storage (private mode): the login goes to the maps.
  }
};

export const readAfterSignUp = (): string | undefined => {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as AfterSignUp | null;
    return saved && Date.now() - saved.savedAt < MAX_AGE_MS
      ? safeRedirectPath(saved.redirect, '') || undefined
      : undefined;
  } catch {
    return undefined;
  }
};
