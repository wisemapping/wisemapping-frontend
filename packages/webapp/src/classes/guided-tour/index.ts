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
import type { AccountInfo } from '../client';
import { readStorage, writeStorage } from '../../utils/storage';

/**
 * When the guided tours are shown: the maps list's and the editor's, each once.
 *
 * A tour is for a new account (created in the last NEW_ACCOUNT_DAYS days), so the users who
 * already know the app do not get it the day it ships. Once finished or closed, it is not shown
 * again in that browser. The help menu's Take the tour asks for both again, whatever the age of
 * the account: the maps list's at once, the editor's on the next map opened.
 */
export type TourName = 'maps' | 'editor';

export const NEW_ACCOUNT_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

// Not stored: the tour waits for a new account. 'done': not again. 'requested': on its page.
type TourState = 'done' | 'requested';

const storageKey = (tour: TourName): string => `guidedTour.${tour}`;

const storedState = (tour: TourName): TourState | undefined => {
  const value = readStorage(storageKey(tour));
  return value === 'done' || value === 'requested' ? value : undefined;
};

export const isNewAccount = (account: AccountInfo, now: Date = new Date()): boolean => {
  const created = account.creationDate;
  return created !== undefined && now.getTime() - created.getTime() < NEW_ACCOUNT_DAYS * DAY_MS;
};

/** Whether the tour is to be shown now, to this account (undefined while it loads: not yet). */
export const isTourPending = (
  tour: TourName,
  account: AccountInfo | undefined,
  now: Date = new Date(),
): boolean => {
  const state = storedState(tour);
  if (state !== undefined) {
    return state === 'requested';
  }
  return account !== undefined && isNewAccount(account, now);
};

/** The user finished or closed the tour: it is not shown again. */
export const markTourDone = (tour: TourName): void => writeStorage(storageKey(tour), 'done');

/** The help menu's Take the tour: both tours again, for any account. */
export const requestTours = (): void => {
  writeStorage(storageKey('maps'), 'requested');
  writeStorage(storageKey('editor'), 'requested');
};
