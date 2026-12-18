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
import { test } from '../fixtures';

const option = (page: Page, name: string) =>
  page.getByRole('button', { name, exact: true }).first();

test.describe('Relationship style', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topic('Features').click();
    await mapEditor.toolbarButton('Add Relationship').click();
    await mapEditor.topic('Try it Now!').click();
    await mapEditor.clickRelationship(mapEditor.host.locator('[test-id*="relationship"]').first());
    await mapEditor.toolbarButton('Relationship Style').click();
  });

  test('opens the style panel', async ({ mapEditor }) => {
    await mapEditor.expectScreenshot('relationship-style-panel');
  });

  for (const [label, snapshot] of [
    ['Solid Line', 'solid-stroke-relationship'],
    ['Dashed Line', 'dashed-stroke-relationship'],
    ['Dotted Line', 'dotted-stroke-relationship'],
    ['End Arrow', 'end-arrow-relationship'],
    ['Start Arrow', 'start-arrow-relationship'],
  ] as const) {
    test(`takes ${label}`, async ({ mapEditor, page }) => {
      await option(page, label).click();
      await mapEditor.expectScreenshot(snapshot);
    });
  }

  test('takes both arrows', async ({ mapEditor, page }) => {
    await option(page, 'End Arrow').click();
    await option(page, 'Start Arrow').click();
    await mapEditor.expectScreenshot('both-arrows-relationship');
  });

  for (const [colour, snapshot] of [
    ['#ff0000', 'change-relationship-color'],
    ['#0000ff', 'reset-relationship-color'],
  ] as const) {
    test(`takes the colour ${colour}`, async ({ mapEditor, page }) => {
      await page.getByTitle(colour).click();
      await mapEditor.expectScreenshot(snapshot);
    });
  }
});
