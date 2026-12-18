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
import { expect, test, type MapEditor } from '../fixtures';

/**
 * The outline on a map whose topics carry styles, icons, a link, a note, an image and a
 * relationship: what each edit leaves in the saved map, and when the text typed is saved.
 * The playground saves the map in localStorage (`welcome-xml`), read back here.
 */

const MAP = `<map name="welcome" version="tango">
  <topic central="true" text="Plan" id="1">
    <topic position="200,-60" order="0" text="Styled" id="2" fontStyle="Verdana;14;#c00000;bold;italic;" bgColor="#ffe599" brColor="#7f6000" shape="rounded rectangle" connStyle="2" connColor="#38761d">
      <eicon id="😃"/>
      <link url="https://www.wisemapping.com"/>
      <note text="A%20note"/>
      <topic position="320,-60" order="0" text="Child of styled" id="3" fontStyle=";;#0000ff;;;" shape="elipse"/>
    </topic>
    <topic position="200,40" order="2" text="Second" id="6" fontStyle=";;#00aa00;bold;;"/>
    <topic position="200,100" order="4" id="7" imageEmoji="🚀"/>
    <topic position="-200,0" order="1" text="Plain" id="4">
      <topic position="-300,0" order="0" text="Leaf" id="5"/>
    </topic>
  </topic>
  <relationship srcTopicId="3" destTopicId="5" lineType="3" endArrow="true" startArrow="false"/>
</map>`;

const STYLED = {
  fontStyle: 'Verdana;14;#c00000;bold;italic;',
  bgColor: '#ffe599',
  brColor: '#7f6000',
  shape: 'rounded rectangle',
  connStyle: '2',
  connColor: '#38761d',
};
const STYLED_FEATURES = ['eicon:😃', 'link:https://www.wisemapping.com', 'note:A note'];

const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const LINE_END = process.platform === 'darwin' ? 'Meta+ArrowRight' : 'End';

const outline = (page: Page) => page.getByRole('tree', { name: 'Outline of the map' });
const row = (page: Page, text: string) =>
  outline(page).getByRole('treeitem', { name: text, exact: true });
const field = (page: Page, text: string) => row(page, text).getByRole('textbox');

type SavedTopic = {
  parent: string | undefined;
  attributes: Record<string, string>;
  features: string[];
};
type SavedMap = { topics: Record<string, SavedTopic>; relationships: string[] };

/**
 * The map saved, by topic text (`#id` for a topic with none): its parent, its attributes but
 * the layout ones, and its icons, link and note.
 */
const saved = (page: Page): Promise<SavedMap | undefined> =>
  page.evaluate(() => {
    const xml = localStorage.getItem('welcome-xml');
    if (!xml) {
      return undefined;
    }
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const textOf = (topic: Element) =>
      topic.getAttribute('text') ??
      topic.querySelector(':scope > text')?.textContent ??
      `#${topic.getAttribute('id')}`;
    const topics: Record<string, SavedTopic> = {};
    doc.querySelectorAll('topic').forEach((topic) => {
      const attributes: Record<string, string> = {};
      Array.from(topic.attributes)
        .filter((attribute) => !['position', 'order', 'id', 'text'].includes(attribute.name))
        .forEach((attribute) => {
          attributes[attribute.name] = attribute.value;
        });
      const parent = topic.parentElement;
      topics[textOf(topic)] = {
        parent: parent?.tagName === 'topic' ? textOf(parent) : undefined,
        attributes,
        features: Array.from(topic.children)
          .filter((child) => !['topic', 'text'].includes(child.tagName))
          .map(
            (child) =>
              `${child.tagName}:${child.getAttribute('id') ?? child.getAttribute('url') ?? child.getAttribute('text') ?? child.textContent?.trim()}`,
          ),
      };
    });
    const relationships = Array.from(doc.querySelectorAll('relationship')).map(
      (relationship) =>
        `${relationship.getAttribute('srcTopicId')}->${relationship.getAttribute('destTopicId')}`,
    );
    return { topics, relationships };
  });

const savedTexts = async (page: Page) => Object.keys((await saved(page))?.topics ?? {});

/** Opens the editor on MAP, in the outline. */
const openOutline = async (page: Page, mapEditor: MapEditor) => {
  await mapEditor.open();
  await page.evaluate((xml) => localStorage.setItem('welcome-xml', xml), MAP);
  await page.reload();
  await mapEditor.waitUntilLoaded();
  await page.getByRole('button', { name: 'Outline' }).click();
  await expect(row(page, 'Styled')).toBeVisible();
};

const typeAtEnd = async (page: Page, text: string, typed: string) => {
  await field(page, text).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(typed);
};

