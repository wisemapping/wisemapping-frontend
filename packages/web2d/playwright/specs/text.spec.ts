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

test.describe('Text', () => {
  test('multiline', async ({ storybook }) => {
    await storybook.open('shapes-text--multiline');
    await storybook.expectScreenshot('text-multiline');
  });

  for (const { story, lines } of [
    { story: 'empty-lines', lines: 3 },
    { story: 'trailing-newline', lines: 2 },
    { story: 'crlf', lines: 2 },
  ]) {
    test(`${story} renders ${lines} lines`, async ({ storybook }) => {
      await storybook.open(`shapes-text--${story}`);
      await expect(storybook.root.locator('text').first().locator('tspan')).toHaveCount(lines);
      await storybook.expectScreenshot(`text-${story}`);
    });
  }

  test('empty', async ({ storybook }) => {
    await storybook.open('shapes-text--empty');
    await expect(storybook.root.locator('tspan')).toHaveCount(0);
    await storybook.expectScreenshot('text-empty');
  });

  test('bold italic', async ({ storybook }) => {
    await storybook.open('shapes-text--bold-italic');
    await expect(storybook.root.locator('text').first()).toHaveAttribute('font-weight', '900');
    await storybook.expectScreenshot('text-bold-italic');
  });
});
