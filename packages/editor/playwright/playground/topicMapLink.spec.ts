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
import type { Locator, Page } from '@playwright/test';
import { expect, test } from '../fixtures';

/** The url of the map, on the server of the page. */
const mapUrl = (page: Page) => new URL('/c/maps/12/edit', page.url()).href;

test.describe('Topic link to a mind map', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open({ maps: true });
    await mapEditor.topicById(3).click();
    await mapEditor.toolbarButton('Add Link').click();
    await page.getByRole('tab', { name: 'Mind map' }).click();
  });

  test('offers the maps of the user', async ({ page }) => {
    await expect(page.getByRole('list', { name: 'Your mind maps' })).toBeVisible();
    // The panel grew from the web address to the list: it is still inside the window.
    await expect(page.getByText('Research notes')).toBeInViewport({ ratio: 1 });
  });

  test('searches a map and links the topic to it', async ({ mapEditor, page }) => {
    await page.getByRole('textbox', { name: 'Search your mind maps' }).fill('market');
    await expect(page.getByRole('listitem')).toHaveCount(1);
    await page.getByRole('button', { name: /Marketing plan/ }).click();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await mapEditor.expectScreenshot('map-linked');

    await mapEditor.topicById(3).locator('[test-id="topic-link-icon"]').first().hover();
    await expect(mapEditor.host.locator('#mindplot-svg-tooltip-title')).toHaveText('Mind map');
    await expect(mapEditor.host.locator('#mindplot-svg-tooltip-content-link')).toHaveAttribute(
      'href',
      mapUrl(page),
    );
  });

  test('changes a web address into a map, and shows its icon', async ({ mapEditor, page }) => {
    const icon = mapEditor.topicById(3).locator('[test-id="topic-link-icon"]').first();
    await page.getByRole('tab', { name: 'Web address' }).click();
    await page.locator('input[type="url"]').fill('https://www.example.com');
    await page.getByRole('button', { name: 'Accept' }).click();
    const pageImage = (await icon.getAttribute('href')) ?? '';

    await icon.click();
    await page.getByRole('tab', { name: 'Mind map' }).click();
    await page.getByRole('button', { name: /Marketing plan/ }).click();
    await expect(icon).not.toHaveAttribute('href', pageImage);

    // The panel has the close button of the popover alone.
    await icon.click();
    await expect(page.locator('#popover').getByTestId('CloseIcon')).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Marketing plan/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('the icon opens the panel on the linked map, inside the window', async ({
    mapEditor,
    page,
  }) => {
    await page.getByRole('button', { name: /Marketing plan/ }).click();
    await mapEditor.topicById(3).locator('[test-id="topic-link-icon"]').first().click();
    await expect(page.getByRole('button', { name: /Marketing plan/ })).toHaveAttribute(
      'aria-current',
      'true',
    );

    // The panel is shorter on the web address: it is placed again as it grows back.
    await page.getByRole('tab', { name: 'Web address' }).click();
    await expect(page.locator('input[type="url"]')).toHaveValue(mapUrl(page));
    await page.getByRole('tab', { name: 'Mind map' }).click();
    await expect(page.getByRole('button', { name: 'Delete' })).toBeInViewport({ ratio: 1 });
  });

  test('previews the linked map in the panel, whole in the window, and over the icon', async ({
    mapEditor,
    page,
  }) => {
    await page.getByRole('button', { name: /Marketing plan/ }).click();
    const icon = mapEditor.topicById(3).locator('[test-id="topic-link-icon"]').first();
    await icon.hover();
    const picture = mapEditor.host.locator('#mindplot-svg-tooltip-content-map');
    await expect(picture).toBeInViewport({ ratio: 1 });
    await expect(picture).toHaveAttribute('href', mapUrl(page));

    await icon.click();
    const preview = page.getByRole('link', { name: 'Preview of the linked mind map' });
    await expect(preview).toBeInViewport({ ratio: 1 });
    await expect(preview).toHaveAttribute('href', mapUrl(page));
    await expect(page.getByRole('button', { name: 'Delete' })).toBeInViewport({ ratio: 1 });
  });
});

const POINTERS = [
  {
    name: 'a mouse',
    hasTouch: false,
    press: (icon: Locator) => icon.click(),
    pressAt: (page: Page, x: number, y: number) => page.mouse.click(x, y),
  },
  {
    name: 'a finger',
    hasTouch: true,
    press: (icon: Locator) => icon.tap(),
    pressAt: (page: Page, x: number, y: number) => page.touchscreen.tap(x, y),
  },
];

for (const { name, hasTouch, press, pressAt } of POINTERS) {
  test.describe(`Link to a mind map in a map only viewed, with ${name}`, () => {
    test.use({ hasTouch });

    test('a click on the icon shows the linked map, and one outside closes it', async ({
      mapEditor,
      page,
    }) => {
      await page.route('**/samples/welcome.wxml', async (route) => {
        const response = await route.fetch();
        const xml = await response.text();
        await route.fulfill({
          response,
          body: xml.replace(/<link [^>]*>/, `<link url="${mapUrl(page)}" urlType="url"/>`),
        });
      });
      await mapEditor.openViewer('welcome');
      const icon = mapEditor.host.locator('[test-id="topic-link-icon"]').first();
      const picture = mapEditor.host.locator('#mindplot-svg-tooltip-content-map');
      await press(icon);
      await expect(picture).toBeInViewport({ ratio: 1 });
      await expect(picture).toHaveAttribute('href', mapUrl(page));

      await pressAt(page, 5, 640);
      await expect(picture).toBeHidden();
    });
  });
}
