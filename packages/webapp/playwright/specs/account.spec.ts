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

import { expect, test } from '../fixtures';

test('deleting the account says so, and then goes to the login page', async ({ app, page }) => {
  await page.goto('/c/maps');
  await app.waitForPage();
  await page.locator('button', { has: page.getByTestId('AccountCircleIcon') }).click();
  await page.getByRole('menuitem', { name: 'Account' }).click();
  await page.getByRole('tab', { name: 'Account Settings' }).click();
  await page.getByRole('button', { name: 'Delete Account' }).click();
  await page.getByRole('textbox').fill('DELETE MY ACCOUNT');
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Your account has been deleted' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('timer')).toHaveText(/Going to the login page in \d+ seconds?/);

  await page.waitForRequest((request) => new URL(request.url()).pathname === '/c/login');
});
