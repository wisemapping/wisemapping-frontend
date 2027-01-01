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
import { expect, MapEditor, test, type Point } from '../fixtures';

const LONG = 'A mind map keeps the big picture and every small detail in the same place';

const handle = (mapEditor: MapEditor): Locator =>
  mapEditor.host.locator('[test-id="topic-width-handle"]').filter({ visible: true });

const textEditor = (page: Page): Locator => page.locator('#textContainer textarea');

/** The central topic with a long text, selected. */
const writeLongText = async (page: Page, mapEditor: MapEditor): Promise<Locator> => {
  const topic = mapEditor.topicById(1);
  const { x, y } = await MapEditor.centerOf(topic);
  await page.mouse.dblclick(x, y);
  await expect(textEditor(page)).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(LONG);
  await page.keyboard.press('Enter');
  await expect(textEditor(page)).toHaveCount(0);
  await expect(topic).toContainText(LONG);
  // The handle follows the topic a moment later: measured before, a press would miss it.
  await expect
    .poll(async () => {
      const edge = (await topic.boundingBox())!;
      return Math.abs((await handle(mapEditor).boundingBox())!.x - (edge.x + edge.width));
    })
    .toBeLessThan(5);
  return topic;
};

const dragHandle = async (mapEditor: MapEditor, dx: number): Promise<void> => {
  const from: Point = await MapEditor.centerOf(handle(mapEditor));
  await mapEditor.drag(from, { x: from.x + dx, y: from.y });
};

const widthOf = async (topic: Locator): Promise<number> => (await topic.boundingBox())!.width;

test.describe('Topic width', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('wraps the text, and a double click on the edge undoes it', async ({ page, mapEditor }) => {
    const topic = await writeLongText(page, mapEditor);
    const before = await widthOf(topic);
    await expect(topic.locator('tspan')).toHaveCount(1);

    await dragHandle(mapEditor, -120);
    // It is centred: both edges move.
    await expect
      .poll(async () => Math.abs((await widthOf(topic)) - (before - 240)))
      .toBeLessThan(8);
    expect(await topic.locator('tspan').count()).toBeGreaterThan(1);
    await mapEditor.expectScreenshot('topic-width-wrapped');

    const { x, y } = await MapEditor.centerOf(handle(mapEditor));
    await page.mouse.dblclick(x, y);
    await expect(topic.locator('tspan')).toHaveCount(1);
    await expect(textEditor(page)).toHaveCount(0);

    await mapEditor.undoButton.click();
    await expect(topic.locator('tspan')).not.toHaveCount(1);
    await mapEditor.undoButton.click();
    await expect(topic.locator('tspan')).toHaveCount(1);
  });

  test('is edited with the lines it has', async ({ page, mapEditor }) => {
    const topic = await writeLongText(page, mapEditor);
    await dragHandle(mapEditor, -120);
    await expect(topic.locator('tspan')).not.toHaveCount(1);
    const lines = await topic.locator('tspan').count();

    const { x, y } = await MapEditor.centerOf(topic);
    await page.mouse.dblclick(x, y);
    await expect(textEditor(page)).toBeFocused();
    await expect(textEditor(page)).toHaveValue(LONG);
    await expect(textEditor(page)).toHaveAttribute('rows', String(lines));
    const overflow = await textEditor(page).evaluate((e) => e.scrollHeight - e.clientHeight);
    expect(overflow).toBeLessThanOrEqual(4);
    await mapEditor.expectScreenshot('topic-width-editing');
  });

  test('is automatic again from the style panel', async ({ page, mapEditor }) => {
    const topic = await writeLongText(page, mapEditor);
    await dragHandle(mapEditor, -120);
    await expect(topic.locator('tspan')).not.toHaveCount(1);
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await page.getByRole('button', { name: 'Automatic width' }).click();
    await expect(topic.locator('tspan')).toHaveCount(1);
  });

  for (const [side, name, childName] of [
    ['left', 'Mind Mapping', 'Anyplace, Anytime'],
    ['right', 'Features', 'Styles'],
  ] as const) {
    test(`leaves the collapse button free on the ${side}`, async ({ page, mapEditor }) => {
      const topic = mapEditor.host.locator('g[test-id]').filter({ hasText: name });
      await mapEditor.topic(name).click();
      await expect(handle(mapEditor)).toBeVisible();
      const button = (await topic.locator('ellipse').boundingBox())!;
      const grip = (await handle(mapEditor).boundingBox())!;
      const between =
        Math.max(grip.x, button.x) - Math.min(grip.x + grip.width, button.x + button.width);
      expect(between).toBeGreaterThanOrEqual(0);

      const child = mapEditor.topic(childName);
      await expect(child).toBeVisible();
      await page.mouse.click(button.x + button.width / 2, button.y + button.height / 2);
      await expect(child).toBeHidden();
    });
  }
});
