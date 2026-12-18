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

const urlInput = (page: Page) => page.locator('input[type="url"]');

/** Selects a topic and opens the Add Link panel. */
const openLink = async (mapEditor: MapEditor, page: Page, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Add Link').click();
  await expect(urlInput(page)).toBeVisible();
};

/** Opens the Add Link panel again on the topic still selected after an Accept. */
const reopenLink = async (mapEditor: MapEditor, page: Page) => {
  await mapEditor.toolbarButton('Add Link').click();
  await expect(urlInput(page)).toBeVisible();
};

/** Gives a topic a link through the panel; the topic stays selected. */
const addLink = async (mapEditor: MapEditor, page: Page, topicId: number, url: string) => {
  await openLink(mapEditor, page, topicId);
  await urlInput(page).fill(url);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(urlInput(page)).toHaveCount(0);
};

test.describe('Topic link', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('adds a link to a topic', async ({ mapEditor, page }) => {
    await addLink(mapEditor, page, 3, 'https://www.wisemapping.com');
    await mapEditor.expectScreenshot('link-added-to-topic');
  });

  test('flags an invalid address', async ({ mapEditor, page }) => {
    await openLink(mapEditor, page, 3);
    await urlInput(page).fill('not-a-valid-url');
    await expect(page.getByText('Address is not valid')).toBeVisible();
    await mapEditor.expectScreenshot('link-validation-error');
  });

  test('takes a valid address', async ({ mapEditor, page }) => {
    await openLink(mapEditor, page, 3);
    await urlInput(page).fill('https://www.example.com');
    await expect(page.getByText('Address is not valid')).toHaveCount(0);
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(urlInput(page)).toHaveCount(0);
    await mapEditor.expectScreenshot('link-with-valid-url');
  });

  test('removes a link', async ({ mapEditor, page }) => {
    await addLink(mapEditor, page, 3, 'https://www.example.com');
    await reopenLink(mapEditor, page);
    await page.getByRole('button', { name: 'Delete' }).click();
    await mapEditor.expectScreenshot('link-removed-from-topic');
  });

  test('edits a link', async ({ mapEditor, page }) => {
    await addLink(mapEditor, page, 4, 'https://www.initial-url.com');
    await reopenLink(mapEditor, page);
    await expect(urlInput(page)).toHaveValue('https://www.initial-url.com');
    await urlInput(page).fill('https://www.updated-url.com');
    await page.getByRole('button', { name: 'Accept' }).click();
    await mapEditor.expectScreenshot('link-edited-successfully');
  });

  test('keeps the saved link', async ({ mapEditor, page }) => {
    await addLink(mapEditor, page, 5, 'https://www.persistent-link.com');
    await reopenLink(mapEditor, page);
    await expect(urlInput(page)).toHaveValue('https://www.persistent-link.com');
    await mapEditor.expectScreenshot('link-content-persists');
  });

  test('Escape closes the panel without saving', async ({ mapEditor, page }) => {
    await openLink(mapEditor, page, 3);
    await urlInput(page).fill('https://www.example.com');
    await page.keyboard.press('Escape');
    await expect(urlInput(page)).toHaveCount(0);
    await mapEditor.expectScreenshot('link-panel-closed-without-saving');
  });

  test('opens the panel with Ctrl/Cmd+L', async ({ mapEditor, page }) => {
    await mapEditor.topicById(3).click();
    await page.keyboard.press('ControlOrMeta+l');
    await expect(urlInput(page)).toBeVisible();
    await mapEditor.expectScreenshot('link-panel-opened-via-keyboard');
  });

  test('shows the link in a tooltip on hover', async ({ mapEditor, page }) => {
    const url = 'https://tooltip.example.com';
    await addLink(mapEditor, page, 3, url);
    await mapEditor.topicById(3).locator('[test-id="topic-link-icon"]').first().hover();
    const tooltip = mapEditor.host.locator('#mindplot-svg-tooltip-content-link');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toHaveAttribute('href', url);
    await expect(tooltip).toContainText(url);
  });
});
