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

const port = Number.parseInt(process.env['PORT'] || '6107', 10);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'playwright/specs',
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
      // A snapshot fails when more than 10 pixels differ: repeated native runs are
      // pixel-identical, so this only leaves room for an isolated anti-aliasing pixel.
      maxDiffPixels: 10,
      // Per-pixel colour distance (pixelmatch YIQ, 0..1) below which two pixels count as equal.
      // 0.01 flags a darker shade of the same hue; Playwright's default, 0.2, does not.
      threshold: 0.01,
    },
  },
  use: {
    baseURL,
    // The installed Chrome, as the Cypress runs used (`--browser chrome`): no browser download.
    channel: 'chrome',
    viewport: { width: 1000, height: 660 },
    // Recording a trace slows every test: only the first retry of a failed test (on CI) records one.
    trace: 'on-first-retry',
  },
  // A static build of Storybook, not `storybook dev`: it takes a second to build, and then every
  // story loads as plain files, with no on-demand compilation and no hot-reload client. The run
  // takes half the time of one against the dev server, and nothing changes under a test.
  webServer: {
    command: `storybook build --quiet --output-dir storybook-static && vite preview --outDir storybook-static --port ${port} --host 127.0.0.1 --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { STORYBOOK_DISABLE_TELEMETRY: '1' },
  },
});
