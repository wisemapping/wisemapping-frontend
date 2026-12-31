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

/**
 * The boundary around a branch (toolbar › Boundary): a frame that follows the branch, for which
 * the layout makes room.
 */

const MIND_MAPPING = 6;
const FEATURES = 15;
const STYLES = 31;

type BoundaryStyle = 'None' | 'Solid' | 'Dashed' | 'Dotted';

const boundaries = (mapEditor: MapEditor): Locator => mapEditor.host.locator('.mindplot-boundary');

const textField = (page: Page) => page.getByRole('textbox', { name: 'Boundary Text' });

const openPanel = async (mapEditor: MapEditor, page: Page, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Boundary').click();
  await expect(textField(page)).toBeVisible();
};

const pick = (page: Page, style: BoundaryStyle) =>
  page.getByRole('button', { name: style, exact: true }).click();

/** Gives a topic a boundary from its panel, and closes it. */
const addBoundary = async (
  mapEditor: MapEditor,
  page: Page,
  topicId: number,
  style: BoundaryStyle,
  color?: string,
  text?: string,
) => {
  await openPanel(mapEditor, page, topicId);
  await pick(page, style);
  if (color) {
    await page.getByTitle(color).click();
  }
  if (text) {
    await textField(page).fill(text);
  }
  await page.keyboard.press('Escape');
  // Its backdrop covers the page until it is gone.
  await expect(page.locator('.MuiBackdrop-root')).toHaveCount(0);
};

const expectAround = async (boundary: Locator, inside: Locator) => {
  await expect
    .poll(async () => {
      const outer = await boundary.boundingBox();
      const inner = await inside.boundingBox();
      return (
        !!outer &&
        !!inner &&
        outer.x < inner.x &&
        outer.y < inner.y &&
        outer.x + outer.width > inner.x + inner.width &&
        outer.y + outer.height > inner.y + inner.height
      );
    })
    .toBe(true);
};

