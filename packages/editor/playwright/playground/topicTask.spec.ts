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
import { expect, MapEditor, type Point, test } from '../fixtures';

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

const badge = (mapEditor: MapEditor, topicId: number, kind: 'priority' | 'due'): Locator =>
  mapEditor.topicById(topicId).locator(`[test-id="topic-task-${kind}"]`);

/** Opens the task panel on a topic. */
const openTaskPanel = async (mapEditor: MapEditor, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Task').click();
};

/** Closes the panel, and waits for its backdrop to be gone: it covers the map while it fades. */
const closePanel = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('.MuiPopover-root')).toHaveCount(0);
};

const addTask = async (mapEditor: MapEditor, page: Page, topicId: number) => {
  await openTaskPanel(mapEditor, topicId);
  await page.getByRole('switch', { name: 'Task' }).click();
  await closePanel(page);
  await expect(percentageOf(mapEditor, topicId)).toHaveText('0%');
};

/** Has every topic with tasks under it sum them up, as far as the central one. */
const sumToCentral = async (mapEditor: MapEditor, page: Page) => {
  await openTaskPanel(mapEditor, CENTRAL);
  const checkbox = page.getByRole('checkbox', { name: /up to the central topic/ });
  await checkbox.click();
  await expect(checkbox).toBeChecked();
  await closePanel(page);
};

/** Unselects all and drags the map until `target` is at its bottom edge, above the buttons. */
const takeToBottomEdge = async (
  mapEditor: MapEditor,
  page: Page,
  target: Locator,
): Promise<Point> => {
  const background = await mapEditor.emptyCanvasPoint();
  await page.mouse.click(background.x, background.y);
  await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([]);
  const start = await MapEditor.centerOf(target);
  const distance = page.viewportSize()!.height - 60 - start.y;
  await mapEditor.drag(background, { x: background.x, y: background.y + distance });
  const atEdge = await MapEditor.centerOf(target);
  expect(atEdge.y).toBeGreaterThan(start.y);
  return atEdge;
};

