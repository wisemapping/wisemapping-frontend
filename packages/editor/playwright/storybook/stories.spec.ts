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

/** The key column the shortcut help shows on a platform, the one it hides, and its modifier. */
const shortcutColumns = (isMac: boolean) =>
  isMac
    ? { shown: 'Mac OS X', hidden: 'Windows - Linux', modifier: '\u2318' }
    : { shown: 'Windows - Linux', hidden: 'Mac OS X', modifier: 'Ctrl' };

test.describe('TopicStyleEditor', () => {
  test.beforeEach(async ({ storybook }) => {
    await storybook.open('editor-topicstyleeditor--default');
  });

  test('shows the shape options', async ({ storybook }) => {
    await expect(storybook.root.getByRole('tablist')).toBeVisible();
    const shapes = storybook.root.getByRole('button', { name: /shape/ });
    await expect(shapes.first()).toBeVisible();
    expect(await shapes.count()).toBeGreaterThanOrEqual(5);
  });

  test('takes a shape', async ({ storybook }) => {
    const shape = storybook.root.getByRole('button', { name: /shape/ }).first();
    await shape.click();
    await expect(shape).toBeVisible();
  });
});

test.describe('TopicFontEditor', () => {
  test.beforeEach(async ({ storybook }) => {
    await storybook.open('editor-topicfonteditor--default');
  });

  test('has a font family select', async ({ storybook }) => {
    await expect(storybook.root.getByText('Font Family')).toBeVisible();
    await expect(storybook.root.getByRole('combobox')).toBeEnabled();
  });

  test('has font size controls', async ({ storybook }) => {
    await expect(storybook.root.getByRole('button', { name: /Bigger/ })).toBeEnabled();
    await expect(storybook.root.getByRole('button', { name: /Smaller/ })).toBeEnabled();
  });

  test('takes bold', async ({ storybook }) => {
    const bold = storybook.root.getByRole('button', { name: /Bold/ }).first();
    await bold.click();
    await expect(bold).toBeEnabled();
  });
});

test.describe('TopicLinkEditor', () => {
  test('takes a URL', async ({ storybook }) => {
    await storybook.open('editor-topiclinkeditor--default');
    const url = storybook.root.locator('input[type="url"]');
    await url.fill('https://example.com');
    await expect(url).toHaveValue('https://example.com');
  });

  test('shows an existing URL', async ({ storybook }) => {
    await storybook.open('editor-topiclinkeditor--with-existing-url');
    await expect(storybook.root.locator('input[type="url"]')).toHaveValue(/^http/);
  });
});

test.describe('RichTextNoteEditor', () => {
  for (const story of ['default', 'with-existing-note']) {
    test(`renders an editing area (${story})`, async ({ storybook }) => {
      await storybook.open(`editor-richtextnoteeditor--${story}`);
      await expect(
        storybook.root.locator('textarea, [contenteditable="true"]').first(),
      ).toBeAttached();
    });
  }
});

test.describe('TopicIconEditor', () => {
  for (const story of ['default', 'with-emoji']) {
    test(`shows the emoji picker (${story})`, async ({ storybook }) => {
      await storybook.open(`editor-topiciconeditor--${story}`);
      await expect(storybook.root.getByRole('tablist')).toBeVisible();
      await expect(storybook.root.getByPlaceholder(/search/i)).toBeVisible();
    });
  }

  test('shows the icons gallery', async ({ storybook }) => {
    await storybook.open('editor-topiciconeditor--with-image');
    await storybook.root.getByRole('tab').nth(1).click();
    await expect(storybook.root.getByRole('img').first()).toBeAttached();
  });
});

