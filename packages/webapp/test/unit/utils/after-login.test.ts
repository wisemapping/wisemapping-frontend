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

import {
  readAfterSignUp,
  redirectIn,
  rememberAfterSignUp,
  withRedirect,
} from '../../../src/utils/after-login';

describe('Where to go after signing in', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => jest.restoreAllMocks());

  test('goes from one address to the next, whole', () => {
    const path = '/c/app-login?state=a&key=b';
    const next = withRedirect('/c/login', path);
    expect(redirectIn(next.slice(next.indexOf('?')))).toBe(path);
    expect(withRedirect('/c/login', undefined)).toBe('/c/login');
    expect(redirectIn('')).toBeUndefined();
  });

  test('another site is not accepted, neither from the address nor from what was saved', () => {
    expect(redirectIn('?redirect=%2F%2Fevil.example')).toBeUndefined();
    rememberAfterSignUp('https://evil.example');
    expect(readAfterSignUp()).toBeUndefined();
  });

  test('is remembered for a day', () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    rememberAfterSignUp('/c/maps/3');
    expect(readAfterSignUp()).toBe('/c/maps/3');
    now.mockReturnValue(1_000_000 + 24 * 60 * 60 * 1000);
    expect(readAfterSignUp()).toBeUndefined();
  });

  test('something corrupt is as nothing', () => {
    localStorage.setItem('wisemapping.after-sign-up', '{not json');
    expect(readAfterSignUp()).toBeUndefined();
  });
});
