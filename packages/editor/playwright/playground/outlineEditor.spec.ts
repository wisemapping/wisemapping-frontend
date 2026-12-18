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
import { expect, test, type MapEditor } from '../fixtures';

/**
 * The outline: the map as a bulleted list, edited with an outliner's keys (MindMeister's), in
 * place of the canvas. Each test drives it with the keyboard and the mouse, and checks the map
 * behind it as well as the outline.
 */

const outline = (page: Page) => page.getByRole('tree', { name: 'Outline of the map' });
const row = (page: Page, text: string) =>
  outline(page).getByRole('treeitem', { name: text, exact: true });
const field = (page: Page, text: string) => row(page, text).getByRole('textbox');
const toOutline = (page: Page) => page.getByRole('button', { name: 'Outline' });
const toMap = (page: Page) => page.getByRole('button', { name: 'Mind Map' });

/** The texts of the rows, top to bottom, from `first` on, `count` of them. */
const rowsFrom = async (page: Page, first: string, count: number): Promise<string[]> => {
  const labels = await outline(page)
    .getByRole('treeitem')
    .evaluateAll((items) => items.map((item) => item.getAttribute('aria-label') ?? ''));
  const start = labels.indexOf(first);
  return start === -1 ? [] : labels.slice(start, start + count);
};

type MapTopic = {
  getId(): number;
  getOrder(): number | undefined;
  getParent(): MapTopic | undefined;
  getChildren(): MapTopic[];
  areChildrenShrunken(): boolean;
  getModel(): { getText(): string | undefined };
};
type OutlineDesigner = {
  getModel(): { getTopics(): MapTopic[]; filterSelectedTopics(): MapTopic[] };
};

/** The topic with `text` on the map: its parent's text and its siblings in order. */
const onMap = (mapEditor: MapEditor, text: string) =>
  mapEditor.host.evaluate(
    (host: HTMLElement & { getDesigner(): OutlineDesigner }, wanted: string) => {
      const textOf = (topic: MapTopic | undefined) => topic?.getModel().getText();
      const topic = host
        .getDesigner()
        .getModel()
        .getTopics()
        .find((candidate) => textOf(candidate) === wanted);
      if (!topic) {
        return undefined;
      }
      const parent = topic.getParent();
      return {
        parent: textOf(parent),
        siblings: [...(parent?.getChildren() ?? [])]
          .sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0))
          .map(textOf),
        collapsed: topic.areChildrenShrunken(),
      };
    },
    text,
  );

const selectedOnMap = (mapEditor: MapEditor) =>
  mapEditor.host.evaluate((host: HTMLElement & { getDesigner(): OutlineDesigner }) =>
    host
      .getDesigner()
      .getModel()
      .filterSelectedTopics()
      .map((topic) => topic.getModel().getText()),
  );

// The start and the end of a line of text: on macOS, Home and End scroll and leave the caret.
const LINE_START = process.platform === 'darwin' ? 'Meta+ArrowLeft' : 'Home';
const LINE_END = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End';

/** Puts the caret at the end of the row's text. */
const editRow = async (page: Page, text: string): Promise<Locator> => {
  const target = field(page, text);
  await target.click();
  await page.keyboard.press(LINE_END);
  return target;
};

