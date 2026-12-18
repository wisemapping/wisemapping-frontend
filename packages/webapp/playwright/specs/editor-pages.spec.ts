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

test.describe('Editor', () => {
  test.beforeEach(async ({ app, page }) => {
    await page.goto('/c/maps/1/edit');
    await app.waitForEditor();
  });

  test('shows the app bar: back button, title and Share', async ({ page }) => {
    await expect(page.getByTestId('app-bar-back-button')).toBeVisible();
    await expect(page.getByTestId('app-bar-title')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();
  });

  test('draws the map, from its central topic', async ({ app }) => {
    await expect(app.mindplot.locator('svg g[test-id="1"]')).toBeAttached();
    await expect(app.mindplot.locator('svg g[test-id]').first()).toBeAttached();
  });

  test('the back button returns to the maps list', async ({ page }) => {
    await page.getByTestId('app-bar-back-button').click();
    await expect(page).toHaveURL(/\/c\/maps\/?$/);
  });
});

test('Try mode: the back button returns to the previous page', async ({ app, page }) => {
  await page.goto('/c/maps');
  await app.waitForPage();
  await page.goto('/c/maps/1/try');
  await app.waitForEditor();
  await page.getByTestId('app-bar-back-button').click();
  await expect(page).toHaveURL(/\/c\/maps\/?$/);
});

for (const [name, path] of [
  ['Embed', '/c/maps/1/embed'],
  ['Print', '/c/maps/1/print'],
  ['Public', '/c/maps/1/public'],
  ['Try', '/c/maps/1/try'],
] as const) {
  test(`${name} page shows the map`, async ({ app, page }) => {
    await page.goto(path);
    await app.waitForEditor();
    await expect(app.mindplot.locator('svg g[test-id="1"]')).toBeAttached();
  });
}
