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

/**
 * @jest-environment jsdom
 */
import {
  isNewAccount,
  isTourPending,
  markTourDone,
  NEW_ACCOUNT_DAYS,
  requestTours,
} from '../../../src/classes/guided-tour';
import { AuthenticationType, type AccountInfo } from '../../../src/classes/client';
import { parseBackendDate } from '../../../src/classes/client/rest-client';

const NOW = new Date('2026-12-26T12:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

const account = (creationDate?: Date): AccountInfo => ({
  firstname: 'Ada',
  lastname: 'Lovelace',
  email: 'ada@example.com',
  authenticationType: AuthenticationType.DATABASE,
  isAdmin: false,
  ...(creationDate !== undefined && { creationDate }),
});

const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * DAY_MS);

beforeEach(() => localStorage.clear());

describe('isNewAccount', () => {
  it('is new for the first days after it was created', () => {
    expect(isNewAccount(account(daysAgo(0)), NOW)).toBe(true);
    expect(isNewAccount(account(daysAgo(NEW_ACCOUNT_DAYS - 1)), NOW)).toBe(true);
  });

  it('is not new after that, nor when the backend does not say when', () => {
    expect(isNewAccount(account(daysAgo(NEW_ACCOUNT_DAYS)), NOW)).toBe(false);
    expect(isNewAccount(account(), NOW)).toBe(false);
  });

  it('reads the clock when no time is given', () => {
    expect(isNewAccount(account(new Date()))).toBe(true);
  });
});

describe('isTourPending', () => {
  it('waits for the account, then shows the tours to a new one', () => {
    expect(isTourPending('maps', undefined, NOW)).toBe(false);
    expect(isTourPending('maps', account(daysAgo(2)), NOW)).toBe(true);
    expect(isTourPending('editor', account(daysAgo(2)), NOW)).toBe(true);
    expect(isTourPending('maps', account(daysAgo(30)), NOW)).toBe(false);
  });

  it('does not show a tour again once it is done', () => {
    markTourDone('maps');
    expect(isTourPending('maps', account(daysAgo(2)), NOW)).toBe(false);
    expect(isTourPending('editor', account(daysAgo(2)), NOW)).toBe(true);
  });

  it('shows both tours to any account that asks for them', () => {
    markTourDone('maps');
    markTourDone('editor');

    requestTours();

    expect(isTourPending('maps', account(daysAgo(300)), NOW)).toBe(true);
    expect(isTourPending('editor', undefined, NOW)).toBe(true);
  });

  it('ignores a value it did not write', () => {
    localStorage.setItem('guidedTour.maps', 'maybe');
    expect(isTourPending('maps', account(daysAgo(300)))).toBe(false);
  });
});

describe('parseBackendDate', () => {
  it('reads ISO 8601 and milliseconds since the epoch', () => {
    expect(parseBackendDate('2026-12-20T10:00:00.000+00:00')).toEqual(
      new Date('2026-12-20T10:00:00Z'),
    );
    expect(parseBackendDate(0)).toEqual(new Date(0));
  });

  it('is undefined for anything else', () => {
    expect(parseBackendDate(undefined)).toBeUndefined();
    expect(parseBackendDate(null)).toBeUndefined();
    expect(parseBackendDate('yesterday')).toBeUndefined();
    expect(parseBackendDate({})).toBeUndefined();
  });
});
