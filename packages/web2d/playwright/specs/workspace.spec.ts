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
import { expect, test } from '../fixtures';

/** The x and y of an svg's viewBox. */
const viewBoxOrigin = async (svg: Locator): Promise<number[]> =>
  String(await svg.getAttribute('viewBox'))
    .split(' ')
    .slice(0, 2)
    .map(Number);

test.describe('Workspace', () => {
  for (const [title, story, snapshot] of [
    ['visibility', 'visibility', 'workspace-visibility'],
    ['position', 'position', 'workspace-position'],
    ['coords size', 'coords-size', 'workspace-coord-size'],
    ['coords origin', 'coords-origin', 'workspace-coord-origin'],
  ] as const) {
    test(`renders ${title}`, async ({ storybook }) => {
      await storybook.open(`shapes-workspace--${story}`);
      await storybook.expectScreenshot(snapshot);
    });
  }

  test('fractional coords', async ({ storybook }) => {
    await storybook.open('shapes-workspace--fractional-coords');
    const svgs = storybook.root.locator('svg');
    await expect(svgs.first()).toHaveAttribute('viewBox', '-68.65 -68.65 137.3 137.3');
    await expect
      .poll(() => viewBoxOrigin(svgs.nth(1)))
      .toEqual([expect.closeTo(-57, 4), expect.closeTo(-57, 4)]);
    await storybook.expectScreenshot('workspace-fractional-coords');
  });
});
