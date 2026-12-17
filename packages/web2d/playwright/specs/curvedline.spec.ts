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
import { test } from '../fixtures';

test.describe('CurvedLine', () => {
  test('width', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--width');
    await storybook.expectScreenshot('curvedline-width');
  });

  test('stroke', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--stroke');
    await storybook.expectScreenshot('curvedline-stroke');
  });

  test('middle curved', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--fill');
    await storybook.expectScreenshot('curvedline-fill');
  });

  test('vertical', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--vertical');
    await storybook.expectScreenshot('curvedline-vertical');
  });

  test('near vertical', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--near-vertical');
    await storybook.expectScreenshot('curvedline-near-vertical');
  });

  test('vertical thin', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--vertical-thin');
    await storybook.expectScreenshot('curvedline-vertical-thin');
  });

  test('default control points', async ({ storybook }) => {
    await storybook.open('shapes-curvedline--default-control-points');
    await storybook.expectScreenshot('curvedline-default-control-points');
  });
});
