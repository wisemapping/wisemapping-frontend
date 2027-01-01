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

const notes = (mapEditor: MapEditor): Locator =>
  mapEditor.host.locator('[test-id^="sticky-note-"]');

const textEditor = (page: Page): Locator => page.locator('#textContainer textarea');

/** Adds a sticky note as a user does: the button, its text, and Enter. */
const addNote = async (page: Page, mapEditor: MapEditor, text: string): Promise<Locator> => {
  await mapEditor.toolbarButton('Add Sticky Note').click();
  await expect(textEditor(page)).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(textEditor(page)).toHaveCount(0);
  const note = notes(mapEditor).filter({ hasText: text });
  await expect(note).toBeVisible();
  return note;
};

test.describe('Sticky note', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('is added with its text, selected', async ({ page, mapEditor }) => {
    await expect(mapEditor.toolbarButton('Sticky Note Color')).toBeDisabled();
    await addNote(page, mapEditor, 'Buy milk');
    await expect(mapEditor.toolbarButton('Sticky Note Color')).toBeEnabled();
    await expect(mapEditor.toolbarButton('Font Style')).toBeDisabled();
    await mapEditor.expectScreenshot('sticky-note-added');
  });

  test('goes anywhere on the map, and back with undo', async ({ page, mapEditor }) => {
    const note = await addNote(page, mapEditor, 'Move me');
    const from = await MapEditor.centerOf(note);
    await mapEditor.drag(from, { x: from.x - 180, y: from.y + 130 });
    const moved = await MapEditor.centerOf(note);
    expect(moved.x - from.x).toBeCloseTo(-180, -1);
    expect(moved.y - from.y).toBeCloseTo(130, -1);

    await mapEditor.undoButton.click();
    await expect
      .poll(async () => Math.round((await MapEditor.centerOf(note)).x))
      .toBe(Math.round(from.x));
    await mapEditor.redoButton.click();
    await expect
      .poll(async () => Math.round((await MapEditor.centerOf(note)).x))
      .toBe(Math.round(moved.x));
  });

  test('takes a new text with a double click, and grows with it', async ({ page, mapEditor }) => {
    const note = await addNote(page, mapEditor, 'Short');
    const before = (await note.boundingBox())!;
    const { x, y } = await MapEditor.centerOf(note);
    await page.mouse.dblclick(x, y);
    await expect(textEditor(page)).toBeFocused();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('A much longer text for this sticky note');
    for (const line of ['two', 'three', 'four', 'five', 'six', 'seven', 'eight']) {
      await page.keyboard.press('ControlOrMeta+Enter');
      await page.keyboard.type(line);
    }
    await page.keyboard.press('Enter');
    const grown = notes(mapEditor);
    await expect(grown).toContainText('A much longer text');
    const after = (await grown.boundingBox())!;
    expect(after.width).toBeGreaterThan(before.width);
    expect(after.height).toBeGreaterThan(before.height);
    await mapEditor.expectScreenshot('sticky-note-long-text');
  });

  test('takes another colour', async ({ page, mapEditor }) => {
    await addNote(page, mapEditor, 'Colour');
    await mapEditor.toolbarButton('Sticky Note Color').click();
    await page.getByTitle('#0000ff').click();
    await mapEditor.expectScreenshot('sticky-note-colour-panel');
  });

  test('is deleted with the keyboard, and comes back with undo', async ({ page, mapEditor }) => {
    await addNote(page, mapEditor, 'Gone');
    await page.keyboard.press('Delete');
    await expect(notes(mapEditor)).toHaveCount(0);
    await mapEditor.undoButton.click();
    await expect(notes(mapEditor)).toContainText('Gone');
  });

  test('is deleted with the button on its corner, and comes back with undo', async ({
    page,
    mapEditor,
  }) => {
    const button = mapEditor.host.getByRole('button', { name: 'Delete sticky note' });
    await expect(button).toHaveCount(0);
    await addNote(page, mapEditor, 'Gone');
    await button.click();
    await expect(notes(mapEditor)).toHaveCount(0);
    await mapEditor.undoButton.click();
    await expect(notes(mapEditor)).toContainText('Gone');
  });

  test('leaves the topics alone', async ({ page, mapEditor }) => {
    const topic = await MapEditor.centerOf(mapEditor.topic('Features'));
    await addNote(page, mapEditor, 'One');
    await addNote(page, mapEditor, 'Two');
    await expect(notes(mapEditor)).toHaveCount(2);
    expect(await mapEditor.selectedTopicIds()).toEqual([]);
    expect(await MapEditor.centerOf(mapEditor.topic('Features'))).toEqual(topic);
  });
});
