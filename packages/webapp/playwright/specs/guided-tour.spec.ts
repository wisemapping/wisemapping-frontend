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
import type { Page } from '@playwright/test';
import { expect, test } from '../fixtures';

const popover = (page: Page) => page.locator('.driver-popover');
const popoverTitle = (page: Page) => popover(page).locator('.driver-popover-title');

test.describe('Guided tour, the first time', () => {
  // The mock account is new, and nothing marks the tours seen.
  test.use({ tourSeen: false });

  test('walks a new user through the maps list, then the editor on the first map', async ({
    app,
    page,
  }) => {
    await page.goto('/c/maps');
    await app.waitForPage();

    await expect(popoverTitle(page)).toHaveText('Create a map');
    await expect(popover(page)).toContainText('1 of 5');
    for (const title of ['Import your maps', 'Your maps', 'Find your maps', 'Need help?']) {
      await popover(page).getByRole('button', { name: 'Next' }).click();
      await expect(popoverTitle(page)).toHaveText(title);
    }
    await popover(page).getByRole('button', { name: 'Done' }).click();
    await expect(popover(page)).toHaveCount(0);

    await page.getByTestId('maps-grid').getByRole('link').first().click();
    await app.waitForEditor();

    await expect(popoverTitle(page)).toHaveText('Your central idea');
    await expect(popover(page)).toContainText('1 of 7');
    // The arrow keys move the tour, not the map's selection: driver.js takes them once the
    // popover has faded in.
    await expect(popover(page)).toHaveCSS('opacity', '1');
    await page.keyboard.press('ArrowRight');
    await expect(popoverTitle(page)).toHaveText('Add your ideas');

    // Escape closes it, and gives the map its shortcuts back: Tab adds a child topic.
    await page.keyboard.press('Escape');
    await expect(popover(page)).toHaveCount(0);
    const topics = app.mindplot.locator('svg [test-id]');
    const before = await topics.count();
    await app.mindplot.locator('svg [test-id="1"]').click();
    await page.keyboard.press('Tab');
    await expect(topics).toHaveCount(before + 1);

    // Not again once seen, on either page.
    await page.reload();
    await app.waitForEditor();
    await expect(popover(page)).toHaveCount(0);
    await page.goto('/c/maps');
    await expect(page.getByTestId('map-picture')).toHaveCount(12);
    await expect(popover(page)).toHaveCount(0);
  });
});

test.describe('Guided tour, once seen', () => {
  test('does not start on its own, and the help menu shows it again', async ({ app, page }) => {
    await page.goto('/c/maps');
    await app.waitForPage();
    await expect(page.getByTestId('map-picture')).toHaveCount(12);
    await expect(popover(page)).toHaveCount(0);

    await page.getByTestId('help-button').click();
    await page.getByRole('menuitem', { name: 'Take the tour' }).click();

    await expect(popoverTitle(page)).toHaveText('Create a map');
    await popover(page).getByRole('button', { name: 'Close the tour' }).click();
    await expect(popover(page)).toHaveCount(0);
  });
});
