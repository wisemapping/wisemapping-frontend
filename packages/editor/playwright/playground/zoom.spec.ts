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

const zoomLevel = async (page: Page) =>
  Number.parseInt((await page.getByText(/^\d+%$/).textContent()) ?? 'NaN', 10);

test.describe('Zoom', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('shows the zoom controls', async ({ mapEditor, page }) => {
    await expect(page.getByRole('button', { name: 'Zoom In' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zoom Out' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zoom to Fit' })).toBeVisible();
    await expect(page.getByText(/^\d+%$/)).toBeVisible();
    await mapEditor.expectScreenshot('zoom-controls-visible');
  });

  test('zooms in', async ({ mapEditor, page }) => {
    const initial = await zoomLevel(page);
    await page.getByRole('button', { name: 'Zoom In' }).click();
    await expect.poll(() => zoomLevel(page)).toBeGreaterThan(initial);
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
    await mapEditor.expectScreenshot('zoom-in-applied');
  });

  test('zooms out', async ({ mapEditor, page }) => {
    const initial = await zoomLevel(page);
    await page.getByRole('button', { name: 'Zoom Out' }).click();
    await expect.poll(() => zoomLevel(page)).toBeLessThan(initial);
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
    await mapEditor.expectScreenshot('zoom-out-applied');
  });

  test('zoom to fit changes the zoom', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Zoom In' }).click();
    const zoomed = await zoomLevel(page);
    await page.getByRole('button', { name: 'Zoom to Fit' }).click();
    await expect.poll(() => zoomLevel(page)).not.toBe(zoomed);
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
    await mapEditor.expectScreenshot('zoom-to-fit-applied');
  });
});
