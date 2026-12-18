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

/** A connector style button of the panel's Connector tab. */
const connector = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).first();

test.describe('Connection style', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await page.getByText('Connector', { exact: true }).click();
  });

  test('opens the connector tab', async ({ mapEditor }) => {
    await mapEditor.expectScreenshot('connection-style-panel');
  });

  for (const [style, snapshot] of [
    ['Thick Curved', 'thick-curved-connection'],
    ['Arc', 'arc-connection'],
    ['Thin Curved', 'thin-curved-connection'],
    ['Simple Polyline', 'simple-polyline-connection'],
    ['Curved Polyline', 'curved-polyline-connection'],
  ] as const) {
    test(`changes to ${style}`, async ({ mapEditor, page }) => {
      await connector(page, style).click();
      await mapEditor.expectScreenshot(snapshot);
    });
  }

  test('changes the connection colour', async ({ mapEditor, page }) => {
    // A non-default style shows the colour picker.
    await connector(page, 'Thick Curved').click();
    await expect(page.getByTitle('#cc0000')).toBeVisible();
    await page.getByTitle('#00ff00').click();
    await mapEditor.expectScreenshot('change-connection-color');
  });

  test('resets the connection to the default', async ({ mapEditor, page }) => {
    await connector(page, 'Thick Curved').click();
    await page.getByTitle('#ff0000').click();
    await page.getByText('Connector', { exact: true }).click();
    await connector(page, 'Default').click();
    await mapEditor.expectScreenshot('reset-connection-color');
  });

  test('the default style hides the colour picker', async ({ mapEditor, page }) => {
    await connector(page, 'Default').click();
    await expect(page.getByText('Connection Color')).toHaveCount(0);
    await mapEditor.expectScreenshot('default-connection-no-color-picker');
  });
});
