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

const port = 3000;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: 'playwright/specs',
  outputDir: 'playwright/test-results',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  // Retried on CI only: locally a flaky test should fail, to be fixed.
  retries: process.env['CI'] ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright/report' }]],
  use: {
    baseURL,
    // The installed Chrome, as the Cypress runs used (`--browser chrome`): no browser download.
    channel: 'chrome',
    viewport: { width: 1000, height: 660 },
    // Recording a trace slows every test: only the first retry of a failed test (on CI) records one.
    trace: 'on-first-retry',
  },
  // A static build of the app, not the dev server: it takes seconds to build, and then every page
  // loads as plain files, with no on-demand compilation, dependency re-optimization (which reloads
  // the page) or hot-reload client. It is built with React's development bundle
  // (NODE_ENV=development), so React's warnings still reach the console check, and with no
  // APP_CONFIG_TYPE, so it talks to the mock client (config.mock.json) and needs no backend.
  webServer: {
    command: `NODE_ENV=development vite build --mode development --outDir dist-e2e --logLevel warn && vite preview --outDir dist-e2e --port ${port} --host 127.0.0.1 --strictPort`,
    url: `${baseURL}/c/login`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
