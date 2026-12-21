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

test.describe('Polyline', () => {
  test('stroke', async ({ storybook }) => {
    await storybook.open('shapes-polyline--stroke');
    await storybook.expectScreenshot('polyline-stroke');
  });

  test('straight', async ({ storybook }) => {
    await storybook.open('shapes-polyline--straight');
    await storybook.expectScreenshot('polyline-straight');
  });

  test('middle straight', async ({ storybook }) => {
    await storybook.open('shapes-polyline--middle-straight');
    await storybook.expectScreenshot('polyline-middle-straight');
  });

  test('curved', async ({ storybook }) => {
    await storybook.open('shapes-polyline--curved');
    await storybook.expectScreenshot('polyline-curved');
  });

  test('middle curved', async ({ storybook }) => {
    await storybook.open('shapes-polyline--middle-curved');
    await storybook.expectScreenshot('polyline-middle-curved');
  });

  test('vertical straight', async ({ storybook }) => {
    await storybook.open('shapes-polyline--vertical-straight');
    await storybook.expectScreenshot('polyline-vertical-straight');
  });

  test('vertical middle straight', async ({ storybook }) => {
    await storybook.open('shapes-polyline--vertical-middle-straight');
    await storybook.expectScreenshot('polyline-vertical-middle-straight');
  });

  test('vertical middle curved', async ({ storybook }) => {
    await storybook.open('shapes-polyline--vertical-middle-curved');
    await storybook.expectScreenshot('polyline-vertical-middle-curved');
  });

  test('vertical curved', async ({ storybook }) => {
    await storybook.open('shapes-polyline--vertical-curved');
    await storybook.expectScreenshot('polyline-vertical-curved');
  });

  test('indented straight', async ({ storybook }) => {
    await storybook.open('shapes-polyline--indented-straight');
    await storybook.expectScreenshot('polyline-indented-straight');
  });

  test('indented middle curved', async ({ storybook }) => {
    await storybook.open('shapes-polyline--indented-middle-curved');
    await storybook.expectScreenshot('polyline-indented-middle-curved');
  });

  test('indented curved', async ({ storybook }) => {
    await storybook.open('shapes-polyline--indented-curved');
    await storybook.expectScreenshot('polyline-indented-curved');
  });
});
