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
import { expect, test } from '../fixtures';

test.describe('Topic manager', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
    await mapEditor.topic('Mind Mapping').click();
  });

  /** Enter adds a sibling of the selected topic; typing names it; Enter closes its editor. */
  const addSibling = async (page: import('@playwright/test').Page, text: string) => {
    await page.keyboard.press('Enter');
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
  };

  test('adds a sibling with Enter', async ({ mapEditor, page }) => {
    await addSibling(page, 'Mind Mapping rocks!!');
    await expect(mapEditor.host.locator('[test-id="36"] > text > tspan')).toHaveText(
      'Mind Mapping rocks!!',
    );
    await mapEditor.expectScreenshot('editor-shortcut-edit');
  });

  test('adds children with Insert', async ({ mapEditor, page }) => {
    await page.keyboard.press('Insert');
    await page.keyboard.type('Child 1 mind Mapping rocks!!');
    await page.keyboard.press('Enter');
    await addSibling(page, 'Child 2 mind Mapping rocks!!');
    await expect(mapEditor.topic('Child 1 mind Mapping rocks!!')).toBeVisible();
    await expect(mapEditor.topic('Child 2 mind Mapping rocks!!')).toBeVisible();
    await mapEditor.topic('Child 1 mind Mapping rocks!!').click();
    // Child 2 sits right below Child 1, where its "Create sibling topic" button would cover it.
    await expect(page.getByLabel('Create sibling topic').filter({ visible: true })).toHaveCount(0);
    await mapEditor.topic('Child 2 mind Mapping rocks!!').click();
    await mapEditor.expectScreenshot('addChildNodeSortcut');
  });

  test('deletes a topic with Delete', async ({ mapEditor, page }) => {
    await addSibling(page, 'Mind Mapping rocks!!');
    await mapEditor.topicById(36).click();
    await page.keyboard.press('Delete');
    await expect(mapEditor.topicById(36)).toHaveCount(0);
    await mapEditor.expectScreenshot('deleteTopicShortcut');
  });

  test('undoes a change', async ({ mapEditor, page }) => {
    await addSibling(page, 'Mind Mapping rocks!!');
    await mapEditor.topic('Mind Mapping rocks!!').click();
    await mapEditor.undoButton.click();
    await expect(mapEditor.topic('Mind Mapping rocks!!')).toHaveCount(0);
    await mapEditor.expectScreenshot('undoChange');
  });

  test('redoes a change', async ({ mapEditor, page }) => {
    await addSibling(page, 'Mind Mapping rocks!!');
    await mapEditor.topic('Mind Mapping rocks!!').click();
    await mapEditor.undoButton.click();
    await mapEditor.redoButton.click();
    await mapEditor.topic('Mind Mapping rocks!!').click();
    await mapEditor.expectScreenshot('redoChange');
  });

  test('saves with Ctrl/Cmd+S', async ({ mapEditor, page }) => {
    await page.keyboard.press('ControlOrMeta+s');
    await mapEditor.expectScreenshot('saveChagesShortcut');
  });
});
