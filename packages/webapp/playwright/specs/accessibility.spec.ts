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
import { test } from '../fixtures';

/*
 * Automated accessibility scan (axe-core).
 *
 * THIS SPEC IS INTENTIONALLY REPORTING-ONLY. IT MUST NOT FAIL THE RUN.
 *
 * The codebase has never been scanned by axe, so there is a backlog of violations. The pre-push
 * hook runs `yarn lint && yarn test`, so a spec that asserted on them would block every push until
 * the whole backlog is fixed. Each scan attaches what it found to the test (the HTML report) and
 * prints a summary.
 *
 * Turning enforcement on is a deliberate follow-up, once the findings are triaged and fixed or
 * excluded: then assert on the violations (or on an allowlist of the rules already clean).
 */

const PAGES: {
  name: string;
  path: string;
  /** Pages that must render signed out. */
  signedOut?: boolean;
  /** A locator that shows the page is ready, so axe scans a settled DOM, not a skeleton. */
  ready: string;
}[] = [
  { name: 'Login', path: '/c/login', signedOut: true, ready: 'input[name="email"]' },
  { name: 'Registration', path: '/c/registration', signedOut: true, ready: 'input[name="email"]' },
  {
    name: 'Forgot password',
    path: '/c/forgot-password',
    signedOut: true,
    ready: 'input[name="email"]',
  },
  { name: 'Maps', path: '/c/maps', ready: '[data-testid="map-picture"] >> nth=11' },
  { name: 'Admin accounts', path: '/c/admin/accounts', ready: '.MuiTableBody-root' },
  { name: 'Admin jobs', path: '/c/admin/jobs', ready: '#job-filter-label' },
];

for (const mode of ['light', 'dark'] as const) {
  test.describe(`Accessibility (axe-core, reporting only), ${mode} mode`, () => {
    for (const { name, path, signedOut, ready } of PAGES) {
      test.describe(name, () => {
        test.use({ signedIn: !signedOut });

        // Reporting only, see the header: the scan asserts nothing.
        // eslint-disable-next-line playwright/expect-expect
        test(`scans ${path}`, async ({ app, page }, testInfo) => {
          // ThemeContext reads 'themeMode' when it starts: set it before the app's first render.
          await page.addInitScript((themeMode) => {
            localStorage.setItem('themeMode', themeMode);
          }, mode);
          await page.goto(path);
          await app.waitForPage();
          await page.locator(ready).waitFor();
          const violations = await app.scanA11y();
          await testInfo.attach(`axe ${name} [${mode}]`, {
            body: JSON.stringify(violations, undefined, 2),
            contentType: 'application/json',
          });
          console.log(
            `[a11y] ${name} [${mode}]: ${violations.length} rule violation(s) across ` +
              `${violations.reduce((total, v) => total + v.targets.length, 0)} element(s) ` +
              `(reporting only): ${violations.map((v) => `${v.id} (${v.impact ?? 'n/a'})`).join(', ')}`,
          );
        });
      });
    }
  });
}
