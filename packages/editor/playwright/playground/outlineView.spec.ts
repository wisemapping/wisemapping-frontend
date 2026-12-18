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

const outline = (page: Page) => page.getByTestId('outline-view-dialog');

const openOutline = async (page: Page) => {
  await page.getByRole('button', { name: /Outline View/ }).click();
  await expect(outline(page)).toBeVisible();
};

test.describe('Outline view', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('opens on the map', async ({ mapEditor, page }) => {
    await openOutline(page);
    await expect(outline(page).getByText('Welcome To WiseMapping')).toBeVisible();
    await mapEditor.expectScreenshot('outline-view-opened');
  });

  test('shows the map structure', async ({ mapEditor, page }) => {
    await openOutline(page);
    await expect(outline(page).getByText('Mind Mapping')).toBeVisible();
    await mapEditor.expectScreenshot('outline-view-structure');
  });

  test('collapses and expands a node', async ({ mapEditor, page }) => {
    await openOutline(page);
    const expand = outline(page).getByRole('button', { name: 'Expand', exact: true });
    await expect(expand).toHaveCount(0);
    await outline(page).getByRole('button', { name: 'Collapse', exact: true }).first().click();
    await expect(expand).toHaveCount(1);
    await mapEditor.expectScreenshot('outline-view-node-collapsed');
    await expand.click();
    await expect(expand).toHaveCount(0);
    await mapEditor.expectScreenshot('outline-view-node-expanded');
  });

  test('collapses and expands all', async ({ mapEditor, page }) => {
    await openOutline(page);
    const collapse = outline(page).getByRole('button', { name: 'Collapse', exact: true });
    const expand = outline(page).getByRole('button', { name: 'Expand', exact: true });
    await outline(page).getByRole('button', { name: 'Collapse All' }).click();
    await expect(collapse).toHaveCount(0);
    await expect(expand.first()).toBeVisible();
    await mapEditor.expectScreenshot('outline-view-collapse-all');
    await outline(page).getByRole('button', { name: 'Expand All' }).click();
    await expect(expand).toHaveCount(0);
    await expect(collapse.first()).toBeVisible();
    await mapEditor.expectScreenshot('outline-view-expand-all');
  });

  test('closes', async ({ mapEditor, page }) => {
    await openOutline(page);
    await outline(page).getByRole('button').first().click();
    await expect(outline(page)).toHaveCount(0);
    await mapEditor.expectScreenshot('outline-view-closed');
  });

  test('shows the topic icons', async ({ mapEditor, page }) => {
    await mapEditor.topicById(3).click();
    await mapEditor.toolbarButton('Add Icon').click();
    await page.locator('button.epr-emoji').first().click();
    await page.keyboard.press('Escape');
    await expect(page.locator('.MuiPopover-root')).toHaveCount(0);
    await openOutline(page);
    await expect(
      outline(page).locator('img[alt="icon"], [role="img"][aria-label="icon"]').first(),
    ).toBeAttached();
    await mapEditor.expectScreenshot('outline-view-with-icons');
  });

  test('shows the link indicators', async ({ mapEditor, page }) => {
    await openOutline(page);
    // The welcome map has four topics with a link.
    await expect(outline(page).getByTestId('LinkIcon')).toHaveCount(4);
    await mapEditor.expectScreenshot('outline-view-with-features');
  });
});
