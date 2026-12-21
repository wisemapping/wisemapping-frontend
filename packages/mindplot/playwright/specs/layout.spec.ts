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
import { expect, test } from '../fixtures';

type Position = { x: number; y: number };

/** The positions of the central topic's children and grandchildren, read from the designer. */
const readPositions = (page: Page) =>
  page.evaluate(() => {
    type Node = { getPosition(): Position; getChildren(): Node[] };
    type Designer = { getMindmap(): { getBranches(): Node[] } };
    const designer = (window as unknown as { __mindplotStoryDesigner?: Designer })
      .__mindplotStoryDesigner;
    const central = designer?.getMindmap().getBranches()[0];
    const children = central?.getChildren() ?? [];
    return {
      children: children.map((child) => child.getPosition()),
      grandchildren: children.flatMap((child) =>
        child.getChildren().map((grandchild) => grandchild.getPosition()),
      ),
    };
  });

const finite = (position: Position): boolean =>
  Number.isFinite(position.x) && Number.isFinite(position.y);

test.describe('Layout', () => {
  test('basic suite', async ({ storybook }) => {
    // A full-page capture of a story about 44,000 px tall.
    test.slow();
    await storybook.open('mindplot-layout--basic-suite');
    await storybook.expectScreenshot('layout-suite', { timeout: 60_000 });
  });

  test('renders a full mindmap with distinct node positions', async ({ page, storybook }) => {
    await storybook.open('mindplot-layout--rendered-mindmap');
    await expect(storybook.root.getByTestId('mindmap-story-container')).toHaveAttribute(
      'data-loaded',
      'ready',
    );
    await expect(storybook.root.locator('mindplot-component svg')).toBeVisible();

    const { children, grandchildren } = await readPositions(page);

    expect(children.length, 'the central topic has children').toBeGreaterThan(1);
    expect(children.filter((position) => !finite(position))).toEqual([]);
    expect(
      new Set(children.map((position) => Math.round(position.x))).size,
      'children at distinct horizontal positions',
    ).toBeGreaterThan(1);
    expect(
      children.some((position) => position.x < 0),
      'a child on the left',
    ).toBe(true);
    expect(
      children.some((position) => position.x > 0),
      'a child on the right',
    ).toBe(true);

    expect(grandchildren.length, 'the children have children').toBeGreaterThan(0);
    expect(grandchildren.filter((position) => !finite(position))).toEqual([]);
    expect(
      new Set(grandchildren.map((position) => Math.round(position.y))).size,
      'grandchildren on several rows',
    ).toBeGreaterThan(1);
    expect(
      grandchildren.some((position) => Math.abs(position.y) > 30),
      'a grandchild far from the root vertically',
    ).toBe(true);
  });
});

test.describe('List layout', () => {
  type Box = { left: number; top: number; bottom: number };

  /** The box of each topic of the list story, by id, as the designer laid them out. */
  const readBoxes = (page: Page) =>
    page.evaluate(() => {
      type Node = {
        getId(): number;
        getPosition(): Position;
        getSize(): { width: number; height: number };
      };
      type Designer = { getModel(): { getTopics(): Node[] } };
      const designer = (window as unknown as { __mindplotStoryDesigner: Designer })
        .__mindplotStoryDesigner;
      return Object.fromEntries(
        designer
          .getModel()
          .getTopics()
          .map((topic) => {
            const { x, y } = topic.getPosition();
            const { width, height } = topic.getSize();
            return [
              topic.getId(),
              { left: x - width / 2, top: y - height / 2, bottom: y + height / 2 },
            ];
          }),
      ) as Record<number, Box>;
    });

  /** The visible topics from top to bottom, with their level. */
  const ROWS = [
    [0, 0],
    [1, 1],
    [11, 2],
    [12, 2],
    [121, 3],
    [122, 3],
    [2, 1],
    [3, 1],
    [4, 1],
    [41, 2],
  ] as const;

  test('puts a topic per row, each level indented, with real text sizes', async ({
    page,
    storybook,
  }) => {
    await storybook.open('mindplot-layout--rendered-list');
    await expect(storybook.root.getByTestId('mindmap-story-container')).toHaveAttribute(
      'data-loaded',
      'ready',
    );
    /** How deep each topic starts, and its gap to the row above. */
    const measured = async () => {
      const boxes = await readBoxes(page);
      const rows = ROWS.map(([id]) => boxes[id] ?? { left: NaN, top: NaN, bottom: NaN });
      return rows.map(({ left, top }, index) => ({
        indent: Math.round(left - (rows[0]?.left ?? NaN)),
        gap: Math.round(top - (rows[index - 1]?.bottom ?? top - 16)),
      }));
    };
    await expect.poll(measured).toEqual(ROWS.map(([, level]) => ({ indent: level * 40, gap: 16 })));
    await expect(storybook.root.getByText('Hidden')).toBeHidden();
  });

  for (const [name, args] of [
    ['curved', { lineType: 4, shape: 'line' }],
    ['elbow', { lineType: 1, shape: 'rounded rectangle' }],
    ['elbow-chamfered', { lineType: 2, shape: 'line' }],
    ['arc', { lineType: 6, shape: 'elipse' }],
    ['no-shape', { lineType: 0, shape: 'none' }],
  ] as const) {
    test(`draws its lines: ${name}`, async ({ storybook }) => {
      await storybook.open('mindplot-layout--rendered-list', args);
      await expect(storybook.root.getByTestId('mindmap-story-container')).toHaveAttribute(
        'data-loaded',
        'ready',
      );
      await storybook.expectScreenshot(`list-${name}`);
    });
  }
});
