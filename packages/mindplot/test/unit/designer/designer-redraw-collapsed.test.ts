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
import type { LayoutType } from '../../../src/components/layout/LayoutType';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

const MAP = [
  '<map name="collapsed" version="tango">',
  '  <topic id="0" central="true" text="Central">',
  '    <topic id="1" text="Closed" order="0" shrink="true">',
  '      <topic id="2" text="Hidden" order="0">',
  '        <topic id="3" text="Deeper" order="0"/>',
  '      </topic>',
  '      <topic id="4" text="With emoji" order="1" imageEmoji="🚀"/>',
  '      <topic id="6" text="With icon" order="2"><icon id="flag_blue"/></topic>',
  '    </topic>',
  '    <topic id="5" text="Open" order="1"/>',
  '  </topic>',
  '</map>',
].join('\n');
const HIDDEN = [2, 3, 4, 6];

/** What each topic draws: its elements the canvas shows, an attribute away from being hidden. */
const setup = async () => {
  const harness = await buildDesigner(MAP);
  const native = (id: number): Element =>
    (harness.topic(id).get2DElement() as unknown as { peer: { _native: Element } }).peer._native;
  const shownTexts = (id: number): string[] =>
    Array.from(native(id).querySelectorAll('text'))
      .filter((text) => text.getAttribute('visibility') === 'visible')
      .map((text) => text.textContent ?? '');
  return { ...harness, shownTexts };
};

// A change of the layout or the theme redraws every topic, the ones of a collapsed branch too.
describe('Redrawing a map with a collapsed branch', () => {
  it.each(['tree', 'list', 'timeline', 'fishbone'] as LayoutType[])(
    'keeps its topics hidden on a change to the %s, its undo and its redo',
    async (layout) => {
      const { designer, shownTexts } = await setup();
      const steps = [
        () => designer.changeLayout(layout),
        () => designer.undo(),
        () => designer.redo(),
      ];
      HIDDEN.forEach((id) => expect(shownTexts(id)).toEqual([]));
      steps.forEach((step) => {
        step();
        HIDDEN.forEach((id) => expect(shownTexts(id)).toEqual([]));
        expect(shownTexts(5)).toEqual(['Open']);
        expect(shownTexts(1)).toEqual(['Closed']);
      });
    },
  );

  it('keeps its topics hidden on a change of the theme variant', async () => {
    const { designer, shownTexts } = await setup();
    designer.setThemeVariant('dark');
    HIDDEN.forEach((id) => expect(shownTexts(id)).toEqual([]));
    expect(shownTexts(5)).toEqual(['Open']);
  });

  it('shows them, emoji included, when the branch is expanded in the new layout', async () => {
    const { designer, shownTexts } = await setup();
    designer.changeLayout('tree');
    designer.getActionDispatcher().shrinkBranch([1], false);
    expect(shownTexts(2)).toEqual(['Hidden']);
    expect(shownTexts(3)).toEqual(['Deeper']);
    expect(shownTexts(4).sort()).toEqual(['With emoji', '🚀'].sort());
    expect(shownTexts(6)).toEqual(['With icon']);
  });
});
