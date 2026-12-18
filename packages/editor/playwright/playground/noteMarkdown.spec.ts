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

/** The note editor (contenteditable) of the Add Note panel. */
const noteEditor = (page: Page) => page.locator('[contenteditable="true"]').first();

const openNote = async (mapEditor: MapEditor, page: Page, topicId: number): Promise<Locator> => {
  await mapEditor.topicById(topicId).click();
  await mapEditor.toolbarButton('Add Note').click();
  const note = noteEditor(page);
  await expect(note).toBeVisible();
  return note;
};

/** The note's text, with no-break spaces as spaces. */
const plainText = async (note: Locator) => (await note.innerText()).replace(/\u00a0/g, ' ');

test.describe('Note Markdown and nested lists', () => {
  let note: Locator;

  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    note = await openNote(mapEditor, page, 3);
    await note.fill('');
  });

  test('turns "- " into a list, nested with Tab and Shift+Tab', async ({ page }) => {
    await note.pressSequentially('- first');
    await page.keyboard.press('Enter');
    await page.keyboard.type('second');
    await expect(note.locator('ul > li')).toHaveCount(2);
    await page.keyboard.press('Tab');
    await expect(note.locator('ul > li > ul > li')).toHaveText(['second']);
    await page.keyboard.press('Enter');
    await page.keyboard.type('deeper');
    await page.keyboard.press('Tab');
    await expect(note.locator('ul > li > ul > li > ul > li')).toHaveText('deeper');
    await page.keyboard.press('Shift+Tab');
    await expect(note.locator('ul > li > ul > li')).toHaveCount(2);
    await expect(note.locator('ul ul ul')).toHaveCount(0);
  });

  test('leaves a level, then the list, with Enter on an empty item', async ({ page }) => {
    await note.pressSequentially('- a');
    await page.keyboard.press('Enter');
    await page.keyboard.type('b');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(note.locator(':scope > ul > li')).toHaveCount(2);
    await page.keyboard.type('c');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('after');
    await expect(note.locator('ul li').last()).toHaveText('c');
    await expect(note.locator(':scope > div').last()).toHaveText('after');
    await expect(note.locator(':scope > *').last()).toHaveText('after');
  });

  test('breaks the line inside an item with Shift+Enter', async ({ page }) => {
    await note.pressSequentially('- one');
    await page.keyboard.press('Shift+Enter');
    await page.keyboard.type('two');
    await expect(note.locator('li')).toHaveCount(1);
    await expect(note.locator('li br').first()).toBeAttached();
    await expect(note.locator('li')).toContainText('one');
    await expect(note.locator('li')).toContainText('two');
  });

  test('turns "1. " into a numbered list and "## " into a heading', async ({ page }) => {
    await note.pressSequentially('## Plan');
    await page.keyboard.press('Enter');
    await expect(note.locator('h2')).toHaveText('Plan');
    await page.keyboard.type('1. step');
    await expect(note.locator('ol > li')).toHaveText('step');
  });

  test('converts inline Markdown, with the text after it plain', async () => {
    await note.pressSequentially('**bold** and *it* and ~~old~~ and `code` end');
    await expect(note.locator('strong')).toHaveText('bold');
    await expect(note.locator('em')).toHaveText('it');
    await expect(note.locator('s')).toHaveText('old');
    await expect(note.locator('code')).toHaveText('code');
    await expect.poll(() => plainText(note)).toBe('bold and it and old and code end');
  });

  test('makes links of safe addresses only', async () => {
    await note.pressSequentially('[site](https://example.org) and [bad](javascript:void0) ');
    await expect(note.locator('a')).toHaveCount(1);
    await expect(note.locator('a')).toHaveAttribute('href', 'https://example.org');
    await expect(note).toContainText('[bad](javascript:void0)');
  });

  test('opens a link with Ctrl/Cmd+click, and keeps the caret on a plain click', async ({
    page,
  }) => {
    await note.pressSequentially('[site](https://example.org) ');
    // Record window.open instead of opening a tab to the internet.
    await page.evaluate(() => {
      const opened: unknown[][] = [];
      (window as unknown as { opened: unknown[][] }).opened = opened;
      window.open = (...args: unknown[]) => {
        opened.push(args);
        return null;
      };
    });
    const opened = () => page.evaluate(() => (window as unknown as { opened: unknown[][] }).opened);
    await note.locator('a').click();
    expect(await opened()).toEqual([]);
    await note.locator('a').click({ modifiers: ['ControlOrMeta'] });
    await expect.poll(opened).toEqual([['https://example.org', '_blank', 'noopener,noreferrer']]);
  });

  test('saves nested lists, and the tooltip shows them with links to a new tab', async ({
    mapEditor,
    page,
  }) => {
    await note.pressSequentially('- parent');
    await page.keyboard.press('Enter');
    await page.keyboard.type('child [site](https://example.org) ');
    await page.keyboard.press('Tab');
    await page.getByRole('button', { name: 'Accept' }).click();

    const reopened = await openNote(mapEditor, page, 3);
    await expect(reopened.locator('ul > li > ul > li')).toContainText('child');
    await page.getByRole('button', { name: 'Accept' }).click();

    await mapEditor.host.locator('[test-id="topic-note-icon"]').first().hover();
    const link = mapEditor.host.locator('#mindplot-svg-tooltip-content-note ul > li > ul > li a');
    await expect(link).toHaveAttribute('href', 'https://example.org');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('undo right after a conversion restores the typed Markdown', async ({ page }) => {
    await note.pressSequentially('- ');
    await expect(note.locator('ul > li')).toHaveCount(1);
    await page.keyboard.press('ControlOrMeta+z');
    await expect(note.locator('ul')).toHaveCount(0);
    await expect.poll(() => plainText(note)).toBe('- ');
  });

  test('converts pasted Markdown text', async () => {
    await note.evaluate((element, text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      element.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    }, '- one\n    - **two**\n- three');
    await expect(note.locator('ul > li > ul > li > strong')).toHaveText('two');
    await expect(note.locator(':scope > ul > li')).toHaveCount(2);
  });

  test('indents nested lists', async ({ page }) => {
    await note.pressSequentially('- one');
    for (const item of ['two', 'three']) {
      await page.keyboard.press('Enter');
      await page.keyboard.type(item);
    }
    await page.keyboard.press('Tab');
    await expect(note.locator('ul ul ul')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await page.keyboard.type('four');
    await page.keyboard.press('Tab');
    await expect(note.locator('ul ul ul > li')).toHaveText('four');
    const lefts = await note
      .locator('li')
      .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().left));
    expect(lefts[1]).toBe(lefts[0]);
    expect(lefts[2]).toBeGreaterThan(lefts[1]!);
    expect(lefts[3]).toBeGreaterThan(lefts[2]!);
  });
});
