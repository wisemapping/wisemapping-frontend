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
import { expect, test, type DesignerHost, type MapEditor } from '../fixtures';

/**
 * Structural keyboard moves (Alt+Shift+Arrow), end to end through the real KeyboardManager,
 * Designer, DragTopicCommand and layout manager.
 *
 * Topic ids come from the welcome map the playground editor loads:
 *
 *   1  Welcome To WiseMapping   (central)
 *   ├── 30                      order 0
 *   ├── 11 Try it Now!          order 1
 *   │   ├── 12 Double Click     order 0
 *   │   ├── 13 (Press "enter")  order 1
 *   │   └── 14 Drag map to move order 2
 *   └── 15 Features             order 2
 */
type TopicNode = { getParent(): { getId(): number } | undefined; getOrder(): number | undefined };
type Designer = {
  getModel(): {
    findTopicById(id: number): TopicNode & { getId(): number };
    selectedTopic(): { getId(): number } | undefined;
  };
};

/** A topic's parent id and order, as the model has them. */
const topicState = (mapEditor: MapEditor, id: number) =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>, topicId) => {
    const topic = host.getDesigner().getModel().findTopicById(topicId);
    return { parentId: topic.getParent()?.getId(), order: topic.getOrder() };
  }, id);

const move = (page: Page, arrow: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') =>
  page.keyboard.press(`Alt+Shift+${arrow}`);

test.describe('Topic keyboard move', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('moves a topic up among its siblings', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    expect(await topicState(mapEditor, 13)).toEqual({ parentId: 11, order: 1 });
    await move(page, 'ArrowUp');
    await expect.poll(() => topicState(mapEditor, 13)).toEqual({ parentId: 11, order: 0 });
    expect(await topicState(mapEditor, 12)).toEqual({ parentId: 11, order: 1 });
  });

  test('moves a topic down among its siblings', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    await move(page, 'ArrowDown');
    await expect.poll(() => topicState(mapEditor, 13)).toEqual({ parentId: 11, order: 2 });
    expect(await topicState(mapEditor, 14)).toEqual({ parentId: 11, order: 1 });
  });

  test('indents a topic under the sibling above it', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    await move(page, 'ArrowRight');
    await expect.poll(async () => (await topicState(mapEditor, 13)).parentId).toBe(12);
  });

  test('outdents a topic to its grandparent', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    await move(page, 'ArrowLeft');
    await expect.poll(async () => (await topicState(mapEditor, 13)).parentId).toBe(1);
  });

  for (const { title, id, arrow, state } of [
    {
      title: 'leaves the first sibling where it is on a move up',
      id: 12,
      arrow: 'ArrowUp',
      state: { parentId: 11, order: 0 },
    },
    {
      title: 'leaves the last sibling where it is on a move down',
      id: 14,
      arrow: 'ArrowDown',
      state: { parentId: 11, order: 2 },
    },
    {
      title: 'does not indent the first sibling, which has nothing above it',
      id: 12,
      arrow: 'ArrowRight',
      state: { parentId: 11, order: 0 },
    },
  ] as const) {
    test(title, async ({ mapEditor, page }) => {
      await mapEditor.topicById(id).click();
      expect(await topicState(mapEditor, id)).toEqual(state);
      await move(page, arrow);
      // The move is synchronous: the state after the key press is final.
      expect(await topicState(mapEditor, id)).toEqual(state);
    });
  }

  test('does not outdent a child of the central topic', async ({ mapEditor, page }) => {
    await mapEditor.topicById(11).click();
    expect((await topicState(mapEditor, 11)).parentId).toBe(1);
    await move(page, 'ArrowLeft');
    expect((await topicState(mapEditor, 11)).parentId).toBe(1);
  });

  test('undoes a reorder', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    await move(page, 'ArrowDown');
    await expect.poll(() => topicState(mapEditor, 13)).toEqual({ parentId: 11, order: 2 });
    await mapEditor.undoButton.click();
    await expect.poll(() => topicState(mapEditor, 13)).toEqual({ parentId: 11, order: 1 });
  });

  test('undoes a reparent', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    await move(page, 'ArrowRight');
    await expect.poll(async () => (await topicState(mapEditor, 13)).parentId).toBe(12);
    await mapEditor.undoButton.click();
    await expect.poll(async () => (await topicState(mapEditor, 13)).parentId).toBe(11);
  });

  test('does nothing with no topic selected', async ({ mapEditor, page }) => {
    const empty = await mapEditor.emptyCanvasPoint();
    await page.mouse.click(empty.x, empty.y);
    await move(page, 'ArrowUp');
    expect(await topicState(mapEditor, 13)).toEqual({ parentId: 11, order: 1 });
  });

  test('keeps the moved topic selected', async ({ mapEditor, page }) => {
    await mapEditor.topicById(13).click();
    await move(page, 'ArrowRight');
    await expect.poll(async () => (await topicState(mapEditor, 13)).parentId).toBe(12);
    const selected = await mapEditor.host.evaluate((host: DesignerHost<Designer>) =>
      host.getDesigner().getModel().selectedTopic()?.getId(),
    );
    expect(selected).toBe(13);
  });
});