test.describe('Topic task', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('is added from the toolbar and goes on a step per click', async ({ mapEditor, page }) => {
    await addTask(mapEditor, page, BRAINSTORMING);
    for (const percentage of ['25%', '50%', '75%', '100%', '0%']) {
      await taskIcon(mapEditor, BRAINSTORMING).click();
      await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText(percentage);
    }
  });

  test('goes on at the first click on a topic at the edge of the canvas', async ({
    mapEditor,
    page,
  }) => {
    await addTask(mapEditor, page, BRAINSTORMING);
    const icon = taskIcon(mapEditor, BRAINSTORMING);
    const atEdge = await takeToBottomEdge(mapEditor, page, icon);

    await page.mouse.click(atEdge.x, atEdge.y);

    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('25%');
    // The map still pans to the topic, once the button is released.
    await expect.poll(async () => (await MapEditor.centerOf(icon)).y).toBeLessThan(atEdge.y);
  });

  test('opens the text of a topic at the edge of the canvas with a double click', async ({
    mapEditor,
    page,
  }) => {
    const atEdge = await takeToBottomEdge(
      mapEditor,
      page,
      mapEditor.topicById(BRAINSTORMING).locator('text'),
    );

    // As slow as a user: the map must not move between the two clicks.
    await page.mouse.dblclick(atEdge.x, atEdge.y, { delay: 60 });

    await expect(page.locator('#textContainer textarea')).toHaveValue('Brainstorming');
  });

  test('gives every parent the average of their tasks, to the central topic, when it is asked', async ({
    mapEditor,
    page,
  }) => {
    await sumToCentral(mapEditor, page);
    await addTask(mapEditor, page, SHARE);
    await addTask(mapEditor, page, BRAINSTORMING);
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await taskIcon(mapEditor, BRAINSTORMING).click();

    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');
    await expect(percentageOf(mapEditor, CENTRAL)).toHaveText('25%');
    await mapEditor.expectScreenshot('tasks-with-parents');

    // The progress of a parent is not set by hand.
    await taskIcon(mapEditor, PRODUCTIVITY).click();
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');
  });

  test('is summed up in the parent once it is a task too', async ({ mapEditor, page }) => {
    await addTask(mapEditor, page, SHARE);
    await addTask(mapEditor, page, BRAINSTORMING);
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('50%');
    await expect(taskIcon(mapEditor, PRODUCTIVITY)).toHaveCount(0);

    await openTaskPanel(mapEditor, PRODUCTIVITY);
    const isTask = page.getByRole('switch', { name: 'Task' });
    await isTask.click();
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('25%');
    await expect(taskIcon(mapEditor, CENTRAL)).toHaveCount(0);

    await isTask.click();
    await expect(taskIcon(mapEditor, PRODUCTIVITY)).toHaveCount(0);
  });

  test('is undone and redone, with its parents', async ({ mapEditor, page }) => {
    await sumToCentral(mapEditor, page);
    await addTask(mapEditor, page, BRAINSTORMING);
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
    await sumToCentral(mapEditor, page);
    await addTask(mapEditor, page, BRAINSTORMING);
    await openTaskPanel(mapEditor, PRODUCTIVITY);
    await expect(page.getByRole('switch', { name: 'Task' })).toBeDisabled();
    await expect(page.getByText('Its progress is worked out from its subtopics.')).toBeVisible();
    await closePanel(page);

    // The map takes the keys while the pointer is over it.
    await mapEditor.topicById(PRODUCTIVITY).hover();
    await page.keyboard.press('ControlOrMeta+Shift+Digit9');
    await expect(
      page.getByText('The progress of this topic is worked out from its subtopics.'),
    ).toBeVisible();
  });

  test('is shown in the outline', async ({ mapEditor, page }) => {
    await addTask(mapEditor, page, BRAINSTORMING);
    await taskIcon(mapEditor, BRAINSTORMING).click();
    await page.keyboard.press('ControlOrMeta+o');
    const row = page
      .getByRole('tree', { name: 'Outline of the map' })
      .getByRole('treeitem', { name: 'Brainstorming', exact: true });
    await expect(row.getByRole('img', { name: '25%' })).toBeVisible();
  });
});

