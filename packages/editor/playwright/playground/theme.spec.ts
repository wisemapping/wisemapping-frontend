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

const dialog = (page: Page) => page.getByRole('dialog');

test.describe('Theme', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.toolbarButton('Theme').click();
    await expect(dialog(page)).toBeVisible();
  });

  for (const [theme, snapshot] of [
    ['Summer', 'select-summer-theme'],
    ['Ocean', 'select-ocean-theme'],
    ['Classic', 'select-classic-theme'],
  ] as const) {
    test(`applies the ${theme} theme`, async ({ mapEditor, page }) => {
      await dialog(page).getByText(theme, { exact: true }).click();
      await page.getByRole('button', { name: 'Apply Theme' }).click();
      await expect(dialog(page)).toHaveCount(0);
      await mapEditor.expectScreenshot(snapshot);
    });
  }

  test('describes a theme on hover', async ({ mapEditor, page }) => {
    await dialog(page).getByText('Ocean', { exact: true }).hover();
    await mapEditor.expectScreenshot('theme-descriptions-dialog', { keepPointer: true });
  });

  test('closes on a click outside', async ({ mapEditor, page }) => {
    await page.mouse.click(5, 5);
    await expect(dialog(page)).toHaveCount(0);
    await mapEditor.expectScreenshot('theme-dialog-backdrop-close');
  });
});
