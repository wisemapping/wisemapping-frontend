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
import { expect, MapEditor, test, type DesignerHost, type Point } from '../fixtures';

/**
 * The list layout, as a user meets it: chosen in the app bar, then edited with the mouse and the
 * keyboard. A topic per row, each branch indented under its topic.
 */
const MAP = `<map name="welcome" version="tango" layout="list">
  <topic central="true" text="Trip" id="1">
    <topic order="0" text="Before" id="2">
      <topic order="0" text="Tickets" id="3"/>
      <topic order="1" text="Luggage" id="4">
        <topic order="0" text="Clothes" id="5"/>
        <topic order="1" text="Camera" id="6"/>
      </topic>
    </topic>
    <topic order="1" text="There" id="7"/>
    <topic order="2" text="Back home" id="8"/>
  </topic>
</map>`;

type Position = { x: number; y: number };
type TopicNode = {
  getText(): string;
  getOrder(): number | undefined;
  getChildren(): TopicNode[];
  getPosition(): Position;
  getSize(): { width: number; height: number };
};
type Designer = {
  getModel(): {
    getCentralTopic(): TopicNode;
    getTopics(): TopicNode[];
    filterSelectedTopics(): TopicNode[];
  };
};

/** The map as an indented text, a line per topic: what the model holds. */
const structure = (mapEditor: MapEditor): Promise<string[]> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) => {
    const lines = (topic: TopicNode, level: number): string[] => [
      `${'  '.repeat(level)}${topic.getText()}`,
      ...[...topic.getChildren()]
        .sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0))
        .flatMap((child) => lines(child, level + 1)),
    ];
    return lines(host.getDesigner().getModel().getCentralTopic(), 0);
  });

const INITIAL = [
  'Trip',
  '  Before',
  '    Tickets',
  '    Luggage',
  '      Clothes',
  '      Camera',
  '  There',
  '  Back home',
];

const selectedText = (mapEditor: MapEditor): Promise<string | undefined> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>) =>
    host.getDesigner().getModel().filterSelectedTopics()[0]?.getText(),
  );

type ScreenBox = { left: number; right: number; top: number; bottom: number };

/** The box of a topic on screen, as the layout placed it (with the shape it may not draw). */
const topicBox = (mapEditor: MapEditor, text: string): Promise<ScreenBox> =>
  mapEditor.host.evaluate((host: DesignerHost<Designer>, wanted) => {
    const topic = host
      .getDesigner()
      .getModel()
      .getTopics()
      .find((candidate) => candidate.getText() === wanted)!;
    const { x, y } = topic.getPosition();
    const { width, height } = topic.getSize();
    const toScreen = host.shadowRoot!.querySelector('svg')!.getScreenCTM()!;
    const corner = (dx: number, dy: number) =>
      new DOMPoint(x + (dx * width) / 2, y + (dy * height) / 2).matrixTransform(toScreen);
    const [topLeft, bottomRight] = [corner(-1, -1), corner(1, 1)];
    return { left: topLeft.x, right: bottomRight.x, top: topLeft.y, bottom: bottomRight.y };
  }, text);

/** The topics on screen, from top to bottom. */
const rowsOnScreen = async (mapEditor: MapEditor, texts: string[]): Promise<string[]> => {
  const rows = await Promise.all(
    texts.map(async (text) => ({ text, top: (await topicBox(mapEditor, text)).top })),
  );
  return rows.sort((a, b) => a.top - b.top).map(({ text }) => text);
};

const openList = async (mapEditor: MapEditor, page: Page) => {
  await mapEditor.open();
  await page.evaluate((xml) => localStorage.setItem('welcome-xml', xml), MAP);
  await page.reload();
  await mapEditor.waitUntilLoaded();
  await page.getByRole('button', { name: /^Zoom to Fit/ }).click();
  await expect.poll(() => structure(mapEditor)).toEqual(INITIAL);
};