test.describe('Topic task details', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    // What is overdue depends on the day.
    await page.clock.setFixedTime(new Date('2026-06-15T12:00:00'));
    await mapEditor.open();
  });

  test('has a priority and a due date, red once it is over', async ({ mapEditor, page }) => {
    await openTaskPanel(mapEditor, BRAINSTORMING);
    await page.getByRole('button', { name: 'Priority 2' }).click();
    await page.getByLabel('Due date').fill('2026-06-20');
    await expect(page.getByRole('switch', { name: 'Task' })).toBeChecked();
    await mapEditor.expectScreenshot('task-panel');
    await closePanel(page);
    await expect(badge(mapEditor, BRAINSTORMING, 'priority').locator('title')).toHaveText(
      'Priority: 2',
    );
    await expect(badge(mapEditor, BRAINSTORMING, 'due').locator('title')).toHaveText(
      'Due: June 20, 2026',
    );

    await openTaskPanel(mapEditor, SHARE);
    await page.getByRole('button', { name: 'Priority 1' }).click();
    await page.getByLabel('Due date').fill('2026-06-01');
    await closePanel(page);
    await expect(badge(mapEditor, SHARE, 'due').locator('title')).toHaveText(
      'Overdue: June 1, 2026',
    );
    await mapEditor.expectScreenshot('priority-and-due-dates');
  });

  test('takes the progress a bar is dragged or clicked to, each in one step to undo', async ({
    mapEditor,
    page,
  }) => {
    await openTaskPanel(mapEditor, BRAINSTORMING);
    const slider = page.getByRole('slider', { name: 'Progress' });
    const bar = page.locator('.MuiSlider-root');
    // Hovering waits for the panel to stop growing.
    await bar.hover();
    const track = (await bar.boundingBox())!;
    const at = (percentage: number): Point => ({
      x: track.x + (track.width * percentage) / 100,
      y: track.y + track.height / 2,
    });
    await mapEditor.drag(at(0), at(60));
    await expect(slider).toHaveValue('60');
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('60%');
    await expect(page.getByRole('switch', { name: 'Task' })).toBeChecked();

    const clicked = at(79);
    await page.mouse.click(clicked.x, clicked.y);
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('80%');
    await page.keyboard.press('ArrowRight');
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('90%');
    await mapEditor.expectScreenshot('task-progress-bar');
    await closePanel(page);

    await mapEditor.undoButton.click();
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('80%');

    await mapEditor.undoButton.click();
    await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText('60%');
    await mapEditor.undoButton.click();
    await expect(taskIcon(mapEditor, BRAINSTORMING)).toHaveCount(0);
  });

  test('loses its priority when it is pressed again, and gets it back with undo', async ({
    mapEditor,
    page,
  }) => {
    await openTaskPanel(mapEditor, BRAINSTORMING);
    const priority = page.getByRole('button', { name: 'Priority 3' });
    await priority.click();
    await expect(badge(mapEditor, BRAINSTORMING, 'priority')).toHaveCount(1);
    await priority.click();
    await expect(badge(mapEditor, BRAINSTORMING, 'priority')).toHaveCount(0);
    await closePanel(page);

    await mapEditor.undoButton.click();
    await expect(badge(mapEditor, BRAINSTORMING, 'priority')).toHaveCount(1);
  });

  test('is struck through when finished, and can be hidden', async ({ mapEditor, page }) => {
    await sumToCentral(mapEditor, page);
    const hide = page.getByRole('button', { name: 'Hide Completed Topics' });
    const text = mapEditor.topicById(BRAINSTORMING).locator('text');
    await addTask(mapEditor, page, BRAINSTORMING);
    await addTask(mapEditor, page, SHARE);
    await expect(hide).toHaveCount(0);
    for (const percentage of ['25%', '50%', '75%', '100%']) {
      await taskIcon(mapEditor, BRAINSTORMING).click();
      await expect(percentageOf(mapEditor, BRAINSTORMING)).toHaveText(percentage);
    }
    await expect(text).toHaveCSS('text-decoration-line', 'line-through');
    await mapEditor.expectScreenshot('finished-topic');

    await hide.click();
    await expect(mapEditor.topicById(BRAINSTORMING)).toBeHidden();
    await expect(mapEditor.topicById(SHARE)).toBeVisible();
    // The progress still counts the hidden topic.
    await expect(percentageOf(mapEditor, PRODUCTIVITY)).toHaveText('50%');
    await mapEditor.expectScreenshot('completed-hidden');

    await page.getByRole('button', { name: 'Show Completed Topics' }).click();
    await expect(mapEditor.topicById(BRAINSTORMING)).toBeVisible();
  });

  test('is shown in the outline with its details, and hidden there too', async ({
    mapEditor,
    page,
  }) => {
    await openTaskPanel(mapEditor, BRAINSTORMING);
    await page.getByRole('button', { name: 'Priority 2' }).click();
    await page.getByLabel('Due date').fill('2026-06-01');
    await closePanel(page);
    await addTask(mapEditor, page, SHARE);
    for (const percentage of ['25%', '50%', '75%', '100%']) {
      await taskIcon(mapEditor, SHARE).click();
      await expect(percentageOf(mapEditor, SHARE)).toHaveText(percentage);
    }
    await page.keyboard.press('ControlOrMeta+o');
    const row = (name: string) =>
      page
        .getByRole('tree', { name: 'Outline of the map' })
        .getByRole('treeitem', { name, exact: true });
    await expect(row('Brainstorming').getByTitle('Priority 2')).toBeVisible();
    await expect(row('Brainstorming').getByTitle('Overdue: June 1, 2026')).toBeVisible();
    await expect(row('Share your ideas').getByRole('textbox')).toHaveCSS(
      'text-decoration-line',
      'line-through',
    );
    await mapEditor.expectScreenshot('outline-task-details');

    await page.getByRole('button', { name: 'Hide Completed Topics' }).click();
    await expect(row('Share your ideas')).toHaveCount(0);
    await expect(row('Brainstorming')).toBeVisible();
  });
});
