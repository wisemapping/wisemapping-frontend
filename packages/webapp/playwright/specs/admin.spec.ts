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

test.describe('Admin console', () => {
  test('/c/admin opens the accounts page', async ({ app, page }) => {
    await page.goto('/c/admin');
    await app.waitForPage();
    await expect(page).toHaveURL(/\/c\/admin\/accounts/);
  });

  for (const page of ['accounts', 'maps']) {
    test(`the ${page} page lists its rows`, async ({ app, page: browserPage }) => {
      await browserPage.goto(`/c/admin/${page}`);
      await app.waitForPage();
      await expect(
        browserPage.locator('.MuiTableBody-root .MuiTableRow-root').first(),
      ).toBeVisible();
    });
  }

  test('the system page shows its cards', async ({ app, page }) => {
    await page.goto('/c/admin/system');
    await app.waitForPage();
    await expect(page.locator('.MuiCard-root').first()).toBeVisible();
  });
});
