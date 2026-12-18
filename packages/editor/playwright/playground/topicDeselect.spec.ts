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
import { expect, test, type DesignerHost, type MapEditor } from '../fixtures';

type Designer = {
  deselectAll(): void;
  getModel(): { filterSelectedTopics(): unknown[] };
};

/**
 * Deselects every topic while a toolbar panel is open. No user action does that (a click outside
 * the panel only closes it, and the panel keeps Ctrl/Cmd+Shift+A from the designer), so the
 * designer is asked directly: the panels must still render with no topic selected.
 */
const deselectAll = async (mapEditor: MapEditor) => {
  await mapEditor.host.evaluate((host: DesignerHost<Designer>) => host.getDesigner().deselectAll());
  await expect
    .poll(() =>
      mapEditor.host.evaluate(
        (host: DesignerHost<Designer>) =>
          host.getDesigner().getModel().filterSelectedTopics().length,
      ),
    )
    .toBe(0);
};

test.describe('Topic deselection', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topicById(3).click();
  });

  test('survives a deselect with the topic style panel open', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await page.getByRole('button', { name: 'Rectangle shape', exact: true }).first().click();
    await expect(page.getByTitle('#cc0000')).toBeVisible();
    await deselectAll(mapEditor);
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
  });

  test('reopens the topic style panel after a deselect', async ({ mapEditor, page }) => {
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await page.getByRole('button', { name: 'Rectangle shape', exact: true }).first().click();
    await deselectAll(mapEditor);
    await page.keyboard.press('Escape');
    await mapEditor.topicById(3).click();
    await mapEditor.toolbarButton('Style Topic & Connections').click();
    await page.getByTitle('#ff0000').click();
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
  });

  test('survives a deselect with the font style panel open', async ({ mapEditor }) => {
    await mapEditor.toolbarButton('Font Style').click();
    await deselectAll(mapEditor);
    await expect(mapEditor.topic('Mind Mapping')).toBeVisible();
  });
});
