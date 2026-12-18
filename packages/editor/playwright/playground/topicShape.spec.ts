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
 * The corner radius of a topic's shape, by the topic's text. A topic draws its selection outline
 * (a <rect>) and then its shape: the shape is its last <rect>.
 */
const cornerRadius = async (mapEditor: MapEditor, text: string) => {
  const topic = mapEditor.topic(text).locator('xpath=ancestor::*[@test-id][1]');
  return Number.parseFloat(
    (await topic.locator(':scope > rect').last().getAttribute('rx')) ?? 'NaN',
  );
};

/** Picks a shape in the open style panel, and closes it. */
const pickShape = async (page: Page, shape: string) => {
  await page.getByRole('button', { name: shape, exact: true }).first().click();
  await page.keyboard.press('Escape');
};

test.describe('Topic shape', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topic('Try it Now!').click();
  });

  test('opens the shape panel', async ({ mapEditor }) => {
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await mapEditor.expectScreenshot('topicShapePanel');
  });

  test('changes to a rectangle', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await pickShape(page, 'Rectangle shape');
    await expect.poll(() => cornerRadius(mapEditor, 'Try it Now!')).toBe(0);
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeToSquareShape');
  });

  test('changes to a rounded rectangle', async ({ mapEditor, page }) => {
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await pickShape(page, 'Rounded shape');
    await expect.poll(() => cornerRadius(mapEditor, 'Mind Mapping')).toBeGreaterThanOrEqual(4);
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeToRoundedRectangle');
  });

  test('changes to a line', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await pickShape(page, 'Line shape');
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeToLine');
  });

  test('changes to an ellipse', async ({ mapEditor, page }) => {
    await mapEditor.topic('Productivity').click();
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await pickShape(page, 'Ellipse shape');
    // An ellipse is a rectangle rounded by almost half its height (a rounded one by far less).
    const shape = mapEditor
      .topic('Productivity')
      .locator('xpath=ancestor::*[@test-id][1]')
      .locator(':scope > rect')
      .last();
    const height = Number.parseFloat((await shape.getAttribute('height')) ?? 'NaN');
    await expect.poll(() => cornerRadius(mapEditor, 'Productivity')).toBeGreaterThan(height / 4);
    expect(await cornerRadius(mapEditor, 'Productivity')).toBeLessThanOrEqual(height / 2);
    await mapEditor.topic('Mind Mapping').click();
    await mapEditor.expectScreenshot('changeToEllipseShape');
  });
});
