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

const title = (page: Page) => page.getByTestId('app-bar-title');

test.describe('Rename the map', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topic('Mind Mapping').click();
  });

  test('renames the map title', async ({ mapEditor, page }) => {
    await title(page).click();
    const input = title(page).locator('input');
    await input.fill('My New Mind Map Title');
    await input.press('Enter');
    await expect(input).toHaveValue('My New Mind Map Title');
    await mapEditor.expectScreenshot('rename-mindmap-title');
  });

  test('Escape cancels the rename', async ({ mapEditor, page }) => {
    const input = title(page).locator('input');
    const original = await input.inputValue();
    await title(page).click();
    await input.fill('This should be cancelled');
    await input.press('Escape');
    await expect(input).toHaveValue(original);
    await mapEditor.expectScreenshot('cancel-rename-mindmap-title');
  });

  test('the title offers a rename on hover', async ({ mapEditor, page }) => {
    await title(page).hover();
    await expect(page.getByRole('tooltip')).toContainText('Rename');
    await mapEditor.expectScreenshot('title-tooltip-hover');
  });
});
