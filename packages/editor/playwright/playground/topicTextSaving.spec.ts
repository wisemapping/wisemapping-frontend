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

/**
 * The text typed in a topic of the map, its text box still open, is kept by a save: the one
 * as the page is reloaded, and Save. The playground saves the map in localStorage.
 */

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const LINE_END = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End';

const textBox = (page: Page) => page.locator('#textContainer textarea');

const savedMap = (page: Page) => page.evaluate(() => localStorage.getItem('welcome-xml') ?? '');

/** Opens the text box of the topic `text` and types `typed` at its end, leaving it open. */
const typeInTopic = async (page: Page, mapEditor: MapEditor, text: string, typed: string) => {
  await mapEditor.topic(text).dblclick();
  await expect(textBox(page)).toBeVisible();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(typed);
  await expect(textBox(page)).toHaveValue(`${text}${typed}`);
};

test.describe('Topic text typed on the map, its text box open', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('is kept as the page is reloaded', async ({ page, mapEditor }) => {
    await typeInTopic(page, mapEditor, 'Mind Mapping', ' typed');

    await page.reload();
    await mapEditor.waitUntilLoaded();

    await expect(mapEditor.topic('Mind Mapping typed')).toBeVisible();
  });

  test('is kept by Save', async ({ page, mapEditor }) => {
    await typeInTopic(page, mapEditor, 'Mind Mapping', ' typed');

    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => savedMap(page)).toContain('Mind Mapping typed');
    await expect(textBox(page)).toHaveCount(0);
  });

  test('is kept by Ctrl/Cmd+S', async ({ page, mapEditor }) => {
    await typeInTopic(page, mapEditor, 'Mind Mapping', ' typed');

    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedMap(page)).toContain('Mind Mapping typed');
  });
});