test.describe('Outline, on topics with styles', () => {
  test('renaming keeps the style, icons, link, note, children and relationship', async ({
    page,
    mapEditor,
  }) => {
    await openOutline(page, mapEditor);

    await typeAtEnd(page, 'Styled', ' renamed');
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedTexts(page)).toContain('Styled renamed');
    const map = await saved(page);
    expect(map?.topics['Styled renamed']).toEqual({
      parent: 'Plan',
      attributes: STYLED,
      features: STYLED_FEATURES,
    });
    expect(map?.topics['Child of styled']?.parent).toBe('Styled renamed');
    expect(map?.relationships).toEqual(['3->5']);
  });

  test('indenting, outdenting and moving keep the styles and the relationship', async ({
    page,
    mapEditor,
  }) => {
    await openOutline(page, mapEditor);

    await field(page, 'Second').click();
    await page.keyboard.press('Tab');
    await expect(row(page, 'Second')).toHaveAttribute('aria-level', '3');
    await field(page, 'Child of styled').click();
    await page.keyboard.press('Shift+Tab');
    await expect(row(page, 'Child of styled')).toHaveAttribute('aria-level', '2');
    await field(page, 'Styled').click();
    await page.keyboard.press(`${MOD}+ArrowDown`);
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(async () => (await saved(page))?.topics['Second']?.parent).toBe('Styled');
    const map = await saved(page);
    expect(map?.topics['Styled']).toEqual({
      parent: 'Plan',
      attributes: STYLED,
      features: STYLED_FEATURES,
    });
    expect(map?.topics['Second']?.attributes).toEqual({ fontStyle: ';;#00aa00;bold;;' });
    expect(map?.topics['Child of styled']).toEqual({
      parent: 'Plan',
      attributes: { fontStyle: ';;#0000ff;;;', shape: 'elipse' },
      features: [],
    });
    expect(map?.relationships).toEqual(['3->5']);
  });

  test('a topic added after a styled one takes no style, as with Enter on the map', async ({
    page,
    mapEditor,
  }) => {
    await openOutline(page, mapEditor);

    await typeAtEnd(page, 'Styled', '');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Added');
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedTexts(page)).toContain('Added');
    expect((await saved(page))?.topics['Added']).toEqual({
      parent: 'Plan',
      attributes: {},
      features: [],
    });
  });

  test('a topic with an image and no text shows it, and Backspace leaves it', async ({
    page,
    mapEditor,
  }) => {
    await openOutline(page, mapEditor);
    const rocket = outline(page).locator('[data-topic-id="7"]');
    await expect(rocket).toContainText('🚀');

    await rocket.getByRole('textbox').click();
    await page.keyboard.press('Backspace');
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedTexts(page)).toContain('#7');
    await expect(rocket).toBeVisible();
  });

  test('a line break is saved, and shown on the map', async ({ page, mapEditor }) => {
    await openOutline(page, mapEditor);

    await typeAtEnd(page, 'Second', '');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('line two');
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedTexts(page)).toContain('Second\nline two');
    await page.getByRole('button', { name: 'Mind Map' }).click();
    await expect(mapEditor.topic('line two')).toBeVisible();
  });
});

test.describe('Outline, when the text typed is saved', () => {
  test('with the Save button, while typing', async ({ page, mapEditor }) => {
    await openOutline(page, mapEditor);
    await typeAtEnd(page, 'Styled', ' typed');

    await page.getByRole('button', { name: 'Save' }).click();

    await expect.poll(() => savedTexts(page)).toContain('Styled typed');
  });

  test('by the autosave, while still typing in the row', async ({ page, mapEditor }) => {
    test.setTimeout(60_000);
    await openOutline(page, mapEditor);

    await typeAtEnd(page, 'Styled', ' typed');

    // The typing pauses, the topic is renamed, and the autosave runs 15 s later.
    await expect.poll(() => savedTexts(page), { timeout: 30_000 }).toContain('Styled typed');
    await expect(field(page, 'Styled typed')).toBeFocused();
  });

  test('as the page is reloaded, while still typing in the row', async ({ page, mapEditor }) => {
    await openOutline(page, mapEditor);
    await typeAtEnd(page, 'Styled', ' typed');

    await page.reload();

    await expect(row(page, 'Styled typed')).toBeVisible();
  });

  test('when switching to the map while typing, with Ctrl/Cmd+O', async ({ page, mapEditor }) => {
    await openOutline(page, mapEditor);
    await typeAtEnd(page, 'Styled', ' typed');

    await page.keyboard.press(`${MOD}+o`);
    await expect(mapEditor.topic('Styled typed')).toBeVisible();
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedTexts(page)).toContain('Styled typed');
  });

  test('an undo after a save is saved by the next one', async ({ page, mapEditor }) => {
    await openOutline(page, mapEditor);
    await typeAtEnd(page, 'Styled', ' typed');
    await page.keyboard.press(`${MOD}+s`);
    await expect.poll(() => savedTexts(page)).toContain('Styled typed');

    await page.keyboard.press(`${MOD}+z`);
    await expect(field(page, 'Styled')).toHaveValue('Styled');
    await page.keyboard.press(`${MOD}+s`);

    await expect.poll(() => savedTexts(page)).toContain('Styled');
    expect((await saved(page))?.topics['Styled']?.attributes).toEqual(STYLED);
  });
});
