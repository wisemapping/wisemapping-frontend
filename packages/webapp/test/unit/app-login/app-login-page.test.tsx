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

import { fireEvent, screen, waitFor } from '@testing-library/react';

jest.mock('react-router', () => jest.requireActual('../cov-ui/router-mock'));
jest.mock('../../../src/components/layout/header', () => () => null);
jest.mock('../../../src/components/layout/footer', () => () => null);
jest.mock('../../../src/utils/redirect', () => ({
  ...jest.requireActual('../../../src/utils/redirect'),
  leaveTo: jest.fn(),
}));
jest.mock('../../../src/utils/app-login', () => ({
  ...jest.requireActual('../../../src/utils/app-login'),
  buildAppLoginLink: jest.fn(() => Promise.resolve('wisemapping://signin?data=x')),
}));

import AppLoginPage from '../../../src/components/app-login-page';
import Client from '../../../src/classes/client';
import JwtTokenConfig from '../../../src/classes/jwt-token-config';
import { buildAppLoginLink } from '../../../src/utils/app-login';
import { leaveTo } from '../../../src/utils/redirect';
import { renderWithProviders } from '../helpers/render';

const ADDRESS = `/c/app-login?state=${'s'.repeat(22)}&key=${'k'.repeat(87)}`;
const open = (address: string, fetchAccountInfo: () => Promise<unknown>): void => {
  window.history.pushState({}, '', address);
  renderWithProviders(<AppLoginPage />, { client: { fetchAccountInfo } as unknown as Client });
};

describe('AppLoginPage', () => {
  beforeEach(() => {
    jest.mocked(leaveTo).mockClear();
    jest.mocked(buildAppLoginLink).mockClear();
    jest.spyOn(JwtTokenConfig, 'retreiveToken').mockReturnValue('the-token');
  });

  test('opens the app only once the user agrees, knowing with which account', async () => {
    open(ADDRESS, () => Promise.resolve({ email: 'someone@example.com' }));
    expect(await screen.findByText(/signed in as someone@example.com/)).toBeTruthy();
    expect(leaveTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continue in the app' }));
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith('wisemapping://signin?data=x'));
    expect(jest.mocked(buildAppLoginLink).mock.calls[0]?.[1]).toBe('the-token');
  });

  test('goes through the login, and back, without a session', async () => {
    open(ADDRESS, () => Promise.reject({ isAuth: true }));
    await waitFor(() =>
      expect(leaveTo).toHaveBeenCalledWith(`/c/login?redirect=${encodeURIComponent(ADDRESS)}`),
    );
  });

  test('refuses an address that no app made', () => {
    open('/c/app-login', () => Promise.reject(new Error('not asked')));
    expect(screen.getByRole('alert').textContent).toContain('not valid');
  });
});
