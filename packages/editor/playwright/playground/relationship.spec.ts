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
import type { Locator } from '@playwright/test';
import { expect, MapEditor, test, type DesignerHost, type Point } from '../fixtures';

type Relationship = {
  getModel(): {
    getFromNode(): number;
    getToNode(): number;
    getSrcCtrlPoint(): { x: number; y: number } | undefined;
    getDestCtrlPoint(): { x: number; y: number } | undefined;
  };
};
type Designer = { getModel(): { getRelationships(): Relationship[] } };

/** The control points the model holds for the "Features" -> "Try it Now!" relationship. */
const controlPoints = (mapEditor: MapEditor) =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) => {
    const relationship = host
      .getDesigner()
      .getModel()
      .getRelationships()
      .find((r) => r.getModel().getFromNode() === 15 && r.getModel().getToNode() === 11);
    const model = relationship?.getModel();
    return { src: model?.getSrcCtrlPoint() ?? null, dest: model?.getDestCtrlPoint() ?? null };
  });

const controlDot = (mapEditor: MapEditor, pivot: 0 | 1) =>
  mapEditor.host.locator(`[test-id="relctl:${pivot}:15-11"]`).first();

/** How far (in px, on either axis) the centre of a handle is from `point`. */
const distanceTo = async (handle: Locator, point: Point): Promise<number> => {
  const center = await MapEditor.centerOf(handle);
  return Math.max(Math.abs(center.x - point.x), Math.abs(center.y - point.y));
};

/** Adds the "Features" -> "Try it Now!" relationship, as a user does. */
const addRelationship = async (mapEditor: MapEditor) => {
  await mapEditor.topic('Features').click();
  await mapEditor.toolbarButton('Add Relationship').click();
  await mapEditor.topic('Try it Now!').click();
  const relationship = mapEditor.host.locator('[test-id="15-11-relationship"]').first();
  await expect(relationship).toBeAttached();
  return relationship;
};

test.describe('Relationship', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('adds a relationship, and undo removes it', async ({ mapEditor }) => {
    const relationship = await addRelationship(mapEditor);
    await mapEditor.expectScreenshot('addRelationship');
    await mapEditor.undoButton.click();
    await expect(relationship).toHaveCount(0);
  });

  test('deletes a relationship, and undo restores it', async ({ mapEditor, page }) => {
    const relationship = await addRelationship(mapEditor);
    await mapEditor.clickRelationship(relationship);
    await page.keyboard.press('Backspace');
    await expect(relationship).toHaveCount(0);
    await mapEditor.expectScreenshot('delete relationship');
    await mapEditor.undoButton.click();
    await expect(relationship).toBeAttached();
  });

  test('moves the control points, and undo restores them', async ({ mapEditor }) => {
    const relationship = await addRelationship(mapEditor);
    await mapEditor.clickRelationship(relationship);
    const initial = await controlPoints(mapEditor);

    // The start handle, dragged to a point of the canvas.
    const start = { x: 350, y: 380 };
    await mapEditor.drag(await MapEditor.centerOf(controlDot(mapEditor, 0)), start);
    await expect.poll(() => distanceTo(controlDot(mapEditor, 0), start)).toBeLessThanOrEqual(1);
    await expect.poll(() => controlPoints(mapEditor)).not.toEqual(initial);
    expect((await controlPoints(mapEditor)).dest, 'end control point').toEqual(initial.dest);
    await mapEditor.expectScreenshot('move ctl pont 0');

    // Created on "Try it Now!", the end handle starts under the app bar, out of a pointer's
    // reach: pan the canvas (drag its background) until the handle is 60 px below the bar.
    const barBottom = await mapEditor.appBarBottom();
    const handle = await MapEditor.centerOf(controlDot(mapEditor, 1));
    const dy = Math.ceil(barBottom + 60 - handle.y);
    const from = await mapEditor.emptyCanvasPoint();
    await mapEditor.drag(from, { x: from.x, y: from.y + Math.max(dy, 0) });
    const panned = await MapEditor.centerOf(controlDot(mapEditor, 1));
    expect(panned.y, 'end handle below the app bar').toBeGreaterThan(barBottom);

    const end: Point = { x: Math.round(panned.x) + 150, y: Math.round(panned.y) + 150 };
    await mapEditor.drag(panned, end);
    await expect.poll(() => distanceTo(controlDot(mapEditor, 1), end)).toBeLessThanOrEqual(1);
    const moved = await controlPoints(mapEditor);
    expect(moved.src, 'start control point').not.toEqual(initial.src);
    expect(moved.dest, 'end control point').not.toEqual(initial.dest);
    await mapEditor.expectScreenshot('move ctl pont 1');

    await mapEditor.undoButton.click();
    await mapEditor.undoButton.click();
    await expect(relationship).toBeAttached();
    await expect.poll(() => controlPoints(mapEditor)).toEqual(initial);
    await mapEditor.expectScreenshot('rel ctl undo');
  });
});
