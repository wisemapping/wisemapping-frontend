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
