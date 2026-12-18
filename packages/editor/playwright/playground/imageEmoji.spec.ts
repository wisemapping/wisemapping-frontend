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

/** The image icon a topic shows: a Material Icons glyph. */
const imageIcon = (mapEditor: MapEditor, topicId: number) =>
  mapEditor.topicById(topicId).locator('text[font-family="Material Icons"]');

/** Closes the Add Topic Image panel, which stays open after a pick. */
const closePicker = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tab', { name: 'Icons Gallery' })).toBeHidden();
};

/** Selects a topic and opens the Add Topic Image panel, on its Icons Gallery tab. */
const openImagePicker = async (mapEditor: MapEditor, page: Page, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Add Topic Image').click();
  await expect(page.getByRole('tab', { name: 'Icons Gallery' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
};

/** A gallery icon, by name. */
const galleryIcon = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test.describe('Image emoji', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('adds an image icon to a topic', async ({ mapEditor, page }) => {
    await expect(imageIcon(mapEditor, 3)).toHaveCount(0);
    await openImagePicker(mapEditor, page, 3);
    await galleryIcon(page, 'home').click();
    await expect(imageIcon(mapEditor, 3)).toHaveCount(1);
    await closePicker(page);
    await mapEditor.expectScreenshot('image-icon-added');
  });

  test('replaces an image icon with another', async ({ mapEditor, page }) => {
    await openImagePicker(mapEditor, page, 3);
    await galleryIcon(page, 'home').click();
    await expect(imageIcon(mapEditor, 3)).toHaveCount(1);
    const home = await imageIcon(mapEditor, 3).textContent();
    await closePicker(page);

    await openImagePicker(mapEditor, page, 3);
    await galleryIcon(page, 'work').click();
    await expect(imageIcon(mapEditor, 3)).toHaveCount(1);
    await expect(imageIcon(mapEditor, 3)).not.toHaveText(home ?? '');
    await closePicker(page);
    await mapEditor.expectScreenshot('image-icon-replaced');
  });

  test('switches between the Icons Gallery and Emojis tabs', async ({ mapEditor, page }) => {
    await openImagePicker(mapEditor, page, 3);
    await page.getByRole('tab', { name: 'Emojis' }).click();
    await expect(page.locator('button.epr-emoji').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Icons Gallery' }).click();
    await expect(galleryIcon(page, 'home')).toBeVisible();
    await mapEditor.expectScreenshot('tabs-switching-works');
  });

  test('an emoji and an image icon look different', async ({ mapEditor, page }) => {
    await openImagePicker(mapEditor, page, 3);
    await page.getByRole('tab', { name: 'Emojis' }).click();
    await page.locator('button.epr-emoji').first().click();
    await closePicker(page);
    await openImagePicker(mapEditor, page, 4);
    await galleryIcon(page, 'home').click();
    await expect(imageIcon(mapEditor, 4)).toHaveCount(1);
    await expect(imageIcon(mapEditor, 3)).toHaveCount(0);
    await closePicker(page);
    await mapEditor.expectScreenshot('emoji-and-image-icon-comparison');
  });
});
