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

import { expect, test } from '../fixtures';

/**
 * Find in map (Ctrl/Cmd+F): the panel lists the topics whose text matches, selects the first one
 * as the browser's find-in-page does, walks the matches with Enter, Shift+Enter and the arrow
 * buttons, and a click on a result selects it and closes the panel.
 */

// The welcome map's topics whose text contains "share".
const SHARE_WITH_COLLEGUES = 7;
const SHARE_YOUR_IDEAS = 3;
const SHARE_FOR_EDITION = 35;

test.describe('Find in map', () => {
  test.beforeEach(async ({ mapEditor, page }) => {
    await mapEditor.open();
    await page.keyboard.press('ControlOrMeta+f');
  });

  test('lists the matching topics and selects the first', async ({ mapEditor, page }) => {
    const panel = page.getByTestId('find-in-map-panel');
    await expect(panel.getByPlaceholder('Find node...')).toBeFocused();

    await page.keyboard.type('share');
    await expect(page.getByTestId('find-in-map-counter')).toHaveText('1 of 3');
    await expect(page.getByRole('listbox').getByRole('option')).toHaveText([
      'Share with Collegues',
      'Share your ideas',
      'Share for Edition',
    ]);
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([SHARE_WITH_COLLEGUES]);
    await mapEditor.expectScreenshot('find-in-map-matches');
  });

  test('walks the matches, and wraps around', async ({ mapEditor, page }) => {
    await page.keyboard.type('share');
    const counter = page.getByTestId('find-in-map-counter');

    await page.keyboard.press('Enter');
    await expect(counter).toHaveText('2 of 3');
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([SHARE_YOUR_IDEAS]);

    await page.getByRole('button', { name: 'Next match' }).click();
    await expect(counter).toHaveText('3 of 3');
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([SHARE_FOR_EDITION]);

    await page.getByPlaceholder('Find node...').press('ArrowDown');
    await expect(counter).toHaveText('1 of 3');
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([SHARE_WITH_COLLEGUES]);

    await page.getByPlaceholder('Find node...').press('Shift+Enter');
    await expect(counter).toHaveText('3 of 3');
    await page.getByRole('button', { name: 'Previous match' }).click();
    await expect(counter).toHaveText('2 of 3');
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([SHARE_YOUR_IDEAS]);
  });

  test('a click on a result selects it and closes the panel', async ({ mapEditor, page }) => {
    await page.keyboard.type('share');
    await page.getByTestId('find-in-map-results').getByText('Share for Edition').click();

    await expect(page.getByTestId('find-in-map-panel')).toBeHidden();
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([SHARE_FOR_EDITION]);
    // The map has its shortcuts back: Enter adds a sibling to the topic found.
    await page.keyboard.press('Enter');
    await page.keyboard.type('Found it');
    await page.keyboard.press('Enter');
    await expect(mapEditor.topic('Found it')).toBeVisible();
  });

  test('says when nothing matches', async ({ page }) => {
    await page.keyboard.type('no such topic');
    await expect(page.getByTestId('find-in-map-counter')).toHaveText('No matches');
    await expect(page.getByTestId('find-in-map-results')).toHaveText(
      'No node matches “no such topic”.',
    );
    await expect(page.getByRole('button', { name: 'Next match' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Previous match' })).toBeDisabled();
  });

  test('clears the search', async ({ page }) => {
    const field = page.getByPlaceholder('Find node...');
    await page.keyboard.type('share');
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(field).toHaveValue('');
    await expect(page.getByTestId('find-in-map-results')).toBeHidden();
  });

  test('Escape closes the panel', async ({ page }) => {
    await page.keyboard.type('share');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('find-in-map-panel')).toBeHidden();
  });

  test('opens a collapsed branch to show the match', async ({ mapEditor, page }) => {
    await page.keyboard.press('Escape');
    // Collapse "Collaborate": its children are hidden.
    await mapEditor.topic('Collaborate').click();
    await page.keyboard.press('Space');
    await expect(mapEditor.topic('Embed')).toBeHidden();

    await page.keyboard.press('ControlOrMeta+f');
    await page.keyboard.type('Embed');
    await expect(page.getByTestId('find-in-map-counter')).toHaveText('1 of 1');
    await expect(mapEditor.topic('Embed')).toBeVisible();
  });

  test('keeps the map shortcuts away from the search box', async ({ mapEditor, page }) => {
    // The first match is selected while the user types: deleting the typed characters must not
    // delete it, nor Space collapse it.
    await page.keyboard.type('Collaborate');
    await expect.poll(() => mapEditor.selectedTopicIds()).toEqual([32]);
    await page.keyboard.press('Space');
    for (let i = 0; i < 'Collaborate '.length; i += 1) {
      await page.keyboard.press('Backspace');
    }
    await page.keyboard.press('Delete');
    await expect(page.getByPlaceholder('Find node...')).toHaveValue('');
    await expect(mapEditor.topic('Collaborate')).toBeVisible();
    await expect(mapEditor.topic('Embed')).toBeVisible();
  });
});
