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

/** The topics whose text is exactly `text`. */
const topicsWithText = (mapEditor: MapEditor, text: string) =>
  mapEditor.host
    .locator('[test-id] > text')
    .filter({ hasText: new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) });

/**
 * Copies the selected topic and pastes it with the keyboard. The paste offsets the copy by a
 * random amount: Math.random is pinned meanwhile, so the copy lands in the same place every run.
 */
const copyAndPaste = async (page: Page, copies: ReturnType<typeof topicsWithText>) => {
  const before = await copies.count();
  await page.evaluate(() => {
    const pinned = window as unknown as { realRandom?: () => number };
    pinned.realRandom = Math.random;
    Math.random = () => 0.5;
  });
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  await expect(copies).toHaveCount(before + 1);
  await page.evaluate(() => {
    Math.random = (window as unknown as { realRandom: () => number }).realRandom;
  });
};

test.describe('Topic copy and paste', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('pastes a copy of a topic', async ({ mapEditor, page }) => {
    await mapEditor.topicById(2).click();
    const text = (await mapEditor.host.locator('[test-id="2"] > text').textContent()) ?? '';
    const copies = topicsWithText(mapEditor, text);
    await expect(copies).toHaveCount(1);
    await copyAndPaste(page, copies);
    await mapEditor.expectScreenshot('copyandpaste');
  });

  test('pastes a copy of "Features"', async ({ mapEditor, page }) => {
    await mapEditor.topic('Features').click();
    const copies = topicsWithText(mapEditor, 'Features');
    await expect(copies).toHaveCount(1);
    await copyAndPaste(page, copies);
    await mapEditor.expectScreenshot('copy-and-paste-duplicate');
  });
});
