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
import { chooseLayout, selectedText, structure, topicBox, type ScreenBox } from '../layouts';

/**
 * The timeline and the fishbone, as a user meets them: chosen in the app bar, then edited with the
 * mouse and the keyboard. The main topics hang from a spine, in turns over and under it.
 */
const map = (layout: string) => `<map name="welcome" version="tango" layout="${layout}">
  <topic central="true" text="Launch" id="1">
    <topic order="0" text="Research" id="2">
      <topic order="0" text="Interviews" id="3"><topic order="0" text="Customers" id="4"/></topic>
      <topic order="1" text="Market" id="5"/>
    </topic>
    <topic order="1" text="Design" id="6">
      <topic order="0" text="Sketches" id="7"/>
      <topic order="1" text="Prototype" id="8"/>
    </topic>
    <topic order="2" text="Build" id="9"/>
    <topic order="3" text="Release" id="10"><topic order="0" text="Press" id="11"/></topic>
  </topic>
</map>`;

const INITIAL = [
  'Launch',
  '  Research',
  '    Interviews',
  '      Customers',
  '    Market',
  '  Design',
  '    Sketches',
  '    Prototype',
  '  Build',
  '  Release',
  '    Press',
];

type SpineLayout = {
  layout: string;
  name: string;
  forward: string;
  back: string;
  /** Where the left edge of a topic is, next to the central one on the side of the spine. */
  besideCentral(central: ScreenBox, width: number): number;
  /** Where the button that collapses the branch of Design is: on the line to its children. */
  collapseButton(design: ScreenBox, indent: number): { x: number; y: number };
};

const LAYOUTS: SpineLayout[] = [
  {
    layout: 'timeline',
    name: 'Timeline',
    forward: 'ArrowRight',
    back: 'ArrowLeft',
    besideCentral: (central) => central.right + 2,
    collapseButton: ({ left, bottom }, indent) => ({
      x: left + indent / 2,
      y: bottom + 2,
    }),
  },
  {
    layout: 'fishbone',
    name: 'Fishbone',
    forward: 'ArrowLeft',
    back: 'ArrowRight',
    besideCentral: (central, width) => central.left - width - 2,
    collapseButton: ({ left, right, top }) => ({
      x: (left + right) / 2,
      y: top - 2,
    }),
  },
];

/** Takes a topic by the middle of its text and moves it, left edge and centre, to `to`. */
const drag = async (
  mapEditor: MapEditor,
  page: Page,
  text: string,
  to: { left: number; y: number },
) => {
  // Selected first: the press on a topic at the edge of the canvas scrolls it into view.
  await mapEditor.topic(text).click();
  const from = await MapEditor.centerOf(mapEditor.topic(text));
  const box = await topicBox(mapEditor, text);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + to.left - box.left, from.y + to.y - (box.top + box.bottom) / 2, {
    steps: 4,
  });
};

