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
import type { Locator, Page } from '@playwright/test';
import { expect, test, type MapEditor } from '../fixtures';

/**
 * The outline's toolbar: the map's tools for a topic (style, font, icons, image, note, link),
 * floating over the outline, acting on the topic of the row typed. Each test makes a change
 * from a row and checks it on the row and on the map behind the outline.
 */

const outline = (page: Page) => page.getByRole('tree', { name: 'Outline of the map' });
const row = (page: Page, text: string) =>
  outline(page).getByRole('treeitem', { name: text, exact: true });
const field = (page: Page, text: string) => row(page, text).getByRole('textbox');

/** Puts the caret in the row: its topic becomes the one the toolbar acts on. */
const onRow = async (page: Page, text: string): Promise<Locator> => {
  const target = field(page, text);
  await target.click();
  return target;
};

type MapTopic = {
  getModel(): {
    getText(): string | undefined;
    getFontWeight(): string | undefined;
    getFontStyle(): string | undefined;
    getFeatures(): { getType(): string }[];
  };
};
type ToolbarDesigner = {
  getModel(): { getTopics(): MapTopic[]; filterSelectedTopics(): MapTopic[] };
};

/** The topic with `text` on the map: its font and the kinds of feature it holds. */
const onMap = (mapEditor: MapEditor, text: string) =>
  mapEditor.host.evaluate(
    (host: HTMLElement & { getDesigner(): ToolbarDesigner }, wanted: string) => {
      const topic = host
        .getDesigner()
        .getModel()
        .getTopics()
        .find((candidate) => candidate.getModel().getText() === wanted);
      const model = topic?.getModel();
      return {
        fontWeight: model?.getFontWeight(),
        fontStyle: model?.getFontStyle(),
        features: model?.getFeatures().map((feature) => feature.getType()) ?? [],
      };
    },
    text,
  );

const selectedOnMap = (mapEditor: MapEditor) =>
  mapEditor.host.evaluate((host: HTMLElement & { getDesigner(): ToolbarDesigner }) =>
    host
      .getDesigner()
      .getModel()
      .filterSelectedTopics()
      .map((topic) => topic.getModel().getText()),
  );

test.describe('Outline toolbar', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    await page.getByRole('button', { name: 'Outline' }).click();
    await expect(outline(page)).toBeVisible();
  });

  test("offers the topic's tools, not relationships or the background", async ({
    mapEditor,
    page,
  }) => {
    for (const tool of [
      'Style Topic & Connections',
      'Font Style',
      'Add Icon',
      'Add Topic Image',
      'Add Note',
      'Add Link',
    ] as const) {
      await expect(mapEditor.toolbarButton(tool)).toBeEnabled();
    }
    await expect(mapEditor.toolbarButton('Add Relationship')).toHaveCount(0);
    await expect(mapEditor.toolbarButton('Relationship Style')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Background' })).toHaveCount(0);
  });

  test('acts on the topic of the row typed', async ({ mapEditor, page }) => {
    await onRow(page, 'Styles');
    await expect.poll(() => selectedOnMap(mapEditor)).toEqual(['Styles']);
    await page.keyboard.press('ArrowDown');
    await expect.poll(() => selectedOnMap(mapEditor)).toEqual(['Fonts']);
  });

  test('makes a topic bold and italic, on its row and on the map', async ({ mapEditor, page }) => {
    const target = await onRow(page, 'Fonts');
    await mapEditor.toolbarButton('Font Style').click();
    await page.getByRole('button', { name: /Bold/ }).first().click();
    await page
      .getByRole('button', { name: /Italic/ })
      .first()
      .click();
    await page.keyboard.press('Escape');

    await expect(target).toHaveCSS('font-weight', '600');
    await expect(target).toHaveCSS('font-style', 'italic');
    await expect
      .poll(() => onMap(mapEditor, 'Fonts'))
      .toMatchObject({ fontWeight: 'bold', fontStyle: 'italic' });
  });

  test('adds an icon to a topic, shown on its row', async ({ mapEditor, page }) => {
    await onRow(page, 'Fonts');
    await mapEditor.toolbarButton('Add Icon').click();
    const emoji = page.locator('button.epr-emoji').filter({ visible: true }).first();
    await emoji.click();

    await expect.poll(async () => (await onMap(mapEditor, 'Fonts')).features).toEqual(['eicon']);
    await page.keyboard.press('Escape');
    await expect(
      row(page, 'Fonts')
        .locator('span')
        .filter({ hasText: /\p{Emoji}/u }),
    ).toHaveCount(1);
  });

  test('adds a note and a link to a topic, marked on its row', async ({ mapEditor, page }) => {
    await onRow(page, 'Fonts');
    await mapEditor.toolbarButton('Add Note').click();
    await page.locator('[contenteditable="true"]').first().pressSequentially('From the outline');
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(row(page, 'Fonts').getByLabel('Has a note')).toBeVisible();

    await mapEditor.toolbarButton('Add Link').click();
    await page.locator('input[type="url"]').fill('https://www.wisemapping.com');
    await page.getByRole('button', { name: 'Accept' }).click();
    await expect(row(page, 'Fonts').getByLabel('Has a link')).toBeVisible();

    await expect
      .poll(async () => (await onMap(mapEditor, 'Fonts')).features.sort())
      .toEqual(['link', 'note']);
  });

  test('keeps the changes on the map when it goes back to it', async ({ mapEditor, page }) => {
    await onRow(page, 'Fonts');
    await mapEditor.toolbarButton('Font Style').click();
    await page.getByRole('button', { name: /Bold/ }).first().click();
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Mind Map' }).click();
    await expect(outline(page)).toHaveCount(0);
    // The canvas draws a bold topic's text at weight 900 (as the font panel's spec checks).
    await expect(mapEditor.host.locator('text').filter({ hasText: /^Fonts$/ })).toHaveAttribute(
      'font-weight',
      '900',
    );
    // The map's own toolbar is back, with the tools the outline leaves out.
    await expect(mapEditor.toolbarButton('Add Relationship')).toBeVisible();
  });
});