test.describe('ColorPicker', () => {
  test('shows the colours', async ({ storybook }) => {
    await storybook.open('editor-colorpicker--with-selected-color');
    await expect(storybook.root.getByRole('button', { name: /#/ }).first()).toBeVisible();
  });

  test('takes a colour', async ({ storybook }) => {
    await storybook.open('editor-colorpicker--default');
    const colour = storybook.root.getByRole('button', { name: /#/ }).first();
    await colour.click();
    await expect(colour).toBeVisible();
  });
});

test.describe('IconPicker', () => {
  for (const story of ['default', 'with-emoji']) {
    test(`shows the emoji picker (${story})`, async ({ storybook }) => {
      await storybook.open(`editor-iconpicker--${story}`);
      await expect(storybook.root.getByPlaceholder(/search/i)).toBeVisible();
    });
  }

  test('switches to images', async ({ storybook }) => {
    await storybook.open('editor-iconpicker--default');
    await expect(storybook.root.getByPlaceholder(/search/i)).toBeVisible();
    await storybook.root.getByText('Show images').click();
    await expect(storybook.root.locator('.epr-emoji-category-label')).toHaveCount(0);
  });
});

test.describe('TopicImagePicker', () => {
  for (const story of ['default', 'with-emoji']) {
    test(`renders (${story})`, async ({ storybook }) => {
      await storybook.open(`editor-topicimagepicker--${story}`);
      await expect(storybook.root.getByRole('button').first()).toBeAttached();
    });
  }
});

test.describe('CanvasStyleEditor', () => {
  test('shows the background styles', async ({ storybook }) => {
    await storybook.open('editor-canvasstyleeditor--default');
    await expect(storybook.root.getByText(/background.*style/i)).toBeVisible();
    expect(await storybook.root.getByRole('button').count()).toBeGreaterThanOrEqual(4);
  });

  for (const story of ['with-solid-background', 'with-dots']) {
    test(`shows the colour tabs (${story})`, async ({ storybook }) => {
      await storybook.open(`editor-canvasstyleeditor--${story}`);
      await expect(storybook.root.getByRole('tablist')).toBeVisible();
    });
  }

  test('takes a pattern', async ({ storybook }) => {
    await storybook.open('editor-canvasstyleeditor--default');
    await storybook.root.getByRole('button').nth(2).click();
    await expect(storybook.root.getByRole('tablist')).toBeAttached();
  });
});

test.describe('RelationshipStyleEditor', () => {
  test('shows the style controls', async ({ storybook }) => {
    await storybook.open('editor-relationshipstyleeditor--default');
    await expect(storybook.root.getByRole('button').first()).toBeAttached();
  });
});

test.describe('KeyboardShortcutHelp', () => {
  test.beforeEach(async ({ storybook }) => {
    await storybook.open('editor-keyboardshortcuthelp--default');
  });

  test('lists the shortcuts in an action column and one key column', async ({ storybook }) => {
    const header = storybook.root.locator('table thead');
    await expect(header.getByRole('columnheader')).toHaveCount(2);
    await expect(header).toContainText('Action');
  });

  test('shows only the running platform column', async ({ storybook, page }) => {
    const { shown, hidden, modifier } = shortcutColumns(
      await page.evaluate(() => {
        const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
        return (nav.userAgentData?.platform ?? nav.platform).toUpperCase().includes('MAC');
      }),
    );
    const header = storybook.root.locator('table thead');
    await expect(header).toContainText(shown);
    await expect(header).not.toContainText(hidden);
    // Select-all is Ctrl+A or Cmd+A, so the modifier follows the platform.
    await expect(storybook.root.locator('table tbody')).toContainText(modifier);
  });

  test('lists at least 15 shortcuts across the category tabs', async ({ storybook }) => {
    // Only the open category's rows are mounted: walk the tabs and count them.
    const tabs = storybook.root.getByRole('tab');
    const tabCount = await tabs.count();
    expect(tabCount).toBeGreaterThanOrEqual(2);
    let total = 0;
    for (let index = 0; index < tabCount; index += 1) {
      await tabs.nth(index).click();
      const rows = storybook.root.locator('table tbody tr');
      await expect(rows.first(), 'every category lists a shortcut').toBeVisible();
      total += await rows.count();
    }
    expect(total).toBeGreaterThanOrEqual(15);
  });

  test('draws each key as its own cap', async ({ storybook }) => {
    // Ctrl/Cmd + Shift + A, one <kbd> per key.
    const row = storybook.root.locator('table tbody tr', { hasText: 'Deselect all topics' });
    await expect(row.locator('kbd')).toHaveCount(3);
  });

  test('illustrates arrow-key navigation with a map', async ({ storybook }) => {
    // Navigation is the default tab, and the one group with a schematic.
    const schematic = storybook.root.locator('svg[role="img"]');
    await expect(schematic).toContainText('Parent');
    await expect(schematic).toContainText('Selected');
  });
});
