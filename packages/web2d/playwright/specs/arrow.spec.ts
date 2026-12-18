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

test.describe('Arrow', () => {
  test('default', async ({ storybook }) => {
    await storybook.open('shapes-arrow--default');
    // 8 directions plus the two y = 0 arrows.
    await expect(storybook.root.locator('path')).toHaveCount(10);
    await storybook.expectScreenshot('arrow-default');
  });

  test('thick', async ({ storybook }) => {
    await storybook.open('shapes-arrow--thick');
    await expect(storybook.root.locator('path').first()).toHaveAttribute('stroke-width', '5');
    await storybook.expectScreenshot('arrow-thick');
  });

  test('dashed', async ({ storybook }) => {
    await storybook.open('shapes-arrow--dashed');
    // W-ARROWDASH: setDashed(true, 3, 3) writes "3,3" (it used to write "33").
    await expect(storybook.root.locator('path').first()).toHaveAttribute('stroke-dasharray', '3,3');
    await storybook.expectScreenshot('arrow-dashed');
  });
});