const chooseLayout = async (page: Page, name: 'Mindmap' | 'Tree' | 'List') => {
  const dialog = page.getByRole('dialog', { name: 'Choose Layout' });
  await page.getByRole('button', { name: 'Change Layout' }).click();
  await dialog.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await expect(dialog).toBeHidden();
};

const zoomToFit = (page: Page) => page.getByRole('button', { name: /^Zoom to Fit/ }).click();

test.describe('List layout, chosen for a map', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('draws the map as a list, and keeps it after a reload', async ({ mapEditor, page }) => {
    await chooseLayout(page, 'List');
    await mapEditor.expectScreenshot('list');
    await zoomToFit(page);
    await mapEditor.expectScreenshot('list-whole-map');

    await page.reload();
    await mapEditor.waitUntilLoaded();
    await page.getByRole('button', { name: 'Change Layout' }).click();
    await expect(page.getByRole('button', { name: /^List/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('gives the mind map back as it was', async ({ mapEditor, page }) => {
    const positions = () =>
      mapEditor.host.evaluate((host: DesignerHost<Designer>) =>
        host
          .getDesigner()
          .getModel()
          .getTopics()
          .map((topic) => ({ text: topic.getText(), ...topic.getPosition() }))
          .sort((a, b) => a.text.localeCompare(b.text)),
      );
    const before = await structure(mapEditor);
    // The mind map lays itself out again on the way, so it is compared with itself saved.
    await chooseLayout(page, 'List');
    await chooseLayout(page, 'Mindmap');
    const first = await positions();
    expect((await structure(mapEditor)).sort()).toEqual(before.sort());

    await chooseLayout(page, 'List');
    await chooseLayout(page, 'Mindmap');
    expect(await positions()).toEqual(first);
  });

  test('comes and goes from a tree with the topics in the same order', async ({
    mapEditor,
    page,
  }) => {
    await chooseLayout(page, 'Tree');
    const tree = await structure(mapEditor);
    await chooseLayout(page, 'List');
    expect(await structure(mapEditor)).toEqual(tree);
    await chooseLayout(page, 'Tree');
    expect(await structure(mapEditor)).toEqual(tree);
  });
});

test.describe('List layout, editing', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await openList(mapEditor, page);
  });

  test('has a topic per row, each level further in', async ({ mapEditor }) => {
    const texts = INITIAL.map((line) => line.trim());
    expect(await rowsOnScreen(mapEditor, texts)).toEqual(texts);
    const left = async (text: string) => (await topicBox(mapEditor, text)).left;
    expect(await left('Before')).toBeGreaterThan(await left('Trip'));
    expect(await left('There')).toBeCloseTo(await left('Before'), 0);
    expect(await left('Tickets')).toBeGreaterThan(await left('Before'));
    expect(await left('Clothes')).toBeGreaterThan(await left('Luggage'));
  });

  test('the arrow keys walk the rows, the levels and the branches', async ({ mapEditor, page }) => {
    await mapEditor.topic('Trip').click();
    const walk = async (key: string, texts: string[]) => {
      for (const text of texts) {
        await page.keyboard.press(key);
        await expect.poll(() => selectedText(mapEditor)).toBe(text);
      }
    };
    await walk(
      'ArrowDown',
      INITIAL.slice(1).map((line) => line.trim()),
    );
    await walk('ArrowUp', ['There', 'Camera', 'Clothes']);
    await walk('ArrowLeft', ['Luggage', 'Before', 'Trip']);
    await walk('ArrowRight', ['Before', 'Tickets']);
  });

  test('Enter adds a row at the same level, and Tab one further in', async ({
    mapEditor,
    page,
  }) => {
    await mapEditor.topic('Before').click();
    await page.keyboard.press('Enter');
    await page.keyboard.type('On the way');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('On the way')).toBeVisible();
    await mapEditor.topic('There').click();
    await page.keyboard.press('Tab');
    await page.keyboard.type('Museum');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Museum')).toBeVisible();

    expect(await structure(mapEditor)).toEqual([
      ...INITIAL.slice(0, 6),
      '  On the way',
      '  There',
      '    Museum',
      '  Back home',
    ]);
    await mapEditor.expectScreenshot('list-topics-added');
  });

  test('the button beside a topic adds a child, also when it has some; the one below a sibling', async ({
    mapEditor,
    page,
  }) => {
    const child = page.getByLabel('Create child topic').filter({ visible: true });
    const sibling = page.getByLabel('Create sibling topic').filter({ visible: true });

    await mapEditor.topic('Before').click();
    await expect(child).toBeVisible();
    // The next row is where the other one would be.
    await expect(sibling).toHaveCount(0);
    await child.click();
    await page.keyboard.type('Visa');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Visa')).toBeVisible();

    await mapEditor.topic('Back home').click();
    await sibling.click();
    await page.keyboard.type('Photos');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Photos')).toBeVisible();

    expect(await structure(mapEditor)).toEqual([
      ...INITIAL.slice(0, 6),
      '    Visa',
      ...INITIAL.slice(6),
      '  Photos',
    ]);
  });

  test('a branch collapses into its row with its button, and opens again', async ({
    mapEditor,
    page,
  }) => {
    const { left, bottom } = await topicBox(mapEditor, 'Luggage');
    const gap = async () =>
      (await topicBox(mapEditor, 'There')).top - (await topicBox(mapEditor, 'Luggage')).bottom;
    const rowGap =
      (await topicBox(mapEditor, 'Camera')).top - (await topicBox(mapEditor, 'Clothes')).bottom;
    const open = await gap();

    // The button is where the lines to the children come out, half an indent in.
    const indent = (await topicBox(mapEditor, 'Clothes')).left - left;
    const button = { x: left + indent / 2, y: bottom + 2 };
    await page.mouse.click(button.x, button.y);
    await expect(mapEditor.topic('Clothes')).toBeHidden();
    await expect.poll(gap).toBeCloseTo(rowGap, 0);
    await mapEditor.expectScreenshot('list-collapsed');

    await page.mouse.click(button.x, button.y);
    await expect(mapEditor.topic('Clothes')).toBeVisible();
    await expect.poll(gap).toBeCloseTo(open, 0);
  });

  test('Alt+Shift+Arrows move a topic among the rows and the levels', async ({
    mapEditor,
    page,
  }) => {
    await mapEditor.topic('Luggage').click();
    await page.keyboard.press('Alt+Shift+ArrowUp');
    await expect
      .poll(() => structure(mapEditor))
      .toEqual([
        'Trip',
        '  Before',
        '    Luggage',
        '      Clothes',
        '      Camera',
        '    Tickets',
        ...INITIAL.slice(6),
      ]);
    await page.keyboard.press('Alt+Shift+ArrowLeft');
    await expect
      .poll(() => structure(mapEditor))
      .toEqual([
        'Trip',
        '  Before',
        '    Tickets',
        '  Luggage',
        '    Clothes',
        '    Camera',
        ...INITIAL.slice(6),
      ]);
  });

  test('the outline shows the same rows', async ({ mapEditor, page }) => {
    await page.getByRole('button', { name: 'Outline' }).click();
    const rows = page.getByRole('tree', { name: 'Outline of the map' }).getByRole('treeitem');
    await expect(rows).toHaveCount(INITIAL.length);
    const labels = await rows.evaluateAll((items) =>
      items.map(
        (item) =>
          '  '.repeat(Number(item.getAttribute('aria-level')) - 1) +
          (item.getAttribute('aria-label') ?? ''),
      ),
    );
    expect(labels).toEqual(await structure(mapEditor));
  });
});

