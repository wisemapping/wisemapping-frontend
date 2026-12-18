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

const option = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' }).first();

test.describe('Topic colour', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topicById(3).click();
    await mapEditor.toolbarButton('Style Topic & Connections').click();
  });

  test('opens the topic style panel', async ({ mapEditor }) => {
    await mapEditor.expectScreenshot('topic-style-panel');
  });

  test('changes the fill colour', async ({ mapEditor, page }) => {
    await option(page, 'Rectangle shape').click();
    await expect(page.getByTitle('#cc0000')).toBeVisible();
    await page.getByTitle('#ff0000').click();
    await mapEditor.expectScreenshot('change-topic-fill-color');
  });

  test('changes the border colour', async ({ mapEditor, page }) => {
    await option(page, 'Rectangle shape').click();
    await page.getByRole('tab', { name: 'Border' }).click();
    await option(page, 'Solid Line').click();
    await expect(page.getByText('Border Color')).toBeVisible();
    await page.getByTitle('#0000ff').click();
    await mapEditor.expectScreenshot('change-topic-border-color');
  });

  test('resets the fill colour with the default shape', async ({ mapEditor, page }) => {
    await option(page, 'Rectangle shape').click();
    await page.getByTitle('#ff0000').click();
    await option(page, /Default shape/).click();
    await mapEditor.expectScreenshot('reset-topic-fill-color');
  });

  test('resets the border colour with the default line', async ({ mapEditor, page }) => {
    await option(page, 'Rectangle shape').click();
    await page.getByRole('tab', { name: 'Border' }).click();
    await option(page, 'Solid Line').click();
    await page.getByTitle('#0000ff').click();
    await option(page, 'Default Line').click();
    await mapEditor.expectScreenshot('reset-topic-border-color');
  });

  test('the default shape hides the colour picker', async ({ mapEditor, page }) => {
    await option(page, /Default shape/).click();
    await expect(page.getByText('Background Color')).toHaveCount(0);
    await mapEditor.expectScreenshot('default-shape-no-color-picker');
  });

  test('the default border hides the colour picker', async ({ mapEditor, page }) => {
    await page.getByRole('tab', { name: 'Border' }).click();
    await option(page, 'Default Line').click();
    await expect(page.getByText('Border Color')).toHaveCount(0);
    await mapEditor.expectScreenshot('default-border-no-color-picker');
  });
});
