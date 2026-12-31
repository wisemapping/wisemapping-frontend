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
import type { CDPSession, Locator, Page } from '@playwright/test';
import { expect, MapEditor, type Point, test } from '../fixtures';

/*
 * The editor on a phone and on a tablet, used only with the fingers. The touches are sent to the
 * browser (CDP), so they go through its own taps, emulated mouse events and touch actions.
 */

const PHONE = {
  viewport: { width: 390, height: 664 },
  userAgent:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
};
// An iPad says it is a Mac.
const TABLET = {
  viewport: { width: 820, height: 1106 },
  userAgent:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
};

class Fingers {
  private constructor(
    private readonly page: Page,
    private readonly session: CDPSession,
  ) {}

  static async on(page: Page): Promise<Fingers> {
    return new Fingers(page, await page.context().newCDPSession(page));
  }

  async touch(type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: Point[]): Promise<void> {
    await this.session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map(({ x, y }, id) => ({ x, y, id })),
    });
  }

  /** Moves the fingers from where they are to where they go, in steps. */
  async slide(from: Point[], to: Point[], steps = 8): Promise<void> {
    for (let step = 1; step <= steps; step += 1) {
      const at = from.map((start, index) => ({
        x: start.x + ((to[index]!.x - start.x) * step) / steps,
        y: start.y + ((to[index]!.y - start.y) * step) / steps,
      }));
      await this.touch('touchMove', ...at);
    }
  }

  async swipe(from: Point, to: Point): Promise<void> {
    await this.touch('touchStart', from);
    await this.slide([from], [to]);
    await this.touch('touchEnd');
  }

  async pinch(from: [Point, Point], to: [Point, Point]): Promise<void> {
    await this.touch('touchStart', ...from);
    await this.slide(from, to);
    await this.touch('touchEnd');
  }

  /** Rests on `from` until what is under it is picked up, and takes it to `to`. */
  async carry(from: Point, to: Point): Promise<void> {
    await this.touch('touchStart', from);
    // How long a finger rests is the gesture itself.
    // eslint-disable-next-line playwright/no-wait-for-timeout
    await this.page.waitForTimeout(550);
    await this.slide([from], [to]);
  }

  /** The Enter of a keyboard that only tells the line it adds, not a key. */
  async typeLine(): Promise<void> {
    await this.session.send('Input.dispatchKeyEvent', { type: 'char', text: '\r' });
  }

  async doubleTap({ x, y }: Point): Promise<void> {
    await this.page.touchscreen.tap(x, y);
    await this.page.touchscreen.tap(x, y);
  }
}

type NodeOfMap = { getId(): number; getText(): string; getParent(): NodeOfMap | undefined };
type TouchDesigner = {
  getMindmap(): { getRelationships(): unknown[] };
  getModel(): { getTopics(): { getModel(): NodeOfMap }[]; getZoom(): number };
};

/** The map as it is now: read only, the input stays real. */
const mapOf = (mapEditor: MapEditor) =>
  mapEditor.host.evaluate((host) => {
    const designer = (host as HTMLElement & { getDesigner(): TouchDesigner }).getDesigner();
    return {
      zoom: designer.getModel().getZoom(),
      relationships: designer.getMindmap().getRelationships().length,
      topics: designer
        .getModel()
        .getTopics()
        .map((topic) => topic.getModel())
        .map((node) => ({
          id: node.getId(),
          text: node.getText(),
          parent: node.getParent()?.getText(),
        })),
    };
  });

const parentOf = async (mapEditor: MapEditor, text: string): Promise<string | undefined> =>
  (await mapOf(mapEditor)).topics.find((topic) => topic.text === text)?.parent;

const undo = (page: Page): Locator => page.getByRole('button', { name: 'Undo', exact: true });

const centre = (locator: Locator): Promise<Point> => MapEditor.centerOf(locator);

/** Waits for the sheet to be up, and for the map to have moved so that the topic is over it. */
const sheetOpened = async (page: Page, topic: Locator): Promise<void> => {
  const sheet = page.getByTestId('bottom-sheet');
  await expect(sheet).toBeVisible();
  await expect(page.locator('.MuiDrawer-paper')).toHaveCSS('transform', 'none');
  await expect
    .poll(async () => (await centre(topic)).y < (await sheet.boundingBox())!.y)
    .toBe(true);
};

/** Opens the map with all of it on the screen. */
const openFitted = async (page: Page, mapEditor: MapEditor): Promise<void> => {
  await page.goto('/map-render/html/editor.html');
  await mapEditor.waitUntilDrawn();
  await expect(page.getByTestId('touch-topic-bar')).toBeVisible();
  const { x, y } = await mapEditor.emptyCanvasPoint();
  await page.touchscreen.tap(x, y);
  await page.getByRole('button', { name: 'Zoom to Fit' }).tap();
};

