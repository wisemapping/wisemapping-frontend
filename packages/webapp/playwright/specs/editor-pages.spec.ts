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
import { mockMapId } from '../../src/classes/client/mock-map-id';
import { expect, test } from '../fixtures';

/** The first map of the mock client. */
const MAP = `/c/maps/${mockMapId(1)}`;

test.describe('Editor', () => {
  test.beforeEach(async ({ app, page }) => {
    await page.goto(`${MAP}/edit`);
    await app.waitForEditor();
  });

  test('shows the app bar: back button, title and Share', async ({ page }) => {
    await expect(page.getByTestId('app-bar-back-button')).toBeVisible();
    await expect(page.getByTestId('app-bar-title')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();
  });

  test('draws the map, from its central topic', async ({ app }) => {
    await expect(app.mindplot.locator('svg g[test-id="1"]')).toBeAttached();
    await expect(app.mindplot.locator('svg g[test-id]').first()).toBeAttached();
  });

  test('the back button returns to the maps list', async ({ page }) => {
    await page.getByTestId('app-bar-back-button').click();
    await expect(page).toHaveURL(/\/c\/maps\/?$/);
  });
});

test('a link with the number a map had opens it at the address it has now', async ({
  app,
  page,
}) => {
  await page.goto('/c/maps/1/edit?zoom=1');
  await app.waitForEditor();
  await expect(page).toHaveURL(new RegExp(`${MAP}/edit\\?zoom=1$`));
});

test('links a topic to another of the maps of the user', async ({ app, page }) => {
  await page.goto(`${MAP}/edit`);
  await app.waitForEditor();
  await app.mindplot.locator('svg g[test-id="1"]').click();
  await page.getByRole('button', { name: /^Add Link/ }).click();
  await page.getByRole('tab', { name: 'Mind map' }).click();

  const maps = page.getByRole('list', { name: 'Your mind maps' });
  await expect(maps.getByRole('button', { name: /El Mapa3/ })).toBeVisible();
  // The map being edited is not offered.
  await expect(maps.getByText('El Mapa', { exact: true })).toHaveCount(0);

  await maps.getByRole('button', { name: /El Mapa3/ }).click();
  await expect(app.mindplot.locator('[test-id="topic-link-icon"]')).toBeAttached();
});

test('Try mode: the back button returns to the previous page', async ({ app, page }) => {
  await page.goto('/c/maps');
  await app.waitForPage();
  await page.goto('/c/maps/1/try');
  await app.waitForEditor();
  await page.getByTestId('app-bar-back-button').click();
  await expect(page).toHaveURL(/\/c\/maps\/?$/);
});

test('Try mode: the welcome map is shown, with nothing asked of the API', async ({ app, page }) => {
  // The number is that of the links of the site, from before the maps had a hash.
  await page.goto('/c/maps/3/try');
  await app.waitForEditor();
  await expect(app.mindplot.getByText('Welcome to WiseMapping')).toBeVisible();
  await expect(app.mindplot.getByText('Press Tab to add a topic under it')).toBeVisible();
  await expect(app.mindplot.getByText('Add images to topics')).toBeVisible();
  await expect(app.mindplot.getByText('Put a boundary around a branch')).toBeVisible();
  await expect(app.mindplot.getByText('Put them anywhere on the map')).toBeVisible();
});

test('Try mode: the outline opens with a guide on how to use it', async ({ app, page }) => {
  await page.goto('/c/maps/1/try');
  await app.waitForEditor();
  // The try page's welcome sits at the bottom of the page: out of the way first.
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Outline' }).click();
  const outline = page.getByTestId('outline-editor');
  const guide = outline.getByRole('region', { name: 'How to use the outline' });
  await expect(guide).toBeVisible();
  await expect(guide.getByText('Indent / outdent the topic')).toBeVisible();

  await guide.getByRole('button', { name: 'Close' }).click();
  await expect(guide).toHaveCount(0);
  await expect(outline.getByRole('tree')).toBeVisible();

  await page.getByRole('button', { name: 'Mind Map' }).click();
  await expect(outline).toHaveCount(0);
});

/** The try page's welcome sits at the bottom of the page: out of the way first. */
const closeTryWelcome = (page: Page) => page.getByRole('button', { name: 'Close' }).click();

for (const [name, path, before] of [
  ['Editor', `${MAP}/edit`, async () => undefined],
  ['Try', '/c/maps/1/try', closeTryWelcome],
] as const) {
  test(`${name} page: the outline's toolbar styles the topic of the row typed`, async ({
    app,
    page,
  }) => {
    await page.goto(path);
    await app.waitForEditor();
    await before(page);
    await page.getByRole('button', { name: 'Outline' }).click();

    // The first row is the central topic.
    const topic = page.getByRole('treeitem').first().getByRole('textbox');
    await topic.click();
    await page.getByRole('button', { name: /^Font Style/ }).click();
    await page
      .getByRole('button', { name: /Italic/ })
      .first()
      .click();
    await page.keyboard.press('Escape');
    await expect(topic).toHaveCSS('font-style', 'italic');

    // The map's relationship and background tools are not in the outline's toolbar.
    await expect(page.getByRole('button', { name: /^Add Relationship/ })).toHaveCount(0);
  });
}

for (const [name, path] of [
  ['Embed', `${MAP}/embed`],
  ['Print', `${MAP}/print`],
  ['Public', `${MAP}/public`],
  ['Try', '/c/maps/1/try'],
] as const) {
  test(`${name} page shows the map`, async ({ app, page }) => {
    await page.goto(path);
    await app.waitForEditor();
    await expect(app.mindplot.locator('svg g[test-id="1"]')).toBeAttached();
  });
}

test.describe('Copy link to node', () => {
  test.beforeEach(async ({ app, context, page }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(`${MAP}/edit`);
    await app.waitForEditor();
  });

  test('copies a link that opens the map on the selected topic', async ({ app, page }) => {
    const copy = page.getByRole('button', { name: 'Copy Link to Node' });
    // In the bottom toolbar, with the view tools: it changes nothing in the map.
    await expect(
      page.locator('[data-canvas-inset="bottom"]').getByTestId('copy-node-link-button'),
    ).toBeVisible();
    // It follows the selection: a link names one topic.
    await app.mindplot.locator('svg g[test-id="1"]').click();
    await page.keyboard.press('ControlOrMeta+Shift+a');
    await expect(copy).toBeDisabled();
    await app.mindplot.locator('svg g[test-id="1"]').click();
    await expect(copy).toBeEnabled();
    await copy.click();

    await expect(page.getByText('Link to node copied to clipboard')).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(link).pathname + new URL(link).search).toBe(`${MAP}/edit?node=1`);
  });
});

test('the help is in the app bar, and starts the tour again', async ({ app, page }) => {
  await page.goto('/c/maps/1/edit');
  await app.waitForEditor();
  await page.getByTestId('app-bar-help-button').click();
  await expect(page.getByRole('menuitem', { name: 'Video tutorial' })).toBeVisible();
  await page.getByRole('menuitem', { name: 'Take the tour' }).click();
  await expect(page.locator('.driver-popover')).toBeVisible();
});
