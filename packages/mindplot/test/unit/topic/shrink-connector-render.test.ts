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

import { buildDesigner } from '../commands/designer-harness';
import type { Harness } from '../commands/designer-harness';
import type Designer from '../../../src/components/Designer';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/** Central (0) with A (1), collapsed when the map loads, and B (3), open. */
const MAP = [
  '<map name="shrink" version="tango">',
  '  <topic id="0" central="true" text="Central">',
  '    <topic id="1" text="A" position="200,0" order="0" shrink="true">',
  '      <topic id="2" text="A1" position="350,0" order="0"/>',
  '    </topic>',
  '    <topic id="3" text="B" position="-200,0" order="1">',
  '      <topic id="4" text="B1" position="-350,0" order="0"/>',
  '    </topic>',
  '  </topic>',
  '</map>',
].join('\n');

const designers: Designer[] = [];

afterEach(() => {
  designers.splice(0).forEach((designer) => designer.dispose());
  document.body.innerHTML = '';
});

const build = async (): Promise<Harness> => {
  const harness = await buildDesigner(MAP);
  designers.push(harness.designer);
  return harness;
};

/** The outline of a topic's collapse button, as drawn. */
const outlineOf = ({ topic }: Harness, id: number) => {
  const { width, color } = topic(id).getShrinkConnector()!.getStroke();
  return { width, color };
};

describe('the collapse button', () => {
  it('is drawn the same on a branch collapsed when the map loads and on an open one', async () => {
    const harness = await build();
    expect(outlineOf(harness, 1)).toEqual(outlineOf(harness, 3));
  });

  it('is drawn as it loaded after the branch is collapsed and opened again', async () => {
    const harness = await build();
    const loaded = { collapsed: outlineOf(harness, 1), open: outlineOf(harness, 3) };

    harness.designer.getActionDispatcher().shrinkBranch([3], true);
    harness.designer.getActionDispatcher().shrinkBranch([1], false);
    expect(outlineOf(harness, 3)).toEqual(loaded.collapsed);
    expect(outlineOf(harness, 1)).toEqual(loaded.open);

    harness.designer.getActionDispatcher().shrinkBranch([3], false);
    harness.designer.getActionDispatcher().shrinkBranch([1], true);
    expect(outlineOf(harness, 3)).toEqual(loaded.open);
    expect(outlineOf(harness, 1)).toEqual(loaded.collapsed);
  });

  it('is drawn as it loaded after a presentation', async () => {
    const harness = await build();
    const loaded = [outlineOf(harness, 1), outlineOf(harness, 3)];

    const presentation = harness.designer.startPresentation({ animate: false });
    presentation.goTo(presentation.getSlideCount() - 1);
    presentation.stop();
    expect([outlineOf(harness, 1), outlineOf(harness, 3)]).toEqual(loaded);
  });
});
