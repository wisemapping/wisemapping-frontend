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
import { expect, MapEditor, test } from '../fixtures';

/*
 * The welcome map: Productivity (2) has the subtopics Share your ideas (3), Brainstorming (4) and
 * Visual (5), and hangs from the central topic (1).
 */
const CENTRAL = 1;
const PRODUCTIVITY = 2;
const SHARE = 3;
const BRAINSTORMING = 4;

/** The progress drawn in a topic. The topics are not nested on the canvas. */
const taskIcon = (mapEditor: MapEditor, topicId: number): Locator =>
  mapEditor.topicById(topicId).locator('[test-id="topic-task-icon"]');

/** The tooltip of the progress: its exact percentage. */
const percentageOf = (mapEditor: MapEditor, topicId: number): Locator =>
  taskIcon(mapEditor, topicId).locator('title');

const addTask = async (mapEditor: MapEditor, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Add or Remove Task').click();
  await expect(percentageOf(mapEditor, topicId)).toHaveText('0%');
};

const galleryIcon = (page: Page, index: number): Locator =>
  page
    .getByRole('menu')
    .filter({ has: page.getByPlaceholder('Search icons...') })
    .locator('img')
    .nth(index);

test.describe('Topic task', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('is added from the toolbar and goes on a step per click', async ({ mapEditor }) => {
    await addTask(mapEditor, BRAINSTORMING);
    for (const percentage of ['25%', '50%', '75%', '100%', '0%']) {
      await taskIcon(mapEditor, BRAINSTORMING).click();
      await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText(percentage);
    }
  });

  test('goes on at the first click on a topic at the edge of the canvas', async ({
    mapEditor,
    page,
  }) => {
    await addTask(mapEditor, BRAINSTORMING);
    // Clicking the background unselects the topic; dragging it takes the topic to the bottom edge,
    // just above the floating buttons.
    const background = await mapEditor.emptyCanvasPoint();
    await page.mouse.click(background.x, background.y);
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([]);
    const icon = taskIcon(mapEditor, BRAINSTORMING);
    const start = await MapEditor.centerOf(icon);
    const distance = page.viewportSize()!.height - 60 - start.y;
    await mapEditor.drag(background, { x: background.x, y: background.y + distance });
    const atEdge = await MapEditor.centerOf(icon);
    expect(atEdge.y).toBeGreaterThan(start.y);

    await page.mouse.click(atEdge.x, atEdge.y);

    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('25%');
    // The map still pans to the topic, once the button is released.
    await expect.poll(async () => (await MapEditor.centerOf(icon)).y).toBeLessThan(atEdge.y);
  });

  test('gives its parents the average of their tasks', async ({ mapEditor }) => {
    await addTask(mapEditor, SHARE);
    await addTask(mapEditor, BRAINSTORMING);
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await taskIcon(mapEditor, BRAINSTORMING).click();

    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');
    await expect(percentageOf(mapEditor, CENTRAL)).toHaveText('25%');
    await mapEditor.expectScreenshot('tasks-with-parents');

    // The progress of a parent is not set by hand.
    await taskIcon(mapEditor, PRODUCTIVITY).click();
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');
  });

  test('is undone and redone, with its parents', async ({ mapEditor }) => {
    await addTask(mapEditor, BRAINSTORMING);
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');

    await mapEditor.undoButton.click();
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('0%');
    await mapEditor.undoButton.click();
    await expect(taskIcon(mapEditor, BRAINSTORMING)).toHaveCount(0);
    await expect(taskIcon(mapEditor, PRODUCTIVITY)).toHaveCount(0);

    await mapEditor.redoButton.click();
    await mapEditor.redoButton.click();
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');
  });

  test('is added and removed with the keyboard', async ({ mapEditor, page }) => {
    await mapEditor.topicById(BRAINSTORMING).click();
    await page.keyboard.press('ControlOrMeta+Shift+Digit9');
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('0%');
    await page.keyboard.press('ControlOrMeta+Shift+Digit9');
    await expect(taskIcon(mapEditor, BRAINSTORMING)).toHaveCount(0);
  });

  test('explains why a parent can not be made a task', async ({ mapEditor, page }) => {
    await addTask(mapEditor, BRAINSTORMING);
    await mapEditor.topicById(PRODUCTIVITY).click();
    await mapEditor.toolbarButton('Add or Remove Task').click();
    await expect(
      page.getByText('The progress of this topic is worked out from its subtopics.'),
    ).toBeVisible();
  });

  test('takes the progress picked in the icon gallery', async ({ mapEditor, page }) => {
    await mapEditor.topicById(BRAINSTORMING).click();
    await mapEditor.toolbarButton('Add Icon').click();
    await page.getByRole('tab', { name: 'Icons Gallery' }).click();
    await galleryIcon(page, 3).click();
    await page.keyboard.press('Escape');
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('75%');
  });

  test('is shown in the outline', async ({ mapEditor, page }) => {
    await addTask(mapEditor, BRAINSTORMING);
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await page.keyboard.press('ControlOrMeta+o');
    const row = page
      .getByRole('tree', { name: 'Outline of the map' })
      .getByRole('treeitem', { name: 'Brainstorming', exact: true });
    await expect(row.getByRole('img', { name: '25%' })).toBeVisible();
  });
});