test.describe('Outline', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    await toOutline(page).click();
    await expect(outline(page)).toBeVisible();
  });

  test('shows the map as an outline, the central topic as its heading', async ({
    mapEditor,
    page,
  }) => {
    await expect(row(page, 'Welcome To WiseMapping')).toHaveAttribute('aria-level', '1');
    await expect(row(page, 'Features')).toHaveAttribute('aria-level', '2');
    await expect(row(page, 'Styles')).toHaveAttribute('aria-level', '3');
    await expect(row(page, 'Fonts')).toHaveAttribute('aria-level', '4');
    // The map's toolbars act on the canvas: they are not shown over the outline.
    await expect(page.locator('[data-canvas-inset="bottom"]')).toHaveCount(0);
    await mapEditor.expectScreenshot('outline');
  });

  test('switches with the buttons and Ctrl/Cmd+O, and keeps the view in the address', async ({
    page,
  }) => {
    await expect(page).toHaveURL(/[?&]view=outline/);

    await toMap(page).click();
    await expect(outline(page)).toBeHidden();
    await expect(page).not.toHaveURL(/view=outline/);

    await page.keyboard.press('ControlOrMeta+o');
    await expect(outline(page)).toBeVisible();
    await page.keyboard.press('ControlOrMeta+o');
    await expect(outline(page)).toBeHidden();
  });

  test('opens on the outline from the address', async ({ page }) => {
    await page.reload();
    await expect(row(page, 'Welcome To WiseMapping')).toBeVisible();
  });

  test('starts on the topic selected on the map, and comes back to the one it was on', async ({
    mapEditor,
    page,
  }) => {
    await toMap(page).click();
    await mapEditor.topic('Online').click();
    await toOutline(page).click();
    await expect(field(page, 'Online')).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(field(page, 'Anyplace, Anytime')).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(field(page, 'Share with Collegues')).toBeFocused();

    await page.keyboard.press('ControlOrMeta+o');
    await expect.poll(() => selectedOnMap(mapEditor)).toEqual(['Share with Collegues']);
    await expect(mapEditor.topic('Share with Collegues')).toBeInViewport();
  });

  test('renames a topic, on the map too', async ({ mapEditor, page }) => {
    await editRow(page, 'Features');
    await page.keyboard.type(' and more');
    await page.keyboard.press('ArrowDown');

    await expect(row(page, 'Features and more')).toBeVisible();
    await toMap(page).click();
    await expect(mapEditor.topic('Features and more')).toBeVisible();
  });

  test('Enter adds a topic right after, which takes the text typed', async ({
    mapEditor,
    page,
  }) => {
    await editRow(page, 'Online');
    await page.keyboard.press('Enter');
    await page.keyboard.type('New idea');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Another one');
    await page.keyboard.press('ArrowUp');

    await expect
      .poll(() => rowsFrom(page, 'Online', 4))
      .toEqual(['Online', 'New idea', 'Another one', 'Anyplace, Anytime']);
    await expect(row(page, 'New idea')).toHaveAttribute('aria-level', '3');
    expect(await onMap(mapEditor, 'New idea')).toMatchObject({
      parent: 'Mind Mapping',
      siblings: [
        'Share with Collegues',
        'Online',
        'New idea',
        'Another one',
        'Anyplace, Anytime',
        'Free!!!',
      ],
    });
  });

  test('Enter at the start of a topic adds one before it', async ({ page }) => {
    const online = field(page, 'Online');
    await online.click();
    await page.keyboard.press(LINE_START);
    await page.keyboard.press('Enter');

    await expect(online).toBeFocused();
    await expect
      .poll(() => rowsFrom(page, 'Share with Collegues', 3))
      .toEqual(['Share with Collegues', '', 'Online']);
  });

  test('Tab and Shift+Tab change the level of a topic', async ({ mapEditor, page }) => {
    const anyplace = await editRow(page, 'Anyplace, Anytime');

    await page.keyboard.press('Tab');
    await expect(row(page, 'Anyplace, Anytime')).toHaveAttribute('aria-level', '4');
    await expect(anyplace).toBeFocused();
    expect(await onMap(mapEditor, 'Anyplace, Anytime')).toMatchObject({ parent: 'Online' });

    await page.keyboard.press('Shift+Tab');
    await expect(row(page, 'Anyplace, Anytime')).toHaveAttribute('aria-level', '3');
    expect(await onMap(mapEditor, 'Anyplace, Anytime')).toMatchObject({
      parent: 'Mind Mapping',
      siblings: ['Share with Collegues', 'Online', 'Anyplace, Anytime', 'Free!!!'],
    });
    await expect
      .poll(() => rowsFrom(page, 'Online', 3))
      .toEqual(['Online', 'Anyplace, Anytime', 'Free!!!']);
  });

  test('Ctrl/Cmd+Up and Alt+Shift+Down move a topic among its siblings', async ({
    mapEditor,
    page,
  }) => {
    await editRow(page, 'Free!!!');

    await page.keyboard.press('ControlOrMeta+ArrowUp');
    await expect
      .poll(() => rowsFrom(page, 'Share with Collegues', 4))
      .toEqual(['Share with Collegues', 'Online', 'Free!!!', 'Anyplace, Anytime']);
    expect(await onMap(mapEditor, 'Free!!!')).toMatchObject({
      siblings: ['Share with Collegues', 'Online', 'Free!!!', 'Anyplace, Anytime'],
    });

    await page.keyboard.press('Alt+Shift+ArrowDown');
    await expect
      .poll(() => rowsFrom(page, 'Share with Collegues', 4))
      .toEqual(['Share with Collegues', 'Online', 'Anyplace, Anytime', 'Free!!!']);
  });

  test('Backspace on an empty topic removes it', async ({ mapEditor, page }) => {
    await editRow(page, 'Online');
    await page.keyboard.press('Enter');
    await expect.poll(() => rowsFrom(page, 'Online', 2)).toEqual(['Online', '']);

    await page.keyboard.press('Backspace');
    await expect(field(page, 'Online')).toBeFocused();
    await expect.poll(() => rowsFrom(page, 'Online', 2)).toEqual(['Online', 'Anyplace, Anytime']);
    expect((await onMap(mapEditor, 'Online'))?.siblings).toHaveLength(4);
  });

  test('collapses and expands a branch, on the map too', async ({ mapEditor, page }) => {
    await row(page, 'Features').getByRole('button', { name: 'Collapse' }).click();
    await expect(row(page, 'Features')).toHaveAttribute('aria-expanded', 'false');
    await expect(row(page, 'Links to Sites')).toHaveCount(0);
    expect(await onMap(mapEditor, 'Features')).toMatchObject({ collapsed: true });

    await editRow(page, 'Features');
    await page.keyboard.press('ControlOrMeta+Shift+ArrowDown');
    await expect(row(page, 'Links to Sites')).toBeVisible();
    expect(await onMap(mapEditor, 'Features')).toMatchObject({ collapsed: false });
  });

  test('undoes and redoes from the outline, as on the map', async ({ page }) => {
    await editRow(page, 'Online');
    await page.keyboard.press('Tab');
    await expect(row(page, 'Online')).toHaveAttribute('aria-level', '4');

    await page.keyboard.press('ControlOrMeta+z');
    await expect(row(page, 'Online')).toHaveAttribute('aria-level', '3');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(row(page, 'Online')).toHaveAttribute('aria-level', '4');
  });

  test('pastes an indented list as topics', async ({ mapEditor, page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(() =>
      navigator.clipboard.writeText('- Pasted\n  - First child\n  - Second child\n- Also pasted'),
    );
    await editRow(page, 'Online');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ControlOrMeta+v');

    await expect
      .poll(() => rowsFrom(page, 'Online', 5))
      .toEqual(['Online', 'Pasted', 'First child', 'Second child', 'Also pasted']);
    await expect(row(page, 'First child')).toHaveAttribute('aria-level', '4');
    expect(await onMap(mapEditor, 'Second child')).toMatchObject({
      parent: 'Pasted',
      siblings: ['First child', 'Second child'],
    });
    await expect(field(page, 'Also pasted')).toBeFocused();
    await mapEditor.expectScreenshot('outline-pasted');
  });

  test("leaves the map's keys alone while typing", async ({ mapEditor, page }) => {
    await editRow(page, 'Online');
    // On the map, Backspace deletes the selected topic and Space collapses it.
    await page.keyboard.press('Backspace');
    await page.keyboard.type(' x');

    await expect(field(page, 'Online')).toHaveValue('Onlin x');
    expect(await onMap(mapEditor, 'Mind Mapping')).toMatchObject({ collapsed: false });
  });

  test('keeps its changes when the map is saved and opened again', async ({ page }) => {
    await editRow(page, 'Online');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Saved from the outline');
    await page.keyboard.press('ControlOrMeta+s');

    await page.reload();
    await expect(row(page, 'Saved from the outline')).toHaveAttribute('aria-level', '3');
  });
});

test('the showcase (the try page) opens the outline with a guide', async ({ mapEditor, page }) => {
  await page.goto('/map-render/html/showcase.html');
  await mapEditor.waitUntilLoaded();

  await toOutline(page).click();
  const guide = page.getByRole('region', { name: 'How to use the outline' });
  await expect(guide).toBeVisible();
  await expect(outline(page)).toBeVisible();

  await guide.getByRole('button', { name: 'Close' }).click();
  await expect(guide).toHaveCount(0);
  await toMap(page).click();
  await expect(outline(page)).toHaveCount(0);
});
