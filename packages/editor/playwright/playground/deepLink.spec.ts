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

import { expect, MapEditor, test } from '../fixtures';

/**
 * A link to a topic (`?node=<id>`, what Copy Link to Node copies) opens the map with that topic
 * selected and centred, its collapsed branch opened. The playground reads the parameter as the
 * webapp's editor page does.
 */

const VIEWPORT_CENTRE = { x: 500, y: 330 };

const openOnTopic = async (mapEditor: MapEditor, id: number) => {
  await mapEditor.host.page().goto(`/map-render/html/editor.html?node=${id}`);
  await mapEditor.waitUntilLoaded();
};

/** The topic is in the middle of the window, give or take the rounding of its box. */
const expectCentred = async (mapEditor: MapEditor, id: number) => {
  await expect
    .poll(async () => {
      const centre = await MapEditor.centerOf(mapEditor.topicById(id));
      return Math.max(
        Math.abs(centre.x - VIEWPORT_CENTRE.x),
        Math.abs(centre.y - VIEWPORT_CENTRE.y),
      );
    })
    .toBeLessThanOrEqual(2);
};

test.describe('Link to a topic', () => {
  // Topics in different branches, on both sides of the central topic.
  for (const [id, text] of [
    [8, 'Online'],
    [29, 'Open Source'],
    [35, 'Share for Edition'],
  ] as const) {
    test(`opens the map on "${text}", selected and centred`, async ({ mapEditor }) => {
      await openOnTopic(mapEditor, id);
      await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([id]);
      await expectCentred(mapEditor, id);
    });
  }

  test('opens the collapsed branch the topic is in', async ({ mapEditor, page }) => {
    await mapEditor.open();
    // Collapse "Collaborate" and save: the playground keeps the map in local storage.
    await mapEditor.topic('Collaborate').click();
    await page.keyboard.press('Space');
    await expect(mapEditor.topic('Embed')).toBeHidden();
    await page.keyboard.press('ControlOrMeta+s');

    await openOnTopic(mapEditor, 33);
    await expect(mapEditor.topic('Embed')).toBeVisible();
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([33]);
    await expectCentred(mapEditor, 33);
  });

  test('ignores a link to a topic the map does not have', async ({ mapEditor }) => {
    await openOnTopic(mapEditor, 9999);
    await expect(mapEditor.topic('Welcome To WiseMapping')).toBeVisible();
  });
});
