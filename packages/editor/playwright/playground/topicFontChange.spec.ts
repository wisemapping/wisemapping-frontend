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
import { expect, test, type MapEditor } from '../fixtures';

/** The central topic's text element. */
const centralText = (mapEditor: MapEditor) => mapEditor.host.locator('[test-id="1"] > text');

const fontSize = async (mapEditor: MapEditor) =>
  Number.parseFloat((await centralText(mapEditor).getAttribute('font-size')) ?? 'NaN');

const fontButton = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).first();

test.describe('Topic font', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topicById(1).click();
  });

  test('opens the font panel', async ({ mapEditor }) => {
    await mapEditor.toolbarButton('Font Style').click();
    await mapEditor.expectScreenshot('fontShapePanel');
  });

  test('changes the central topic text', async ({ mapEditor, page }) => {
    // Typing on a selected topic opens its editor.
    await page.keyboard.type('New Title Main Topic');
    await page.keyboard.press('Enter');
    await expect(mapEditor.host.locator('[test-id="1"] > text > tspan')).toHaveText(
      'New Title Main Topic',
    );
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeMainTopicText');
  });

  test('changes the font size, up to a maximum', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Font Style').click();
    const smaller = fontButton(page, 'Smaller');
    const bigger = fontButton(page, 'Bigger');
    const initial = await fontSize(mapEditor);

    await smaller.click();
    await expect.poll(() => fontSize(mapEditor)).toBeLessThan(initial);
    await mapEditor.expectScreenshot('changeFontSizeSmaller');

    await smaller.click();
    const smallest = await fontSize(mapEditor);
    expect(smallest).toBeLessThan(initial);
    await mapEditor.expectScreenshot('changeFontSizeSmall');

    await bigger.click();
    await expect.poll(() => fontSize(mapEditor)).toBeGreaterThan(smallest);
    await mapEditor.expectScreenshot('changeFontSizeNormal');

    await bigger.click();
    await expect.poll(() => fontSize(mapEditor)).toBeGreaterThanOrEqual(13);
    await mapEditor.expectScreenshot('changeFontSizeLarge');

    await bigger.click();
    await expect.poll(() => fontSize(mapEditor)).toBeGreaterThanOrEqual(20);
    await mapEditor.expectScreenshot('changeFontSizeHuge');

    // Already at the largest size: it stays there.
    const huge = await fontSize(mapEditor);
    await bigger.click();
    expect(await fontSize(mapEditor)).toBe(huge);
    await mapEditor.expectScreenshot('changeFontSizeMaxReached');
  });

  test('makes the font italic', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Font Style').click();
    await fontButton(page, /Italic/).click();
    await expect(centralText(mapEditor)).toHaveAttribute('font-style', 'italic');
    await page.keyboard.press('Escape');
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeFontItalic');
  });

  test('toggles bold', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Font Style').click();
    // The central topic starts bold.
    await expect(centralText(mapEditor)).toHaveAttribute('font-weight', '900');
    await fontButton(page, /Bold/).click();
    await expect(centralText(mapEditor)).toHaveAttribute('font-weight', '600');
    await fontButton(page, /Bold/).click();
    await expect(centralText(mapEditor)).toHaveAttribute('font-weight', '900');
    await page.keyboard.press('Escape');
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeFontBold');
  });

  test('changes the font colour', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Font Style').click();
    await expect(page.getByText('Font Color')).toBeVisible();
    await page.getByTitle('#cc0000').click();
    await expect(centralText(mapEditor)).toHaveAttribute('fill', '#cc0000');
    await page.keyboard.press('Escape');
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeFontColor');
  });

  test('Reset to Default clears the font options', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Font Style').click();
    await page.getByTitle('#cc0000').click();
    await expect(centralText(mapEditor)).toHaveAttribute('fill', '#cc0000');
    await page.getByRole('button', { name: 'Reset to Default' }).click();
    await expect(centralText(mapEditor)).not.toHaveAttribute('fill', '#cc0000');
    // Nothing is customized any more: the panel offers no reset.
    await expect(page.getByText('Font Color')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reset to Default' })).toHaveCount(0);
  });
});
