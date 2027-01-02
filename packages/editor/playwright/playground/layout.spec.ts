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
 * The layout (app bar › Change Layout): the dialog offers Mindmap, Tree and List (whose own spec
 * is listLayout.spec.ts); accepting another one redraws the map in place, a change to undo and to
 * save as any other. In a tree the plus buttons swap roles: the one on the side adds a sibling, the
 * one below a child.
 */

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Choose Layout' });
const option = (page: Page, name: 'Mindmap' | 'Tree' | 'List' | 'Timeline' | 'Fishbone') =>
  dialog(page).getByRole('button', { name: new RegExp(`^${name}`) });

/** Picks `name` in the layout dialog and accepts it. */
const changeLayout = async (
  page: Page,
  name: 'Mindmap' | 'Tree' | 'List' | 'Timeline' | 'Fishbone',
) => {
  await page.getByRole('button', { name: 'Change Layout' }).click();
  await option(page, name).click();
  await dialog(page).getByRole('button', { name: 'Accept' }).click();
  await expect(dialog(page)).toBeHidden();
};

type Point = { x: number; y: number };
type Designer = {
  getLayout(): string;
  getModel(): {
    getCentralTopic(): { getPosition(): Point };
    getTopics(): {
      getId(): number;
      getText(): string;
      getOrder(): number | undefined;
      getPosition(): Point;
    }[];
  };
};

const layout = (mapEditor: MapEditor): Promise<string> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) => host.getDesigner().getLayout());

/** The place and the order of every topic. */
const places = (mapEditor: MapEditor) =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) =>
    host
      .getDesigner()
      .getModel()
      .getTopics()
      .map((topic) => ({
        id: topic.getId(),
        order: topic.getOrder(),
        x: topic.getPosition().x,
        y: topic.getPosition().y,
      }))
      .sort((one, other) => one.id - other.id),
  );

const openMap = async (mapEditor: MapEditor, page: Page, xml: string) => {
  await page.evaluate((value) => localStorage.setItem('welcome-xml', value), xml);
  await page.reload();
  await mapEditor.waitUntilLoaded();
};

