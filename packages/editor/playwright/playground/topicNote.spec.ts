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

const noteEditor = (page: Page) => page.locator('[contenteditable="true"]').first();

/** Selects a topic and opens the Add Note panel. */
const openNote = async (mapEditor: MapEditor, page: Page, topicId: number) => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Add Note').click();
  await expect(noteEditor(page)).toBeVisible();
};

/** Opens the Add Note panel again on the topic still selected after an Accept. */
const reopenNote = async (mapEditor: MapEditor, page: Page) => {
  await mapEditor.toolbarButton('Add Note').click();
  await expect(noteEditor(page)).toBeVisible();
};

/** Gives a topic a note through the panel; the topic stays selected. */
const addNote = async (mapEditor: MapEditor, page: Page, topicId: number, text: string) => {
  await openNote(mapEditor, page, topicId);
  await noteEditor(page).pressSequentially(text);
  await page.getByRole('button', { name: 'Accept' }).click();
  await expect(noteEditor(page)).toHaveCount(0);
};

test.describe('Topic note', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('adds a note to a topic', async ({ mapEditor, page }) => {
    await addNote(mapEditor, page, 3, 'This is a test note for the topic');
    await mapEditor.expectScreenshot('note-added-to-topic');
  });

  test('removes a note', async ({ mapEditor, page }) => {
    await addNote(mapEditor, page, 3, 'This note will be deleted');
    await reopenNote(mapEditor, page);
    await noteEditor(page).fill('');
    await page.getByRole('button', { name: 'Delete' }).click();
    await mapEditor.expectScreenshot('note-removed-from-topic');
  });

  test('edits a note', async ({ mapEditor, page }) => {
    await addNote(mapEditor, page, 4, 'Initial note text');
    await reopenNote(mapEditor, page);
    await expect(noteEditor(page)).toContainText('Initial note text');
    await noteEditor(page).fill('');
    await noteEditor(page).pressSequentially('Updated note text');
    await page.getByRole('button', { name: 'Accept' }).click();
    await mapEditor.expectScreenshot('note-edited-successfully');
  });

  test('keeps the saved note', async ({ mapEditor, page }) => {
    await addNote(mapEditor, page, 5, 'This note should persist after saving');
    await reopenNote(mapEditor, page);
    await expect(noteEditor(page)).toContainText('This note should persist after saving');
    await mapEditor.expectScreenshot('note-content-persists');
  });

  test('shows the note in a tooltip on hover', async ({ mapEditor, page }) => {
    await addNote(mapEditor, page, 3, 'Tooltip note content');
    await mapEditor.host.locator('[test-id="topic-note-icon"]').first().hover();
    const tooltip = mapEditor.host.locator('#mindplot-svg-tooltip-content-note');
    await expect(tooltip).toBeVisible();
    await expect(tooltip).toContainText('Tooltip note content');
  });
});
