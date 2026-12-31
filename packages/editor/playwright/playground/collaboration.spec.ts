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

import type { Page } from '@playwright/test';
import { expect, MapEditor, test, type DesignerHost } from '../fixtures';

/** The room of the page (test/playground/map-render/js/collaboration.tsx). */
type Room = {
  claims: number;
  join(name: string): void;
  free(): void;
  pointAt(personId: string, topicId: number): void;
  workOn(topicId: number, text?: string): void;
};
type RoomWindow = Window & { room: Room };

/** The central topic of the welcome map. */
const CENTRAL_TOPIC = 1;

const pointAnaAtCentralTopic = (page: Page) =>
  page.evaluate((id) => (window as unknown as RoomWindow).room.pointAt('ana', id), CENTRAL_TOPIC);

test.describe('Several people on a map', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await page.goto('/map-render/html/collaboration.html');
    await mapEditor.waitUntilLoaded();
  });

  test('shows who is there, and the cursors of the others', async ({ mapEditor, page }) => {
    const people = page.getByRole('group', { name: 'People on this map' });
    await expect(people.getByRole('button')).toHaveCount(3);
    await expect(people.getByRole('button', { name: 'Ana Diaz, Editing' })).toBeVisible();
    await expect(page.getByTestId('collaboration-notice')).toContainText('Ana Diaz is editing.');

    await pointAnaAtCentralTopic(page);
    const cursor = page.getByTestId('collaboration-cursor');
    await expect(cursor).toHaveAttribute('data-moving', 'true');
    // Still for a moment: only the avatar stays.
    await expect(cursor).toHaveAttribute('data-moving', 'false');
    await mapEditor.expectScreenshot('people-and-cursors');
  });

  test('keeps a cursor on its topic through zoom and pan', async ({ mapEditor, page }) => {
    await pointAnaAtCentralTopic(page);
    const cursor = page.getByTestId('collaboration-cursor');

    const expectOnTopic = () =>
      expect
        .poll(async () => {
          const topic = await MapEditor.centerOf(mapEditor.topicById(CENTRAL_TOPIC));
          const tip = await cursor.boundingBox();
          return tip && Math.hypot(tip.x - topic.x, tip.y - topic.y);
        })
        .toBeLessThan(6);

    await expectOnTopic();
    await page.getByRole('button', { name: 'Zoom Out' }).click();
    await page.getByRole('button', { name: 'Zoom Out' }).click();
    await expectOnTopic();

    const before = await cursor.boundingBox();
    const empty = await mapEditor.emptyCanvasPoint();
    await mapEditor.drag(empty, { x: empty.x + 80, y: empty.y + 60 });
    await expectOnTopic();
    const after = await cursor.boundingBox();
    expect(after!.x - before!.x).toBeGreaterThan(40);

    // Out of sight: a click on the avatar brings the map to it.
    await page.getByRole('button', { name: 'Ana Diaz, Editing' }).click();
    const size = page.viewportSize()!;
    await expect
      .poll(async () => Math.abs((await cursor.boundingBox())!.x - size.width / 2))
      .toBeLessThan(6);
  });

  test('shows which topic the editor works on, and the text as it is typed', async ({
    mapEditor,
    page,
  }) => {
    const workOn = (text?: string) =>
      page.evaluate(([id, typed]) => (window as unknown as RoomWindow).room.workOn(id, typed), [
        CENTRAL_TOPIC,
        text,
      ] as const);
    const topic = mapEditor.topicById(CENTRAL_TOPIC);
    const outline = page.getByTestId('collaboration-outline');
    const original = await topic.textContent();

    const expectAroundTopic = () =>
      expect
        .poll(async () => {
          const centre = await MapEditor.centerOf(topic);
          const box = await outline.boundingBox();
          return (
            box && Math.hypot(box.x + box.width / 2 - centre.x, box.y + box.height / 2 - centre.y)
          );
        })
        .toBeLessThan(6);

    await workOn();
    await expectAroundTopic();
    await page.getByRole('button', { name: 'Zoom Out' }).click();
    await expectAroundTopic();

    await workOn('A text that is being typed');
    await expect(topic).toContainText('A text that is being typed');
    await expect(outline).toHaveText('Ana Diaz');
    await expectAroundTopic();
    await mapEditor.expectScreenshot('topic-being-typed');

    // Given up: the text is back.
    await workOn();
    await expect(topic).toHaveText(original ?? '');
    await expect(outline).toHaveText('');
  });

  test('draws the boundary that somebody else adds', async ({ mapEditor }) => {
    // As the API tells it: the action of the one who edits, for "Mind Mapping".
    await mapEditor.host.evaluate(
      (host: DesignerHost<{ acceptActions(actions: unknown[]): Promise<void> }>) =>
        host.getDesigner().acceptActions([
          {
            seq: 1,
            action: {
              type: 'changeBoundaryToTopic',
              part:
                '<map name="part" version="tango">' +
                '<topic id="0" central="true"/><topic id="6" position="0,0" boundary="dashed" boundaryColor="#cc0000"/></map>',
              style: [],
              changed: [[6, ['boundaryStyle', 'boundaryColor']]],
              features: [],
              added: [],
              removed: [],
              children: [],
              floating: [],
              collapsed: [],
              relationships: { removed: [], changed: [], added: 0 },
            },
          },
        ]),
    );
    const boundary = mapEditor.host.locator('.mindplot-boundary');
    await expect(boundary).toHaveCount(1);
    await expect(boundary).toHaveAttribute('stroke', '#cc0000');
    await expect(boundary).toHaveAttribute('stroke-dasharray');
  });

  test('tells who joins, and offers to edit once the map is free', async ({ page }) => {
    await page.evaluate(() => (window as unknown as RoomWindow).room.join('Dan'));
    await expect(page.getByTestId('collaboration-announcement')).toHaveText('Dan joined');
    await expect(page.getByTestId('collaboration-announcement')).toHaveCount(0);

    await page.evaluate(() => (window as unknown as RoomWindow).room.free());
    const notice = page.getByTestId('collaboration-notice');
    await expect(notice).toContainText('Nobody is editing');
    await notice.getByRole('button', { name: 'Start editing' }).click();
    expect(await page.evaluate(() => (window as unknown as RoomWindow).room.claims)).toBe(1);
  });
});
