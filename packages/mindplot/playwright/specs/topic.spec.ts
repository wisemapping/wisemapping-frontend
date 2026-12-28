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

test.describe('Topic', () => {
  for (const [title, story, snapshot] of [
    ['border', 'border-style', 'topic-border'],
    ['font style', 'font-style', 'topic-style'],
    ['background color', 'background-color', 'topic-color'],
    ['note feature', 'note-feature', 'topic-note'],
    ['link feature', 'link-feature', 'topic-link-feature'],
    ['map link feature', 'map-link-feature', 'topic-map-link-feature'],
    ['line shape', 'shape-line', 'topic-shape-line'],
    ['ellipse shape', 'shape-ellipse', 'topic-shape-ellipse'],
    ['no shape', 'shape-none', 'topic-shape-none'],
  ] as const) {
    test(`renders ${title}`, async ({ storybook }) => {
      await storybook.open(`mindplot-topic--${story}`);
      await storybook.expectScreenshot(snapshot);
    });
  }

  test('renders icon feature', async ({ storybook }) => {
    await storybook.open('mindplot-topic--icon-feature');
    // An icon that does not load fails the console check: Chrome logs the 404. Its href must be
    // inlined (data:) or absolute, never relative to the module that drew it.
    const hrefs = await storybook.root
      .locator('image')
      .evaluateAll((images) =>
        images.map((image) => image.getAttribute('href') ?? image.getAttribute('xlink:href')),
      );
    expect(hrefs.filter((href) => !href || href.startsWith('../../assets/icons/'))).toEqual([]);
    await storybook.expectScreenshot('topic-icon-feature');
  });
});
