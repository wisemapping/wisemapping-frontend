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

test.describe('HeartbeatLine', () => {
  for (const story of ['default', 'thin', 'thick', 'dashed']) {
    test(`renders ${story}`, async ({ storybook }) => {
      await storybook.open(`shapes-heartbeatline--${story}`);
      // 8 lines. The zero-length one has no path: the one drawn when only its source was set (to
      // the origin) is cleared when the ends collapse (W-STALEPATH).
      await expect(storybook.root.locator('path')).toHaveCount(8);
      await expect(storybook.root.locator('path[d]')).toHaveCount(7);
      await storybook.expectScreenshot(`heartbeatline-${story}`);
    });
  }
});