test.describe('Topic boundary', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('is added, restyled, recoloured and removed from the panel', async ({ mapEditor, page }) => {
    const boundary = boundaries(mapEditor);
    await openPanel(mapEditor, page, MIND_MAPPING);
    await mapEditor.expectScreenshot('boundary-panel');

    await pick(page, 'Solid');
    await expect(boundary).toHaveCount(1);
    await expect(boundary).not.toHaveAttribute('stroke-dasharray');
    const ofTheBranch = (await boundary.getAttribute('stroke'))!;

    await pick(page, 'Dashed');
    await expect(boundary).toHaveAttribute('stroke-dasharray');
    await page.getByTitle('#cc0000').click();
    await expect(boundary).toHaveAttribute('stroke', '#cc0000');
    await mapEditor.expectScreenshot('boundary-dashed-red');

    await page.getByRole('button', { name: 'Default color' }).click();
    await expect(boundary).toHaveAttribute('stroke', ofTheBranch);
    await pick(page, 'None');
    await expect(boundary).toHaveCount(0);
  });

  test('a colour alone adds a solid one', async ({ mapEditor, page }) => {
    await openPanel(mapEditor, page, MIND_MAPPING);
    await page.getByTitle('#cc0000').click();
    await expect(boundaries(mapEditor)).toHaveAttribute('stroke', '#cc0000');
    await expect(boundaries(mapEditor)).not.toHaveAttribute('stroke-dasharray');
  });

  test('says a text, that is edited, cut to its width and removed', async ({ mapEditor, page }) => {
    const label = mapEditor.host.locator('.mindplot-boundary-label');
    await openPanel(mapEditor, page, MIND_MAPPING);
    await textField(page).fill('First phase');
    await page.keyboard.press('Enter');
    await expect(boundaries(mapEditor)).toHaveCount(1);
    await expect(mapEditor.topic('First phase')).toBeVisible();
    await mapEditor.expectScreenshot('boundary-text');

    await textField(page).fill('A text that is much longer than the branch that it is about is');
    // Closing the panel keeps what was typed.
    await page.keyboard.press('Escape');
    await expect(textField(page)).toHaveCount(0);
    await expect(mapEditor.topic(/^A text that .*\u2026$/)).toBeVisible();
    const [frame, back] = [
      (await boundaries(mapEditor).boundingBox())!,
      (await label.boundingBox())!,
    ];
    expect(back.x + back.width).toBeLessThan(frame.x + frame.width);

    await mapEditor.undoButton.click();
    await expect(mapEditor.topic('First phase')).toBeVisible();
    await openPanel(mapEditor, page, MIND_MAPPING);
    await textField(page).fill('');
    await page.keyboard.press('Escape');
    await expect(label).toHaveCount(0);
    await expect(boundaries(mapEditor)).toHaveCount(1);
  });

  test('is undone and redone', async ({ mapEditor, page }) => {
    await addBoundary(mapEditor, page, MIND_MAPPING, 'Solid');
    await mapEditor.undoButton.click();
    await expect(boundaries(mapEditor)).toHaveCount(0);
    await mapEditor.redoButton.click();
    await expect(boundaries(mapEditor)).toHaveCount(1);
  });

  test('one inside another, around what each one encloses', async ({ mapEditor, page }) => {
    await addBoundary(mapEditor, page, STYLES, 'Dotted', '#cc0000', 'New');
    await addBoundary(mapEditor, page, FEATURES, 'Solid', undefined, 'What it has');
    const [outer, inner] = [boundaries(mapEditor).first(), boundaries(mapEditor).last()];
    await expectAround(outer, inner);
    await expectAround(inner, mapEditor.topic('Topic Shapes'));
    await expectAround(outer, mapEditor.topic('History Changes'));
    await mapEditor.expectScreenshot('boundary-nested');
  });

  test('grows with the branch, and shrinks when it is collapsed', async ({ mapEditor, page }) => {
    await addBoundary(mapEditor, page, MIND_MAPPING, 'Solid');
    const boundary = boundaries(mapEditor);
    const { height } = (await boundary.boundingBox())!;

    await mapEditor.topicById(MIND_MAPPING).click();
    await page.keyboard.press('Tab');
    await page.keyboard.type('Added later');
    await page.keyboard.press('Enter');
    await expect.poll(async () => (await boundary.boundingBox())!.height).toBeGreaterThan(height);
    await expectAround(boundary, mapEditor.topic('Added later'));

    await mapEditor.topicById(MIND_MAPPING).click();
    await page.keyboard.press('Space');
    await expect.poll(async () => (await boundary.boundingBox())!.height).toBeLessThan(height);
    await expectAround(boundary, mapEditor.topic('Mind Mapping'));
    await mapEditor.expectScreenshot('boundary-collapsed');
  });

  for (const layout of ['Tree', 'List'] as const) {
    test(`has room in the ${layout} layout`, async ({ mapEditor, page }) => {
      await addBoundary(mapEditor, page, STYLES, 'Dashed', undefined, 'New');
      await addBoundary(mapEditor, page, FEATURES, 'Solid');
      await addBoundary(mapEditor, page, MIND_MAPPING, 'Solid', '#cc0000', 'Group');
      await page.getByRole('button', { name: 'Change Layout' }).click();
      const dialog = page.getByRole('dialog', { name: 'Choose Layout' });
      await dialog.getByRole('button', { name: new RegExp(`^${layout}`) }).click();
      await dialog.getByRole('button', { name: 'Accept' }).click();
      await expect(dialog).toBeHidden();
      await page.getByRole('button', { name: 'Zoom to Fit' }).click();
      await mapEditor.expectScreenshot(`boundary-${layout.toLowerCase()}`);
    });
  }

  test('follows the dark mode', async ({ mapEditor, page }) => {
    await addBoundary(mapEditor, page, FEATURES, 'Solid', undefined, 'Features');
    await page.getByRole('button', { name: 'Toggle Theme' }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem('themeMode'))).toBe('dark');
    await mapEditor.expectScreenshot('boundary-dark');
  });

  test('is not in the way of the canvas nor of a relationship', async ({ mapEditor, page }) => {
    await addBoundary(mapEditor, page, FEATURES, 'Solid');
    expect(await mapEditor.selectedTopicIds()).toEqual([FEATURES]);

    // The corner of the boundary, where there is only its background.
    const box = (await boundaries(mapEditor).boundingBox())!;
    await page.mouse.click(box.x + 8, box.y + box.height - 8);
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([]);

    // Both ends are in the branch: the line is over the background of the boundary.
    await mapEditor.topic('Features').click();
    await mapEditor.toolbarButton('Add Relationship').click();
    await mapEditor.topic('History Changes').click();
    const relationship = mapEditor.host.locator('[test-id="15-21-relationship"]').first();
    await expect(relationship).toBeAttached();
    await expect(mapEditor.toolbarButton('Relationship Style')).toBeDisabled();
    // Near its start: another topic covers its middle.
    const point = await relationship.evaluate((element) => {
      const path = element as unknown as SVGPathElement;
      const near = path.getPointAtLength(path.getTotalLength() * 0.3);
      const { x, y } = new DOMPoint(near.x, near.y).matrixTransform(path.getScreenCTM()!);
      return { x, y };
    });
    await page.mouse.click(point.x, point.y);
    await expect(mapEditor.toolbarButton('Relationship Style')).toBeEnabled();
  });

  test('is still there after a reload', async ({ mapEditor, page }) => {
    await addBoundary(mapEditor, page, MIND_MAPPING, 'Dotted', '#cc0000');
    await page.keyboard.press('ControlOrMeta+s');
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('welcome-xml')))
      .toContain('boundary="dotted" boundaryColor="#cc0000"');
    await page.reload();
    await mapEditor.waitUntilLoaded();
    await expect(boundaries(mapEditor)).toHaveAttribute('stroke', '#cc0000');
  });
});
