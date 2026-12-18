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
import path from 'node:path';
import { defineConfig } from '@playwright/test';

/**
 * Visual regression mode, read from the VISUAL_SNAPSHOTS environment variable. See the
 * "Image-snapshot tests" section of the repository CLAUDE.md.
 *
 * - `verify` (the default, also when unset): compare every `toHaveScreenshot()` with its committed
 *   baseline and fail on a difference or on a missing baseline. `test:integration`, and so
 *   `yarn test` and the pre-push hook, run in this mode; `test:visual` sets it explicitly.
 * - `update`: write missing baselines and overwrite the ones that differ (`test:visual:update`).
 *
 * The baselines are rendered natively on macOS (headless Chrome): another OS renders fonts and
 * anti-aliasing differently and does not match them, so their names carry no platform suffix.
 */
const visualSnapshotMode = (): 'verify' | 'update' => {
  const mode = (process.env['VISUAL_SNAPSHOTS'] || 'verify').trim().toLowerCase();
  if (mode !== 'verify' && mode !== 'update') {
    throw new Error(`VISUAL_SNAPSHOTS must be 'verify' or 'update', got '${mode}'`);
  }
  return mode;
};

const playgroundPort = 8081;
const storybookPort = 6008;
const storybookDir = path.resolve(__dirname, 'storybook-static');

export default defineConfig({
  // playwright/snapshots/<spec>/<name>.png
  snapshotPathTemplate: '{testDir}/../snapshots/{testFilePath}/{arg}{ext}',
  outputDir: 'playwright/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // Retried on CI only: locally a flaky test should fail, to be fixed.
  retries: process.env['CI'] ? 2 : 0,
  // The HTML report shows each failed screenshot as expected, actual and diff.
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright/report' }]],
  updateSnapshots: visualSnapshotMode() === 'update' ? 'changed' : 'none',
  expect: {
    toHaveScreenshot: {
      // A snapshot fails when more than 10 pixels differ: native runs differ by a couple of
      // anti-aliasing pixels at most, while a moved line, a colour or a text change is far above.
      maxDiffPixels: 10,
      // Per-pixel colour distance (pixelmatch YIQ, 0..1) below which two pixels count as equal.
      // 0.01 flags a darker shade of the same hue; Playwright's default, 0.2, does not.
      threshold: 0.01,
    },
  },
  use: {
    // The installed Chrome, as the Cypress runs used (`--browser chrome`): no browser download.
    channel: 'chrome',
    viewport: { width: 1000, height: 660 },
    // Recording a trace slows every test: only the first retry of a failed test (on CI) records one.
    trace: 'on-first-retry',
  },
  projects: [
    {
      // The editor in the playground pages (test/playground), with their image snapshots.
      name: 'playground',
      testDir: 'playwright/playground',
      use: { baseURL: `http://127.0.0.1:${playgroundPort}` },
    },
    {
      // Smoke tests of the editor's components in Storybook: no snapshots.
      name: 'storybook',
      testDir: 'playwright/storybook',
      use: { baseURL: `http://127.0.0.1:${storybookPort}` },
    },
  ],
  // Static builds, not dev servers: they take a few seconds to build, and then every page loads
  // as plain files, with no on-demand compilation, dependency re-optimization (which reloads the
  // page) or hot-reload client. The playground is built with React's development bundle
  // (NODE_ENV=development), so React's warnings still reach the console check.
  webServer: [
    {
      command: `NODE_ENV=development vite build -c vite.playground.config.mts --mode development --logLevel warn && vite preview -c vite.playground.config.mts --port ${playgroundPort} --host 127.0.0.1 --strictPort`,
      url: `http://127.0.0.1:${playgroundPort}/map-render/html/editor.html`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `storybook build --quiet --output-dir ${storybookDir} && vite preview --outDir ${storybookDir} --port ${storybookPort} --host 127.0.0.1 --strictPort`,
      url: `http://127.0.0.1:${storybookPort}/iframe.html`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { STORYBOOK_DISABLE_TELEMETRY: '1' },
    },
  ],
});
