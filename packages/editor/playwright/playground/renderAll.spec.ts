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
import path from 'node:path';
import { expect, test, type DesignerHost } from '../fixtures';

type Designer = {
  getMindmap(): { getId(): string | undefined };
  getModel(): { getTopics(): unknown[] };
};

/** The number of topics in a sample map's file. */
const topicsInFile = (mapId: string): number => {
  const file = path.resolve(
    test.info().project.testDir,
    `../../test/playground/map-render/samples/${mapId}.wxml`,
  );
  return (readFileSync(file, 'utf8').match(/<topic[\s>]/g) ?? []).length;
};

const MAPS: { id: string; timeout?: number }[] = [
  { id: 'complex' },
  { id: 'emptyNodes' },
  { id: 'error-on-load' },
  { id: 'huge' },
  // A very large map: it takes a while to lay out.
  { id: 'huge2', timeout: 240_000 },
  { id: 'icon-sample' },
  { id: 'img-support' },
  { id: 'order' },
  { id: 'sample1' },
  { id: 'sample2' },
  { id: 'sample3' },
  { id: 'welcome-prism' },
  { id: 'sample4' },
  { id: 'sample5' },
  { id: 'sample6' },
  { id: 'connection-style' },
  { id: 'sample8' },
  { id: 'welcome' },
];

test.describe('Render all sample maps', () => {
  for (const { id, timeout = 120_000 } of MAPS) {
    test(`renders ${id}`, async ({ mapEditor }) => {
      test.setTimeout(timeout + 60_000);
      await mapEditor.openViewer(id);
      // Every topic of the file is loaded: a large map takes a while.
      await expect
        .poll(
          () =>
            mapEditor.host.evaluate((host: DesignerHost<Designer>) => {
              const designer = host.getDesigner();
              return {
                id: designer.getMindmap().getId(),
                topics: designer.getModel().getTopics().length,
              };
            }),
          { timeout },
        )
        .toEqual({ id, topics: topicsInFile(id) });
      await mapEditor.expectScreenshot(`map-${id}`, { timeout: 60_000 });
    });
  }
});