for (const { layout, name, forward, back, besideCentral, collapseButton } of LAYOUTS) {
  test.describe(`${name} layout`, () => {
    test('is chosen for a map, and kept after a reload', async ({ mapEditor, page }) => {
      await mapEditor.open();
      await chooseLayout(page, name);
      await page.getByRole('button', { name: /^Zoom to Fit/ }).click();
      await mapEditor.expectScreenshot(`${layout}-welcome`);

      await page.reload();
      await mapEditor.waitUntilLoaded();
      await page.getByRole('button', { name: 'Change Layout' }).click();
      await expect(page.getByRole('button', { name: new RegExp(`^${name}`) })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
    });

    test.describe('editing', () => {
      test.beforeEach(async ({ mapEditor, page }) => {
        await mapEditor.open();
        await page.evaluate((xml) => localStorage.setItem('welcome-xml', xml), map(layout));
        await page.reload();
        await mapEditor.waitUntilLoaded();
        await page.getByRole('button', { name: /^Zoom to Fit/ }).click();
        await expect.poll(() => structure(mapEditor)).toEqual(INITIAL);
      });

      test('draws the main topics over and under the spine', async ({ mapEditor }) => {
        const top = async (text: string) => (await topicBox(mapEditor, text)).top;
        const spine = await top('Launch');
        expect(await top('Research')).toBeLessThan(spine);
        expect(await top('Design')).toBeGreaterThan(spine);
        expect(await top('Build')).toBeLessThan(spine);
        await mapEditor.expectScreenshot(layout);
      });

      test('the arrow keys follow the spine, and go into a branch', async ({ mapEditor, page }) => {
        await mapEditor.topic('Launch').click();
        const walk = async (key: string, texts: string[]) => {
          for (const text of texts) {
            await page.keyboard.press(key);
            await expect.poll(() => selectedText(mapEditor)).toBe(text);
          }
        };
        await walk(forward, ['Research', 'Design', 'Build', 'Release']);
        await walk(back, ['Build', 'Design', 'Research']);
        await walk('ArrowDown', ['Interviews', 'Customers', 'Market']);
        await walk('ArrowLeft', ['Research']);
      });

      test('Enter adds the next main topic, and Tab a child', async ({ mapEditor, page }) => {
        await mapEditor.topic('Research').click();
        await page.keyboard.press('Enter');
        await page.keyboard.type('Budget');
        await page.keyboard.press('Enter');
        await expect(mapEditor.topic('Budget')).toBeVisible();
        await page.keyboard.press('Tab');
        await page.keyboard.type('Costs');
        await page.keyboard.press('Enter');
        await expect(mapEditor.topic('Costs')).toBeVisible();
        expect(await structure(mapEditor)).toEqual([
          ...INITIAL.slice(0, 5),
          '  Budget',
          '    Costs',
          ...INITIAL.slice(5),
        ]);
        await mapEditor.expectScreenshot(`${layout}-topics-added`);
      });

      test('a topic dropped between two rows goes there', async ({ mapEditor, page }) => {
        const sketches = await topicBox(mapEditor, 'Sketches');
        const prototype = await topicBox(mapEditor, 'Prototype');
        const y = (sketches.bottom + prototype.top) / 2;
        await drag(mapEditor, page, 'Build', { left: prototype.left, y });
        await mapEditor.expectScreenshot(`${layout}-drag-to-row`, { keepPointer: true });
        await page.mouse.up();
        await expect
          .poll(() => structure(mapEditor))
          .toEqual([...INITIAL.slice(0, 7), '    Build', '    Prototype', ...INITIAL.slice(9)]);
        await mapEditor.undoButton.click();
        await expect.poll(() => structure(mapEditor)).toEqual(INITIAL);
      });

      test('a topic dropped on the spine becomes a main one', async ({ mapEditor, page }) => {
        const launch = await topicBox(mapEditor, 'Launch');
        const market = await topicBox(mapEditor, 'Market');
        // Right next to the central topic: before all the others.
        const left = besideCentral(launch, market.right - market.left);
        await drag(mapEditor, page, 'Market', { left, y: (launch.top + launch.bottom) / 2 });
        await mapEditor.expectScreenshot(`${layout}-drag-to-spine`, { keepPointer: true });
        await page.mouse.up();
        await expect
          .poll(() => structure(mapEditor))
          .toEqual(['Launch', '  Market', ...INITIAL.slice(1, 4), ...INITIAL.slice(5)]);
      });

      test('a branch collapses with the button on its line', async ({ mapEditor, page }) => {
        const indent =
          (await topicBox(mapEditor, 'Customers')).left -
          (await topicBox(mapEditor, 'Interviews')).left;
        const button = collapseButton(await topicBox(mapEditor, 'Design'), indent);
        await page.mouse.click(button.x, button.y);
        await expect(mapEditor.topic('Sketches')).toBeHidden();
        await mapEditor.expectScreenshot(`${layout}-collapsed`);
      });
    });
  });
}
