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
import { expect, MapEditor, test } from '../fixtures';

/** The room of the page (test/playground/map-render/js/collaboration.tsx). */
type Room = {
  claims: number;
  join(name: string): void;
  free(): void;
  pointAt(personId: string, topicId: number): void;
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
