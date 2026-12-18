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
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export { expect };

/** The args of a story, as its controls name them. */
export type StoryArgs = Record<string, boolean | number | string>;

/** Storybook's URL syntax for args: `name:value` pairs joined by `;`, booleans as `!true`. */
const encodeArgs = (args: StoryArgs): string =>
  Object.entries(args)
    .map(([name, value]) => `${name}:${typeof value === 'boolean' ? `!${value}` : value}`)
    .join(';');

/** Opens web2d's Storybook stories, one per page, and gives access to what they render. */
export class Storybook {
  /** The rendered story: the specs query inside it, not the whole preview page. */
  readonly root: Locator;

  constructor(private readonly page: Page) {
    this.root = page.locator('#storybook-root');
  }

  /**
   * Opens the story `id` (as in `shapes-arcline--width`) with `args`, and waits until it is
   * rendered: Storybook shows the story (not the "preparing" spinner), its workspace is in the
   * DOM and the fonts are loaded, so that a screenshot never captures a half-rendered page.
   */
  async open(id: string, args: StoryArgs = {}): Promise<void> {
    await this.page.goto(`/iframe.html?args=${encodeArgs(args)}&id=${id}&viewMode=story`);
    await expect(this.page.locator('body')).toHaveClass(/\bsb-show-main\b/, { timeout: 30_000 });
    await expect(this.root.locator('svg').first()).toBeAttached({ timeout: 30_000 });
    await this.page.evaluate(async () => {
      await document.fonts.ready;
    });
  }

  /** Compares the page with the baseline playwright/snapshots/<spec>/<name>.png. */
  async expectScreenshot(name: string): Promise<void> {
    await expect(this.page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  }
}

/**
 * The `test` of the web2d specs: it adds the `storybook` fixture, and fails a test whose page
 * logs a `console.error` or `console.warn`, or throws an uncaught error.
 */
export const test = base.extend<{ storybook: Storybook; consoleProblems: string[] }>({
  storybook: async ({ page }, use) => {
    await use(new Storybook(page));
  },
  consoleProblems: [
    async ({ page }, use) => {
      // Chrome asks every page for /favicon.ico, which Storybook's preview does not serve: the
      // 404 it logs is the browser's, not the story's.
      await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }));
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') {
          problems.push(`console.${message.type()}: ${message.text()}`);
        }
      });
      page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));
      await use(problems);
      expect(problems, 'console errors and warnings').toEqual([]);
    },
    { auto: true },
  ],
});
