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

test.describe('Text editing', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('edits a topic after a double click', async ({ mapEditor, page }) => {
    await mapEditor.topic('Mind Mapping').dblclick();
    const editor = page.locator('#textContainer textarea');
    await expect(editor).toBeVisible();
    await editor.fill('Updated Text');
    await expect(editor).toHaveValue('Updated Text');
    await mapEditor.expectScreenshot('mobile-double-tap-text-editing-works');
  });

  test('edits a new topic again after it is added', async ({ mapEditor, page }) => {
    await mapEditor.topic('Mind Mapping').click();
    // Tab adds a child topic and selects it: typing opens its editor.
    await page.keyboard.press('Tab');
    await page.keyboard.type('Test Topic');
    const editor = page.locator('#textContainer textarea');
    await expect(editor).toHaveValue('Test Topic');
    await editor.press('Enter');
    await expect(mapEditor.topic('Test Topic')).toBeVisible();

    await mapEditor.topic('Test Topic').dblclick();
    await expect(editor).toBeVisible();
    await editor.press('End');
    await editor.pressSequentially(' Modified');
    await expect(editor).toHaveValue('Test Topic Modified');
    await mapEditor.expectScreenshot('mobile-editing-with-helpers');
  });
});
