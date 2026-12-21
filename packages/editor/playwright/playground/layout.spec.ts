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
 * The layout (app bar › Change Layout): the dialog offers Mindmap, Tree and List (whose own spec
 * is listLayout.spec.ts); accepting another one saves the map and reloads the page, which then draws the map in the new layout. In a tree the
 * plus buttons swap roles: the one on the side adds a sibling, the one below a child.
 */

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Choose Layout' });
const option = (page: Page, name: 'Mindmap' | 'Tree' | 'List') =>
  dialog(page).getByRole('button', { name: new RegExp(`^${name}`) });

/** Picks `name` in the layout dialog and accepts it: the page reloads with the map saved. */
const changeLayout = async (mapEditor: MapEditor, page: Page, name: 'Mindmap' | 'Tree') => {
  await page.getByRole('button', { name: 'Change Layout' }).click();
  await option(page, name).click();
  const reloaded = page.waitForEvent('load');
  await dialog(page).getByRole('button', { name: 'Accept' }).click();
  await reloaded;
  await mapEditor.waitUntilLoaded();
};

test.describe('Layout', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('offers every layout, the current one pressed', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Mindmap')).toHaveAttribute('aria-pressed', 'true');
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'false');
    await expect(option(page, 'List')).toHaveAttribute('aria-pressed', 'false');
    await mapEditor.expectScreenshot('layout-dialog');
  });

  test('draws the map as a tree, and keeps it after a reload', async ({ mapEditor, page }) => {
    await changeLayout(mapEditor, page, 'Tree');
    await mapEditor.expectScreenshot('layout-tree');

    await page.reload();
    await mapEditor.waitUntilLoaded();
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'true');
  });

  test('goes back to the mind map', async ({ mapEditor, page }) => {
    await changeLayout(mapEditor, page, 'Tree');
    await changeLayout(mapEditor, page, 'Mindmap');
    await mapEditor.expectScreenshot('layout-back-to-mindmap');
  });

  test('Cancel keeps the layout', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await option(page, 'Tree').click();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toBeHidden();

    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Mindmap')).toHaveAttribute('aria-pressed', 'true');
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
  });

  test('picks a layout with the keyboard', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await option(page, 'Mindmap').focus();
    await page.keyboard.press('Tab');
    await expect(option(page, 'Tree')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'true');

    const reloaded = page.waitForEvent('load');
    await dialog(page).getByRole('button', { name: 'Accept' }).click();
    await reloaded;
    await mapEditor.waitUntilLoaded();
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'true');
  });

  test('in a tree, the button below adds a child and the side one a sibling', async ({
    mapEditor,
    page,
  }) => {
    await changeLayout(mapEditor, page, 'Tree');
    // "Free!!!" is a leaf: room below it. Its side button would cover "Share your ideas", the
    // next branch, 5 px away: it is not shown.
    await mapEditor.topic('Free!!!').click();
    await expect(page.getByLabel('Create sibling topic').filter({ visible: true })).toHaveCount(0);
    await page.getByLabel('Create child topic').filter({ visible: true }).click();
    await page.keyboard.type('Tree child');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Tree child')).toBeVisible();

    // The new child has room beside it: its side button adds a sibling.
    await mapEditor.topic('Tree child').click();
    await page.getByLabel('Create sibling topic').filter({ visible: true }).click();
    await page.keyboard.type('Tree sibling');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Tree sibling')).toBeVisible();
    await mapEditor.expectScreenshot('layout-tree-plus-buttons');
  });
});
