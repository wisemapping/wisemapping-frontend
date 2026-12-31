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

const rows = (page: Page) => page.locator('tbody tr');

/** The map's link, by its text (exactly `title`). */
const mapLink = (page: Page, title: string) =>
  page.locator('tbody tr a', { hasText: new RegExp(`^${title}$`) });

/** The row of the map titled exactly `title`. */
const mapRow = (page: Page, title: string) =>
  rows(page).filter({ has: page.locator('a', { hasText: new RegExp(`^${title}$`) }) });

const search = (page: Page) => page.getByRole('textbox', { name: 'Search maps' });

/** Opens a map's action menu ("Others") and picks `action`. */
const mapAction = async (page: Page, title: string, action: string) => {
  await mapRow(page, title).getByRole('button', { name: 'Others' }).click();
  await page.getByRole('menuitem', { name: action }).click();
};

/** Someone who chose the list before. */
const preferList = (page: Page) =>
  page.addInitScript(() => localStorage.setItem('mapsView', 'list'));

test.describe('Maps as thumbnails', () => {
  test('are shown at first, and a list that is chosen is still there after a reload', async ({
    page,
  }) => {
    await page.goto('/c/maps');
    const grid = page.getByTestId('maps-grid');
    await expect(grid.getByRole('listitem')).toHaveCount(12);
    await expect(grid.getByRole('listitem').first().locator('img')).toBeVisible();

    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(rows(page)).toHaveCount(10);
    await page.reload();
    await expect(rows(page)).toHaveCount(10);
    await expect(grid).toHaveCount(0);
  });

  test('open the map from anywhere in the card', async ({ page }) => {
    await page.goto('/c/maps');
    const card = page.getByTestId('maps-grid').getByRole('listitem').first();
    const box = (await card.boundingBox())!;
    await card.click({ position: { x: box.width / 2, y: box.height - 6 } });
    await expect(page).toHaveURL(/\/c\/maps\/[0-9a-f]{32}\/edit/);
  });

  test('open the map', async ({ page }) => {
    await page.goto('/c/maps');
    await search(page).fill('El Mapa');
    await page.getByTestId('maps-grid').getByRole('link', { name: 'El Mapa', exact: true }).click();
    await expect(page).toHaveURL(/\/c\/maps\/[0-9a-f]{32}\/edit/);
  });
});

test.describe('Maps list', () => {
  test.beforeEach(async ({ app, page }) => {
    await preferList(page);
    await page.goto('/c/maps');
    await app.waitForPage();
    await expect(rows(page)).toHaveCount(10);
  });

  test('shows the maps in a table, with the drawer button', async ({ page }) => {
    await expect(page.locator('#open-desktop-drawer')).toBeVisible();
  });

  test('the AI button explains it, and can be left without going to its page', async ({ page }) => {
    await page.getByTestId('ai-button').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Work on your maps from your AI assistant');
    await expect(dialog.getByRole('button', { name: 'See how to connect it' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
  });

  test.describe('search', () => {
    test('filters the maps', async ({ page }) => {
      await search(page).fill('El Mapa');
      await expect(rows(page).first()).toBeVisible();
      await expect(rows(page).filter({ hasNotText: /El Mapa/i })).toHaveCount(0);
    });

    test('says when nothing matches', async ({ page }) => {
      await search(page).fill('xyzzy-no-match-123');
      await expect(
        rows(page).filter({
          hasText: 'No matching mindmap found with the current filter criteria.',
        }),
      ).toBeVisible();
    });

    test('shows every map again once cleared', async ({ page }) => {
      await search(page).fill('El Mapa');
      await expect(rows(page)).not.toHaveCount(10);
      await search(page).fill('');
      await expect(rows(page)).toHaveCount(10);
    });
  });

  test('creates a map and opens it in the editor', async ({ page }) => {
    await page.getByTestId('create').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.locator('input[name="title"]').fill('My Test Map');
    await dialog.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(/\/c\/maps\/[0-9a-f]{32}\/edit/);
  });

  test.describe('"El Mapa"', () => {
    test.beforeEach(async ({ page }) => {
      await search(page).fill('El Mapa');
      await expect(mapRow(page, 'El Mapa')).toBeVisible();
    });

    test('renames it', async ({ page }) => {
      await mapAction(page, 'El Mapa', 'Rename');
      await page.locator('input[name="title"]').fill('El Mapa Renamed');
      await page.getByRole('dialog').locator('[type="submit"]').click();
      await expect(mapLink(page, 'El Mapa Renamed')).toBeVisible();
    });

    test('deletes it', async ({ page }) => {
      await mapAction(page, 'El Mapa', 'Delete');
      await page.getByRole('dialog').locator('[type="submit"]').click();
      await expect(mapLink(page, 'El Mapa')).toHaveCount(0);
    });

    test('is restricted, and shared again with anyone with the link', async ({ page }) => {
      await mapAction(page, 'El Mapa', 'Share');
      const dialog = page.getByRole('dialog');
      const access = dialog.getByRole('combobox', { name: 'General access' });
      await expect(access).toHaveText('Anyone with the link');
      await expect(dialog.locator('input[readonly]')).toHaveValue(
        /\/c\/maps\/[0-9a-f]{32}\/public$/,
      );
      await dialog.getByRole('tab', { name: 'Embed' }).click();
      await expect(dialog.locator('textarea[readonly]').first()).toHaveValue(/\/embed\?zoom=1\.0/);

      await access.click();
      await page.getByRole('option', { name: 'Restricted' }).click();
      await expect(access).toHaveText('Restricted');
      await expect(dialog.getByRole('tab', { name: 'Embed' })).toHaveCount(0);

      await access.click();
      await page.getByRole('option', { name: 'Anyone with the link' }).click();
      await expect(access).toHaveText('Anyone with the link');
      await expect(dialog.getByRole('tab', { name: 'Embed' })).toBeVisible();
    });

    test('offers to export it as a document', async ({ page }) => {
      await mapAction(page, 'El Mapa', 'Export');
      await expect(page.getByRole('dialog').getByText('Document')).toBeVisible();
    });
  });
});

test.describe('Maps list on a phone (iPhone 5)', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test.beforeEach(async ({ app, page }) => {
    await page.goto('/c/maps');
    await app.waitForPage();
    await expect(page.getByTestId('map-picture')).toHaveCount(12);
  });

  test('opens the menu from its button', async ({ page }) => {
    // The phone's drawer is the modal one (the docked one is the desktop's).
    const drawer = page.locator('.MuiDrawer-modal');
    await expect(drawer).toBeHidden();
    await page.locator('#open-main-drawer').click();
    await expect(drawer).toBeVisible();
  });

  test('shows the list as cards', async ({ page }) => {
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.getByTestId('maps-cards').locator('.MuiCard-root')).toHaveCount(10);
  });

  test('draws the thumbnails that are about to be seen', async ({ page }) => {
    const pictures = page.getByTestId('map-picture');
    await expect(pictures.first()).toBeInViewport({ ratio: 1 });
    // Those far below are not drawn yet.
    await expect(pictures.last().locator('img')).toHaveCount(0);
    await pictures.last().scrollIntoViewIfNeeded();
    await expect(pictures.last().locator('img')).toBeVisible();
  });
});