for (const [name, device] of Object.entries({ phone: PHONE, tablet: TABLET })) {
  test.describe(`Touch on a ${name}`, () => {
    test.use({ ...device, hasTouch: true, isMobile: true });

    test.beforeEach(async ({ page, mapEditor }) => {
      await openFitted(page, mapEditor);
    });

    test('has every tool within the screen', async ({ page }) => {
      const width = page.viewportSize()!.width;
      for (const bar of [page.getByRole('menubar'), page.getByRole('toolbar')]) {
        const box = (await bar.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
      await page.getByTestId('app-bar-more-button').tap();
      const menu = page.getByRole('menu');
      for (const item of ['Theme', 'Change Layout', 'Export', 'Print', 'Changes History']) {
        await expect(menu.getByRole('menuitem', { name: item, exact: true })).toBeVisible();
      }
    });

    test('adds a subtopic and types it at once', async ({ page, mapEditor }) => {
      await mapEditor.topic('Mind Mapping').tap();
      await page.getByTestId('touch-add-child').tap();
      const editor = page.locator('#textContainer textarea');
      await expect(editor).toBeFocused();
      await page.keyboard.type('From a finger');
      await page.getByRole('button', { name: 'Done' }).tap();
      await expect(editor).toHaveCount(0);
      await expect(mapEditor.topic('From a finger')).toBeVisible();
      expect(await parentOf(mapEditor, 'From a finger')).toContain('Mind Mapping');
    });

    test('adds a line to a text, and one more topic at its level', async ({ page, mapEditor }) => {
      await mapEditor.topic('Mind Mapping').tap();
      await page.getByTestId('touch-add-child').tap();
      await page.keyboard.type('One');
      await page.getByRole('button', { name: 'New line' }).tap();
      await page.keyboard.type('Two');
      await page.getByRole('button', { name: 'Done' }).tap();
      await page.getByTestId('touch-add-sibling').tap();
      await page.keyboard.type('Sibling');
      await page.getByRole('button', { name: 'Done' }).tap();
      expect(await parentOf(mapEditor, 'One\nTwo')).toContain('Mind Mapping');
      expect(await parentOf(mapEditor, 'Sibling')).toContain('Mind Mapping');
    });

    test('finishes the text with an Enter that has no key code', async ({ page, mapEditor }) => {
      await mapEditor.topic('Mind Mapping').tap();
      await page.getByTestId('touch-add-child').tap();
      await page.keyboard.type('Android');
      // As the keyboards of Android that only tell the line added.
      await (await Fingers.on(page)).typeLine();
      await expect(page.locator('#textContainer textarea')).toHaveCount(0);
      expect((await mapOf(mapEditor)).topics.map(({ text }) => text)).toContain('Android');
    });

    test('a double tap edits the text of a topic', async ({ page, mapEditor }) => {
      const fingers = await Fingers.on(page);
      await fingers.doubleTap(await centre(mapEditor.topic('Mind Mapping')));
      await expect(page.locator('#textContainer textarea')).toBeFocused();
      await page.keyboard.type('Renamed');
      await page.getByRole('button', { name: 'Done' }).tap();
      await expect(mapEditor.topic('Renamed')).toBeVisible();
    });

    test('a double tap on the background adds a topic', async ({ page, mapEditor }) => {
      const before = (await mapOf(mapEditor)).topics.length;
      const fingers = await Fingers.on(page);
      // Away from the tap that opened the map, which would be the first of the two.
      const { x, y } = await mapEditor.emptyCanvasPoint();
      await fingers.doubleTap({ x: x + 60, y });
      await expect(page.locator('#textContainer textarea')).toBeFocused();
      await page.keyboard.type('Here');
      await page.getByRole('button', { name: 'Done' }).tap();
      const { topics } = await mapOf(mapEditor);
      expect(topics).toHaveLength(before + 1);
      expect(await parentOf(mapEditor, 'Here')).toContain('Welcome To');
    });

    test('two fingers zoom around the point between them', async ({ page, mapEditor }) => {
      const fingers = await Fingers.on(page);
      const topic = mapEditor.topic('Mind Mapping');
      const middle = await centre(topic);
      const { zoom } = await mapOf(mapEditor);
      const around = (distance: number): [Point, Point] => [
        { x: middle.x - distance, y: middle.y },
        { x: middle.x + distance, y: middle.y },
      ];
      await fingers.pinch(around(40), around(80));
      expect((await mapOf(mapEditor)).zoom).toBeCloseTo(Math.max(zoom / 2, 0.3), 2);
      const after = await centre(topic);
      expect(Math.hypot(after.x - middle.x, after.y - middle.y)).toBeLessThan(3);
      expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    });

    test('a swipe pans the map, even from a topic', async ({ page, mapEditor }) => {
      const fingers = await Fingers.on(page);
      const topic = mapEditor.topic('Mind Mapping');
      const before = await centre(topic);
      await fingers.swipe(before, { x: before.x + 60, y: before.y - 80 });
      const after = await centre(topic);
      expect(after.x - before.x).toBeCloseTo(60, -1);
      expect(after.y - before.y).toBeCloseTo(-80, -1);
      await expect(undo(page)).toBeDisabled();
    });

    test('a finger that rests on a topic drags it to another', async ({ page, mapEditor }) => {
      const topics = (await mapOf(mapEditor)).topics;
      const main = topics.filter(({ parent }) => parent?.includes('Mind Mapping'));
      const moved = main[0]!;
      const target = main[2]!;
      const fingers = await Fingers.on(page);
      const to = (await mapEditor.topicById(target.id).boundingBox())!;
      const from = await centre(mapEditor.topicById(moved.id));
      const root = await centre(mapEditor.topic('Mind Mapping'));
      // Beside the target, and not so near the edge of the screen that the map pans.
      const middle = to.x + to.width / 2;
      const outwards = middle + Math.sign(middle - root.x) * (to.width / 2 + 12);
      const x = Math.min(Math.max(outwards, 44), page.viewportSize()!.width - 44);
      await fingers.carry(from, { x, y: to.y + to.height / 2 });
      await fingers.touch('touchEnd');
      await expect.poll(() => parentOf(mapEditor, moved.text)).toBe(target.text);
      await undo(page).tap();
      await expect.poll(() => parentOf(mapEditor, moved.text)).toBe(moved.parent);
    });

    test('relates two topics', async ({ page, mapEditor }) => {
      const { relationships, topics } = await mapOf(mapEditor);
      const [from, to] = topics.filter(({ parent }) => parent?.includes('Mind Mapping'));
      await mapEditor.topicById(from!.id).tap();
      await page.getByRole('button', { name: 'Add Relationship' }).tap();
      await expect(page.getByText('Tap the topic to connect it to')).toBeVisible();
      await mapEditor.topicById(to!.id).tap();
      await expect.poll(async () => (await mapOf(mapEditor)).relationships).toBe(relationships + 1);
      await expect(page.getByText('Tap the topic to connect it to')).toBeHidden();
    });

    test('gives up a relationship', async ({ page, mapEditor }) => {
      const { relationships } = await mapOf(mapEditor);
      await mapEditor.topic('Mind Mapping').tap();
      await page.getByRole('button', { name: 'Add Relationship' }).tap();
      await page.getByRole('button', { name: 'Cancel' }).tap();
      await expect(page.getByTestId('touch-topic-bar')).toBeVisible();
      expect((await mapOf(mapEditor)).relationships).toBe(relationships);
    });

    test('selects several topics and deletes them', async ({ page, mapEditor }) => {
      const { topics } = await mapOf(mapEditor);
      const [first, second] = topics.filter(
        ({ id }) => !topics.some(({ parent }) => parent === topics.find((t) => t.id === id)?.text),
      );
      await mapEditor.topicById(first!.id).tap();
      await page.getByTestId('touch-select-several').tap();
      await mapEditor.topicById(second!.id).tap();
      await expect(page.getByText('2 selected')).toBeVisible();
      await page.getByTestId('touch-delete').tap();
      await expect.poll(async () => (await mapOf(mapEditor)).topics.length).toBe(topics.length - 2);
      await page.getByRole('button', { name: 'Done' }).tap();
      await expect(page.getByText(/^\d+ selected$/)).toBeHidden();
      // One tap selects one topic again.
      await mapEditor.topic('Mind Mapping').tap();
      await expect(page.getByTestId('touch-topic-bar')).toBeVisible();
    });

    test('adds a sticky note, types it, carries it and deletes it', async ({ page, mapEditor }) => {
      const note = mapEditor.host.locator('[test-id^="sticky-note-"]');
      await page.getByRole('button', { name: 'Add Sticky Note' }).tap();
      await expect(page.locator('#textContainer textarea')).toBeFocused();
      await page.keyboard.type('Buy milk');
      await page.getByRole('button', { name: 'Done' }).tap();
      await expect(note).toContainText('Buy milk');
      await expect(page.getByTestId('touch-sticky-note-bar')).toBeVisible();
      await mapEditor.expectScreenshot(`touch-${name}-sticky-note`);

      const fingers = await Fingers.on(page);
      const from = await centre(note);
      await fingers.carry(from, { x: from.x + 40, y: from.y + 60 });
      await fingers.touch('touchEnd');
      const after = await centre(note);
      expect(after.x - from.x).toBeCloseTo(40, -1);
      expect(after.y - from.y).toBeCloseTo(60, -1);

      await fingers.doubleTap(after);
      await expect(page.locator('#textContainer textarea')).toBeFocused();
      await page.keyboard.type('Buy bread');
      await page.getByRole('button', { name: 'Done' }).tap();
      await expect(note).toContainText('Buy bread');

      await page.getByTestId('touch-delete').tap();
      await expect(note).toHaveCount(0);
      await expect(page.getByTestId('touch-map-bar')).toBeVisible();
    });

    test('copies a topic and pastes it', async ({ page, mapEditor }) => {
      const { topics } = await mapOf(mapEditor);
      const leaf = topics.find(
        ({ text, parent }) => parent && !topics.some((other) => other.parent === text),
      )!;
      await mapEditor.topicById(leaf.id).tap();
      await page.getByTestId('touch-copy').tap();
      await page.getByTestId('touch-paste').tap();
      await expect.poll(async () => (await mapOf(mapEditor)).topics.length).toBe(topics.length + 1);
    });

    test('puts a boundary around a branch', async ({ page, mapEditor }) => {
      await mapEditor.topic('Mind Mapping').tap();
      await page.getByRole('button', { name: 'Boundary' }).tap();
      const sheet = page.getByTestId('bottom-sheet');
      // Once it is open the map moves, by where the topic is then: before anything changes.
      await sheetOpened(page, mapEditor.topic('Mind Mapping'));
      await sheet.getByRole('button', { name: 'Dashed', exact: true }).tap();
      const boundary = mapEditor.host.locator('.mindplot-boundary');
      await expect(boundary).toHaveCount(1);
      await sheet.getByTitle('#cc0000').tap();
      await expect(boundary).toHaveAttribute('stroke', '#cc0000');
      await sheet.getByRole('textbox', { name: 'Boundary Text' }).tap();
      await page.keyboard.type('Group');
      await page.keyboard.press('Enter');
      await expect(mapEditor.topic('Group')).toBeVisible();
      await mapEditor.expectScreenshot(`touch-${name}-boundary-sheet`);
    });

    test('styles a topic from a sheet that leaves it in sight', async ({ page, mapEditor }) => {
      await mapEditor.topic('Mind Mapping').tap();
      await page.getByRole('button', { name: 'Style Topic & Connections' }).tap();
      await sheetOpened(page, mapEditor.topic('Mind Mapping'));
      await mapEditor.expectScreenshot(`touch-${name}-style-sheet`);
    });

    test('opens the link of a topic, from its icon, in a sheet', async ({ page, mapEditor }) => {
      const icon = mapEditor.host.locator('[test-id="topic-link-icon"]').first();
      const { x, y } = await centre(icon);
      await page.touchscreen.tap(x, y);
      const sheet = page.getByTestId('bottom-sheet');
      await expect(sheet.getByRole('textbox')).toBeVisible();
      const box = (await sheet.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      await page.keyboard.press('Escape');
      await expect(sheet).toHaveCount(0);
    });

    test('keeps the notice of the try page off the bar', async ({ page }) => {
      await page.goto('/map-render/html/showcase.html');
      // Polled: the page is still being laid out when both are first there.
      await expect
        .poll(async () => {
          const notice = (await page.getByText('This edition space showcases').boundingBox())!;
          const bar = (await page.getByRole('toolbar').boundingBox())!;
          return bar.y - (notice.y + notice.height);
        })
        .toBeGreaterThan(0);
    });

    test('edits the outline with buttons for its keys', async ({ page, mapEditor }) => {
      await page.getByTestId('touch-outline').tap();
      const rows = page.getByRole('treeitem');
      await rows.nth(1).getByRole('textbox').tap();
      await page.getByRole('button', { name: 'Add topic', exact: true }).tap();
      await page.keyboard.type('New row');
      const row = page.getByRole('treeitem', { name: 'New row' });
      await page.getByRole('button', { name: 'Move a level down' }).tap();
      await expect(row).toHaveAttribute('aria-level', '3');
      await page.getByRole('button', { name: 'Move a level up' }).tap();
      await expect(row).toHaveAttribute('aria-level', '2');
      await expect(row.getByRole('textbox')).toBeFocused();
      await page.getByTestId('touch-map').tap();
      await expect(mapEditor.topic('New row')).toBeVisible();
    });

    test('looks as it should', async ({ mapEditor }) => {
      await mapEditor.topic('Mind Mapping').tap();
      await mapEditor.expectScreenshot(`touch-${name}-topic`);
    });
  });
}
