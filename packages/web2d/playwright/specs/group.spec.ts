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

test.describe('Group', () => {
  test('fill', async ({ storybook }) => {
    await storybook.open('shapes-rectangle--fill');
    await storybook.expectScreenshot('group-fill');
  });

  test('container', async ({ storybook }) => {
    await storybook.open('shapes-group--container');
    await storybook.expectScreenshot('group-container');
  });

  test('event bubbling', async ({ storybook }) => {
    await storybook.open('shapes-group--event-bubbling');
    await storybook.expectScreenshot('group-size');
  });

  test('nested', async ({ storybook }) => {
    await storybook.open('shapes-group--nested');
    await storybook.expectScreenshot('group-nested');
  });

  test('coord size', async ({ storybook }) => {
    await storybook.open('shapes-group--coord-size');
    await storybook.expectScreenshot('group-coords-size');
  });

  test('coord origin', async ({ storybook }) => {
    await storybook.open('shapes-group--coord-origin');
    await storybook.expectScreenshot('group-coords-origin');
  });
});
