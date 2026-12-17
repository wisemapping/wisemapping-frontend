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

test.describe('Multiline text editor', () => {
  test('inserts a newline at the caret on Ctrl/Cmd + Enter', async ({ storybook, page }) => {
    await storybook.open('mindplot-texteditor--multiline-editor');
    await storybook.root.getByText('Border Style').dblclick();

    const editor = page.locator('#textContainer textarea');
    await expect(editor).toHaveValue('Border Style');
    await expect(editor).toBeFocused();

    // The editor opens with the text selected: collapse it to the start, then step past the "B".
    await editor.press('ArrowLeft');
    await editor.press('ArrowRight');
    await editor.press('ControlOrMeta+Enter');

    await expect(editor).toHaveValue('B\norder Style');
    await expect
      .poll(() => editor.evaluate((textarea: HTMLTextAreaElement) => textarea.selectionStart))
      .toBe(2);
    await expect(editor).toBeFocused();
  });
});
