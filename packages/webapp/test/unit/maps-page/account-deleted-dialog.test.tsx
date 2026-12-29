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

import { act, fireEvent, screen } from '@testing-library/react';
import AccountDeletedDialog from '../../../src/components/maps-page/account-menu/account-deleted-dialog';
import { leaveTo } from '../../../src/utils/redirect';
import { renderWithProviders } from '../helpers/render';

jest.mock('../../../src/utils/redirect', () => ({
  ...jest.requireActual('../../../src/utils/redirect'),
  leaveTo: jest.fn(),
}));

const pass = (ms: number): void => {
  act(() => {
    jest.advanceTimersByTime(ms);
  });
};

describe('AccountDeletedDialog', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(leaveTo).mockClear();
    renderWithProviders(<AccountDeletedDialog />);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('says that the account is deleted, and counts down to the login page', () => {
    expect(screen.getByText('Your account has been deleted')).toBeTruthy();
    expect(screen.getByRole('timer').textContent).toBe('Going to the login page in 10 seconds');

    pass(9000);
    expect(screen.getByRole('timer').textContent).toBe('Going to the login page in 1 second');
    expect(leaveTo).not.toHaveBeenCalled();

    pass(1000);
    expect(leaveTo).toHaveBeenCalledTimes(1);
    expect(leaveTo).toHaveBeenCalledWith('/c/login');

    pass(5000);
    expect(leaveTo).toHaveBeenCalledTimes(1);
  });

  test('the button goes at once', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Go to login now' }));

    expect(leaveTo).toHaveBeenCalledWith('/c/login');
  });
});