/*
 * The height of the topic dragged says between which rows it is dropped, and its left edge how
 * deep: under a row, `levels` further in than it (0 for a sibling, -1 for one level out).
 */
test.describe('List layout, dragging', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await openList(mapEditor, page);
  });

  /** Takes a topic by the middle of its text and moves it there; the button stays down. */
  const dragUnder = async (
    mapEditor: MapEditor,
    page: Page,
    text: string,
    row: string,
    levels: number,
  ) => {
    // Selected first: the press on a topic at the edge of the canvas scrolls it into view.
    await mapEditor.topic(text).click();
    const from: Point = await MapEditor.centerOf(mapEditor.topic(text));
    const dragged = await topicBox(mapEditor, text);
    const above = await topicBox(mapEditor, row);
    const indent =
      (await topicBox(mapEditor, 'Before')).left - (await topicBox(mapEditor, 'Trip')).left;
    const to = {
      x: from.x + above.left + levels * indent - dragged.left,
      y: from.y + above.bottom + 5 - (dragged.top + dragged.bottom) / 2,
    };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 4 });
  };

  test('shows the row and the level it would take, and takes them', async ({ mapEditor, page }) => {
    await dragUnder(mapEditor, page, 'Back home', 'Tickets', 1);
    await mapEditor.expectScreenshot('list-drag-to-child', { keepPointer: true });
    await page.mouse.up();
    await expect
      .poll(() => structure(mapEditor))
      .toEqual([
        'Trip',
        '  Before',
        '    Tickets',
        '      Back home',
        '    Luggage',
        '      Clothes',
        '      Camera',
        '  There',
      ]);
    await mapEditor.expectScreenshot('list-dropped-as-child');

    await mapEditor.undoButton.click();
    await expect.poll(() => structure(mapEditor)).toEqual(INITIAL);
  });

  for (const [name, levels, dropped] of [
    ['in, as a child of the row above', 1, '        Back home'],
    ['level, as its sibling', 0, '      Back home'],
    ['one level out', -1, '    Back home'],
    ['two levels out', -2, '  Back home'],
  ] as const) {
    test(`under the end of a branch, goes ${name}`, async ({ mapEditor, page }) => {
      await dragUnder(mapEditor, page, 'Back home', 'Camera', levels);
      await page.mouse.up();
      await expect
        .poll(() => structure(mapEditor))
        .toEqual([...INITIAL.slice(0, 6), dropped, '  There']);
    });
  }

  test('moves a whole branch, under another topic', async ({ mapEditor, page }) => {
    await dragUnder(mapEditor, page, 'Luggage', 'There', 1);
    await page.mouse.up();
    await expect
      .poll(() => structure(mapEditor))
      .toEqual([
        'Trip',
        '  Before',
        '    Tickets',
        '  There',
        '    Luggage',
        '      Clothes',
        '      Camera',
        '  Back home',
      ]);
  });

  test('Escape leaves the list as it was', async ({ mapEditor, page }) => {
    await dragUnder(mapEditor, page, 'There', 'Tickets', 1);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    expect(await structure(mapEditor)).toEqual(INITIAL);
    await expect(mapEditor.undoButton).toBeDisabled();
  });

  test('far from the rows the topic is left floating', async ({ mapEditor, page }) => {
    await dragUnder(mapEditor, page, 'There', 'Trip', 10);
    await page.mouse.up();
    await expect
      .poll(() => structure(mapEditor))
      .toEqual(INITIAL.filter((line) => line !== '  There'));
    await expect(mapEditor.topic('There')).toBeVisible();
  });

  // The change used to reload the page: the list is edited here as it was redrawn in place.
  test('works in a map just changed from a tree', async ({ mapEditor, page }) => {
    await chooseLayout(page, 'Tree');
    await chooseLayout(page, 'List');
    await zoomToFit(page);

    await dragUnder(mapEditor, page, 'Luggage', 'There', 1);
    await page.mouse.up();
    const moved = [
      ...INITIAL.slice(0, 3),
      '  There',
      '    Luggage',
      '      Clothes',
      '      Camera',
      '  Back home',
    ];
    await expect.poll(() => structure(mapEditor)).toEqual(moved);

    // Back through the drag and both changes of the layout.
    for (let step = 0; step < 3; step += 1) {
      await mapEditor.undoButton.click();
    }
    await expect(mapEditor.undoButton).toBeDisabled();
    expect(await structure(mapEditor)).toEqual(INITIAL);
  });
});
