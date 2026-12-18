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

const expandByLevel = (page: Page) => page.getByRole('button', { name: 'Expand by Level' });
const badge = (page: Page) => page.getByTestId('expand-level-badge');

test.describe('Expand by level', () => {
  test.beforeEach(async ({ mapEditor }) => {
    await mapEditor.open();
  });

  test('shows the expand by level button', async ({ mapEditor, page }) => {
    await expect(expandByLevel(page)).toBeVisible();
    await mapEditor.expectScreenshot('expand-by-level-button-visible');
  });

  test.describe('from all nodes collapsed', () => {
    test.beforeEach(async ({ page }) => {
      await page.getByRole('button', { name: 'Collapse All Nodes' }).click();
      await expect(badge(page)).toHaveCount(0);
    });

    test('expands one level per click', async ({ mapEditor, page }) => {
      await mapEditor.expectScreenshot('all-nodes-collapsed');
      await expandByLevel(page).click();
      await expect(badge(page)).toHaveText('2');
      await mapEditor.expectScreenshot('expanded-to-level-1');
      await expandByLevel(page).click();
      await expect(badge(page)).toHaveText('3');
      await mapEditor.expectScreenshot('expanded-to-level-2');
      await expandByLevel(page).click();
      // The third click shows the whole welcome map: the badge, if any, shows a deeper level.
      await expect(badge(page).filter({ hasText: /^[0-3]$/ })).toHaveCount(0);
      await mapEditor.expectScreenshot('expanded-to-level-3');
    });

    test('shows the level in a small badge', async ({ mapEditor, page }) => {
      await expandByLevel(page).click();
      await expect(badge(page)).toHaveText('2');
      await mapEditor.expectScreenshot('expand-by-level-badge-styling');
    });

    test('expand all shows the deepest level', async ({ mapEditor, page }) => {
      await expandByLevel(page).click();
      await expect(badge(page)).toHaveText('2');
      await page.getByRole('button', { name: 'Expand All Nodes' }).click();
      await expect(badge(page)).toHaveText(/^([3-9]|[1-9]\d)$/);
      await mapEditor.expectScreenshot('expand-all-shows-max-level');
    });

    test('expands a level on Ctrl/Cmd + E', async ({ page }) => {
      await page.keyboard.press('ControlOrMeta+e');
      await expect(badge(page)).toHaveText('2');
      await page.keyboard.press('ControlOrMeta+e');
      await expect(badge(page)).toHaveText('3');
    });
  });
});
