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

/** The background pattern button that shows the MUI icon `icon`. */
const patternButton = (page: Page, icon: string) =>
  page.getByRole('button').filter({ has: page.getByTestId(icon) });

test.describe('Canvas background', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    await mapEditor.topic('Mind Mapping').click();
    await page.getByRole('button', { name: /Background/ }).click();
    await expect(page.getByText('Background Style')).toBeVisible();
  });

  test('the default pattern hides the colour pickers', async ({ mapEditor, page }) => {
    await patternButton(page, 'GridOnIcon').click();
    await expect(page.getByRole('tab', { name: 'Color', exact: true })).toBeVisible();
    // Close the panel and open it again.
    await page.keyboard.press('Escape');
    await expect(page.getByText('Background Style')).toBeHidden();
    await page.getByRole('button', { name: /Background/ }).click();
    await patternButton(page, 'NotInterestedOutlinedIcon').click();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await mapEditor.expectScreenshot('default-background-no-tabs');
  });

  for (const [pattern, icon, snapshot] of [
    ['grid', 'GridOnIcon', 'grid-background-with-tabs'],
    ['dots', 'FiberManualRecordIcon', 'dots-background-with-tabs'],
  ] as const) {
    test(`the ${pattern} pattern shows the colour pickers`, async ({ mapEditor, page }) => {
      await patternButton(page, icon).click();
      await expect(page.getByRole('tab', { name: 'Color', exact: true })).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Grid Color' })).toBeVisible();
      await mapEditor.expectScreenshot(snapshot);
    });
  }
});