test.describe('Layout', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('offers every layout, the current one pressed', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Mindmap')).toHaveAttribute('aria-pressed', 'true');
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'false');
    await expect(option(page, 'List')).toHaveAttribute('aria-pressed', 'false');
    await expect(option(page, 'Timeline')).toHaveAttribute('aria-pressed', 'false');
    await expect(option(page, 'Fishbone')).toHaveAttribute('aria-pressed', 'false');
    await mapEditor.expectScreenshot('layout-dialog');
  });

  test('draws the map as a tree, and keeps it after a reload', async ({ mapEditor, page }) => {
    await changeLayout(page, 'Tree');
    await mapEditor.expectScreenshot('layout-tree');

    await page.reload();
    await mapEditor.waitUntilLoaded();
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'true');
  });

  test('goes back to the mind map', async ({ mapEditor, page }) => {
    await changeLayout(page, 'Tree');
    await changeLayout(page, 'Mindmap');
    await mapEditor.expectScreenshot('layout-back-to-mindmap');
  });

  test('Cancel keeps the layout', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await option(page, 'Tree').click();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog(page)).toBeHidden();

    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Mindmap')).toHaveAttribute('aria-pressed', 'true');
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
  });

  test('picks a layout with the keyboard', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await option(page, 'Mindmap').focus();
    await page.keyboard.press('Tab');
    await expect(option(page, 'Tree')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'true');

    await dialog(page).getByRole('button', { name: 'Accept' }).click();
    await expect.poll(() => layout(mapEditor)).toBe('tree');
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(option(page, 'Tree')).toHaveAttribute('aria-pressed', 'true');
  });

  test('in a tree, the button below adds a child and the side one a sibling', async ({
    mapEditor,
    page,
  }) => {
    await changeLayout(page, 'Tree');
    // "Free!!!" is a leaf: room below it. Its side button would cover "Share your ideas", the
    // next branch, 5 px away: it is not shown.
    await mapEditor.topic('Free!!!').click();
    await expect(page.getByLabel('Create sibling topic').filter({ visible: true })).toHaveCount(0);
    await page.getByLabel('Create child topic').filter({ visible: true }).click();
    await page.keyboard.type('Tree child');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Tree child')).toBeVisible();

    // The new child has room beside it: its side button adds a sibling.
    await mapEditor.topic('Tree child').click();
    await page.getByLabel('Create sibling topic').filter({ visible: true }).click();
    await page.keyboard.type('Tree sibling');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Tree sibling')).toBeVisible();
    await mapEditor.expectScreenshot('layout-tree-plus-buttons');
  });

  // The change used to reload the page, which hid what a redraw in place got wrong.
  test('changes the layout without loading the page again', async ({ mapEditor, page }) => {
    let loads = 0;
    page.on('load', () => {
      loads += 1;
    });
    await changeLayout(page, 'Tree');
    await changeLayout(page, 'List');
    await expect.poll(() => layout(mapEditor)).toBe('list');
    await expect(mapEditor.undoButton).toBeEnabled();
    expect(loads).toBe(0);
  });

  for (const [name, type] of [
    ['Tree', 'tree'],
    ['List', 'list'],
  ] as const) {
    test(`undoes and redoes a change to the ${type}, each topic on its side`, async ({
      mapEditor,
      page,
    }) => {
      // Three topics on the right and one on the left: not how a mind map would split them.
      await openMap(
        mapEditor,
        page,
        `<map name="welcome" version="tango"><topic central="true" text="Trip" id="1">
          <topic order="0" text="One" id="2"/><topic order="2" text="Two" id="3"/>
          <topic order="4" text="Three" id="4"/><topic order="1" text="Left" id="5"/>
        </topic></map>`,
      );
      const before = await places(mapEditor);
      expect(before.map(({ x }) => Math.sign(x))).toEqual([0, 1, 1, 1, -1]);

      await changeLayout(page, name);
      await expect.poll(() => layout(mapEditor)).toBe(type);
      const after = await places(mapEditor);
      expect(after).not.toEqual(before);

      await mapEditor.undoButton.click();
      await expect.poll(() => layout(mapEditor)).toBe('mindmap');
      expect(await places(mapEditor)).toEqual(before);

      await page.getByRole('button', { name: /^Redo/ }).click();
      await expect.poll(() => layout(mapEditor)).toBe(type);
      expect(await places(mapEditor)).toEqual(after);
    });
  }

  test('keeps the topics of a collapsed branch hidden, and shows them once expanded', async ({
    mapEditor,
    page,
  }) => {
    await openMap(
      mapEditor,
      page,
      `<map name="welcome" version="tango"><topic central="true" text="Trip" id="1">
        <topic order="0" text="Before" id="2" shrink="true">
          <topic order="0" text="Tickets" id="3"/>
          <topic order="1" text="Luggage" id="4"><topic order="0" text="Clothes" id="5"/></topic>
        </topic>
        <topic order="1" text="There" id="6"/>
      </topic></map>`,
    );
    const hidden = ['Tickets', 'Luggage', 'Clothes'];
    await expect(mapEditor.topic('Tickets')).toBeHidden();

    for (const name of ['Tree', 'List', 'Mindmap'] as const) {
      await changeLayout(page, name);
      await expect.poll(() => layout(mapEditor)).toBe(name.toLowerCase());
      await expect(mapEditor.topic('There')).toBeVisible();
      for (const text of hidden) {
        await expect(mapEditor.topic(text)).toBeHidden();
      }
    }
    await changeLayout(page, 'Tree');
    await mapEditor.expectScreenshot('layout-tree-collapsed');

    await mapEditor.topic('Before').click();
    await page.keyboard.press('Space');
    for (const text of hidden) {
      await expect(mapEditor.topic(text)).toBeVisible();
    }
  });

  test('shows the central topic after the change, wherever the map was moved to', async ({
    mapEditor,
    page,
  }) => {
    const central = mapEditor.topic('Welcome To');
    const start = (await central.boundingBox())!;
    // Drag the canvas by an empty corner until the central topic is off to the side.
    await page.mouse.move(120, 520);
    await page.mouse.down();
    await page.mouse.move(520, 560, { steps: 8 });
    await page.mouse.up();
    await expect
      .poll(async () => ((await central.boundingBox())?.x ?? 0) - start.x)
      .toBeGreaterThan(200);

    await changeLayout(page, 'Tree');
    await expect
      .poll(async () => {
        const box = (await central.boundingBox())!;
        return Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2);
      })
      .toBeLessThan(40);
  });
});
