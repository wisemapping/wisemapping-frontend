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
import { readFileSync } from 'node:fs';
import { test as base, expect, type Locator, type Page } from '@playwright/test';
import type { Result } from 'axe-core';

/** An accessibility rule that a page breaks, and the elements that break it. */
export type A11yViolation = {
  id: string;
  impact: string | undefined;
  help: string;
  /** The CSS selectors of the elements, as axe reports them. */
  targets: string[];
};

export { expect };

/** The pages logged in the app's shell and editor: what the specs wait for. */
export class App {
  /** The editor's <mindplot-component>: the canvas lives in its open shadow root. */
  readonly mindplot: Locator;

  constructor(private readonly page: Page) {
    this.mindplot = page.locator('mindplot-component');
  }

  /** The page is drawn with its fonts. */
  async waitForPage(): Promise<void> {
    await this.page.evaluate(async () => {
      await document.fonts.ready;
    });
  }

  /** The editor shows the map: its canvas, the central topic, no loading spinner, the fonts. */
  async waitForEditor(): Promise<void> {
    await expect(this.mindplot.locator('svg').first()).toBeVisible({ timeout: 60_000 });
    await expect(this.mindplot.locator('svg [test-id="1"]')).toBeAttached({ timeout: 60_000 });
    await expect(this.page.getByLabel('vortex-loading')).toHaveCount(0, { timeout: 60_000 });
    await this.waitForPage();
  }

  /** Runs axe-core in the page and returns the accessibility violations it finds. */
  async scanA11y(): Promise<A11yViolation[]> {
    // axe ships its own source, to be injected into the page it scans.
    const axePath = require.resolve('axe-core/axe.min.js');
    await this.page.addScriptTag({ content: readFileSync(axePath, 'utf8') });
    return this.page.evaluate(async () => {
      const { violations } = await (
        window as unknown as {
          axe: { run: (context: Document) => Promise<{ violations: Result[] }> };
        }
      ).axe.run(document);
      return violations.map(({ id, impact, help, nodes }) => ({
        id,
        impact: impact ?? undefined,
        help,
        targets: nodes.map((node) => node.target.join(' ')),
      }));
    });
  }
}

/**
 * Console messages the app logs on purpose in this environment: the suite runs against the mock
 * client (config.mock.json, clientType: 'mock'), which says so.
 */
const ALLOWED_WARNINGS = ['Service using mock client'];

/**
 * What the page logs while a test runs. A `console.error`, an uncaught error, or a `console.warn`
 * not in ALLOWED_WARNINGS fails the test, unless the test expects it (expectError, expectWarning),
 * and an expected message that is not logged fails it too.
 */
export class PageConsole {
  readonly errors: string[] = [];

  readonly warnings: string[] = [];

  private readonly expectedErrors: string[] = [];

  private readonly expectedWarnings: string[] = [];

  constructor(page: Page) {
    page.on('console', (message) => {
      if (message.type() === 'error') {
        this.errors.push(message.text());
      } else if (message.type() === 'warning') {
        this.warnings.push(message.text());
      }
    });
    page.on('pageerror', (error) => this.errors.push(`uncaught: ${error.message}`));
  }

  /** The test provokes a console.error containing `text` on purpose. */
  expectError(text: string): void {
    this.expectedErrors.push(text);
  }

  /** The test provokes a console.warn containing `text` on purpose. */
  expectWarning(text: string): void {
    this.expectedWarnings.push(text);
  }

  /** The problems the test ends with: the unexpected messages, and the expected ones missing. */
  unexpected(): string[] {
    const allowed = (message: string, expected: string[]) =>
      expected.some((text) => message.includes(text));
    const missing = (logged: string[], expected: string[], kind: string) =>
      expected
        .filter((text) => !logged.some((message) => message.includes(text)))
        .map((text) => `expected console.${kind} not logged: ${text}`);
    return [
      ...this.errors
        .filter((message) => !allowed(message, this.expectedErrors))
        .map((message) => `console.error: ${message}`),
      ...this.warnings
        .filter((message) => !allowed(message, [...ALLOWED_WARNINGS, ...this.expectedWarnings]))
        .map((message) => `console.warn: ${message}`),
      ...missing(this.errors, this.expectedErrors, 'error'),
      ...missing(this.warnings, this.expectedWarnings, 'warn'),
    ];
  }
}

/**
 * The `test` of the webapp specs. A test is signed in with the mock client's token unless it sets
 * `test.use({ signedIn: false })` (the login and registration pages redirect a signed-in user).
 * It gets the `app` helpers, and the `pageConsole` that fails it on errors and unexpected warnings.
 */
export const test = base.extend<{
  signedIn: boolean;
  tourSeen: boolean;
  app: App;
  pageConsole: PageConsole;
}>({
  signedIn: [true, { option: true }],
  // The guided tours start on a browser's first visit, over the page: a test sees them only
  // with `test.use({ tourSeen: false })`.
  tourSeen: [true, { option: true }],
  context: async ({ context, signedIn, tourSeen, baseURL }, use) => {
    if (signedIn) {
      await context.addCookies([
        { name: 'jwt-auth-token', value: 'mock-test-token', url: baseURL! },
      ]);
    }
    if (tourSeen) {
      // Before each page loads; a tour asked for again (the help menu) is left as it is.
      await context.addInitScript(() => {
        for (const key of ['guidedTour.maps', 'guidedTour.editor']) {
          if (localStorage.getItem(key) === null) {
            localStorage.setItem(key, 'done');
          }
        }
      });
    }
    await use(context);
  },
  app: async ({ page }, use) => {
    await use(new App(page));
  },
  pageConsole: [
    async ({ page }, use) => {
      const pageConsole = new PageConsole(page);
      await use(pageConsole);
      expect(pageConsole.unexpected(), 'console errors and warnings').toEqual([]);
    },
    { auto: true },
  ],
});
