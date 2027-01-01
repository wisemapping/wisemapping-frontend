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

const emojis = (page: Page) => page.locator('button.epr-emoji').filter({ visible: true });

/** The images of the Add Icon panel's Icons Gallery tab. */
const galleryImages = (page: Page) =>
  page
    .getByRole('menu')
    .filter({ has: page.getByPlaceholder('Search icons...') })
    .locator('img');

const firstIcon = (page: Page) => galleryImages(page).first();

/** Selects a topic and opens the Add Icon panel, on its Emojis tab. */
const openIconPicker = async (mapEditor: MapEditor, page: Page, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Add Icon').click();
  await expect(emojis(page).first()).toBeVisible();
};

const openGallery = async (page: Page) => {
  await page.getByRole('tab', { name: 'Icons Gallery' }).click();
  await expect(galleryImages(page).first()).toHaveAttribute('src', /.+/);
};

/** The icons drawn in a topic: link and note icons carry a test-id. */
const topicIcons = (mapEditor: MapEditor, topicId: number) =>
  mapEditor.topicById(topicId).locator('image:not([test-id])');

test.describe('Topic icon', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('opens the panel on the Emojis tab', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Add Icon').click();
    await expect(emojis(page).first()).toBeVisible();
    await mapEditor.expectScreenshot('icons-panel-emojis');
  });

  test('adds an emoji', async ({ mapEditor, page }) => {
    await openIconPicker(mapEditor, page, 3);
    await emojis(page).first().click();
    await mapEditor.expectScreenshot('add-new-emoji-icon');
  });

  test('shows the Icons Gallery with its images', async ({ mapEditor, page }) => {
    await openIconPicker(mapEditor, page, 3);
    await openGallery(page);
    await mapEditor.expectScreenshot('icons-gallery-tab-loaded');
  });

  test('adds an image icon from the gallery', async ({ mapEditor, page }) => {
    await openIconPicker(mapEditor, page, 3);
    await openGallery(page);
    const sources = await galleryImages(page).evaluateAll((images) =>
      images.map((image) => image.getAttribute('src') ?? ''),
    );
    expect(
      sources.filter((src) => !src || src.includes('undefined') || src.includes('../assets/')),
    ).toEqual([]);
    await expect(topicIcons(mapEditor, 3)).toHaveCount(0);
    await firstIcon(page).click();
    await expect(topicIcons(mapEditor, 3)).toHaveCount(1);
    // The panel stays open over the topic: close it to show the icon.
    await page.keyboard.press('Escape');
    await mapEditor.expectScreenshot('image-icon-added-from-gallery');
  });

  test('loads the gallery images without a failed request', async ({ mapEditor, page }) => {
    const failed: string[] = [];
    page.on('response', (response) => {
      if (/\.(svg|png)(\?|$)/.test(response.url()) && response.status() >= 400) {
        failed.push(`${response.status()} ${response.url()}`);
      }
    });
    await openIconPicker(mapEditor, page, 3);
    await openGallery(page);
    await mapEditor.expectScreenshot('no-network-errors-icons-gallery');
    expect(failed).toEqual([]);
  });

  test('replaces an emoji with an image icon', async ({ mapEditor, page }) => {
    await openIconPicker(mapEditor, page, 3);
    await emojis(page).first().click();
    await page.keyboard.press('Escape');
    await openIconPicker(mapEditor, page, 3);
    await openGallery(page);
    await firstIcon(page).click();
    await expect(topicIcons(mapEditor, 3)).toHaveCount(1);
    // The panel stays open over the topic: close it to show the icon.
    await page.keyboard.press('Escape');
    await mapEditor.expectScreenshot('emoji-replaced-with-image-icon');
  });

  test('replaces an emoji with another', async ({ mapEditor, page }) => {
    await openIconPicker(mapEditor, page, 4);
    await emojis(page).first().click();
    await page.keyboard.press('Escape');
    await openIconPicker(mapEditor, page, 4);
    await emojis(page).nth(1).click();
    await mapEditor.expectScreenshot('emoji-replaced-with-different-emoji');
  });

  test('removes an icon with the button on its corner', async ({ mapEditor, page }) => {
    await openIconPicker(mapEditor, page, 3);
    await openGallery(page);
    await firstIcon(page).click();
    await page.keyboard.press('Escape');
    const button = mapEditor.topicById(3).locator('.mindplot-control');
    await expect(button).toHaveCount(0);
    await topicIcons(mapEditor, 3).hover();
    await expect(button).toBeVisible();
    await button.click();
    await expect(topicIcons(mapEditor, 3)).toHaveCount(0);
    await expect(button).toHaveCount(0);
  });
});
