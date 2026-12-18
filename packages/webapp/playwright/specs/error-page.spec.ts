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

test.describe('Error page', () => {
  test('an unknown route shows the 404 page, with a way home and back', async ({
    app,
    page,
    pageConsole,
  }) => {
    // The catch-all route logs the 404 it shows.
    pageConsole.expectError('Page not found error (catch-all route)');
    pageConsole.expectError('Exception details: 404');
    await page.goto('/c/this-route-does-not-exist');
    await app.waitForPage();
    await expect(page.getByText("We can't find that page.")).toBeVisible();
    await expect(page.getByText('Go to Home')).toBeVisible();
    await expect(page.getByText('Go Back')).toBeVisible();
  });
});
