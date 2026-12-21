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

import ChangeLayoutCommand from '../../../src/components/commands/ChangeLayoutCommand';
import ChangeThemeCommand from '../../../src/components/commands/ChangeThemeCommand';
import CommandContext from '../../../src/components/CommandContext';
import { buildDesigner, SAMPLE_MAP } from './designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

describe('ChangeThemeCommand undo/redo', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('changes the theme, and undo restores the previous one in the saved map', async () => {
    const { designer, save } = await buildDesigner();
    const before = save();
    expect(designer.getMindmap().getTheme()).toBe('classic');

    designer.changeTheme('ocean');
    const after = save();
    expect(designer.getMindmap().getTheme()).toBe('ocean');
    expect(after).toContain('theme="ocean"');

    designer.undo();
    expect(designer.getMindmap().getTheme()).toBe('classic');
    expect(save()).toEqual(before);

    designer.redo();
    expect(designer.getMindmap().getTheme()).toBe('ocean');
    expect(save()).toEqual(after);
  });

  it('undoes two theme changes one at a time', async () => {
    const { designer } = await buildDesigner();
    designer.changeTheme('robot');
    designer.changeTheme('sunrise');

    designer.undo();
    expect(designer.getMindmap().getTheme()).toBe('robot');
    designer.undo();
    expect(designer.getMindmap().getTheme()).toBe('classic');
  });

  it('refuses to be applied, or undone, twice in a row', async () => {
    const { designer } = await buildDesigner();
    const context = new CommandContext(designer);
    const command = new ChangeThemeCommand('prism');

    expect(() => command.undoExecute(context)).toThrow('undo can not be applied');
    command.execute(context);
    expect(() => command.execute(context)).toThrow('two times in a row');
    command.undoExecute(context);
    expect(designer.getMindmap().getTheme()).toBe('classic');
    expect(() => command.undoExecute(context)).toThrow('undo can not be applied');
  });
});

describe('ChangeLayoutCommand undo/redo', () => {
  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('switches to the tree layout, and undo goes back to the mind map layout', async () => {
    const { designer, save, topic } = await buildDesigner();
    const before = save();
    expect(designer.getLayout()).toBe('mindmap');
    expect(topic(1).getOrientation()).toBe('horizontal');

    designer.changeLayout('tree');
    const after = save();
    expect(designer.getLayout()).toBe('tree');
    expect(after).toContain('layout="tree"');
    // Every topic follows the layout orientation, floating ones included.
    expect(topic(1).getOrientation()).toBe('vertical');
    expect(topic(5).getOrientation()).toBe('vertical');

    designer.undo();
    expect(designer.getLayout()).toBe('mindmap');
    expect(topic(1).getOrientation()).toBe('horizontal');
    expect(save()).toEqual(before);

    designer.redo();
    expect(designer.getLayout()).toBe('tree');
    expect(save()).toEqual(after);
  });

  // Orders of T0, T1...: even is the right side of the mind map, odd the left one.
  describe.each([
    ['two on each side', [0, 1, 2, 3]],
    ['all on the right', [0, 2, 4, 6]],
    ['all on the left', [1, 3, 5, 7]],
    ['three on the right, one on the left', [0, 2, 4, 1]],
    ['one on the right, three on the left', [1, 3, 0, 5]],
  ])('on a mind map with its main topics %s', (_name, orders) => {
    const FIRST_ID = 10;
    const MAP = `<map name="sides" version="tango"><topic id="0" central="true" text="C">${orders
      .map(
        (order, index) =>
          `<topic id="${FIRST_ID + index}" order="${order}" text="T${index}" position="${order % 2 === 0 ? 200 : -200},0"><topic id="${FIRST_ID * 10 + index}" order="0" text="Child" position="0,0"/></topic>`,
      )
      .join('')}</topic></map>`;

    it.each(['tree', 'list'] as const)('undoing a change to the %s', async (layout) => {
      const { designer, save, topic } = await buildDesigner(MAP);
      const main = () =>
        orders.map((_, index) => ({
          order: topic(FIRST_ID + index).getOrder(),
          position: topic(FIRST_ID + index).getPosition(),
        }));
      const before = { xml: save(), main: main() };
      expect(before.main.map(({ order }) => order)).toEqual(orders);

      designer.changeLayout(layout);
      const after = save();
      designer.undo();
      // The side and the place of every topic, on the canvas and in the saved map.
      expect(main()).toEqual(before.main);
      expect(save()).toEqual(before.xml);

      designer.redo();
      expect(save()).toEqual(after);
      designer.undo();
      expect(save()).toEqual(before.xml);
    });

    it('undoing one change after the other', async () => {
      const { designer, save } = await buildDesigner(MAP);
      const saved = [save()];
      (['tree', 'list', 'mindmap', 'list'] as const).forEach((layout) => {
        designer.changeLayout(layout);
        saved.push(save());
      });
      for (const expected of saved.reverse().slice(1)) {
        designer.undo();
        expect(save()).toEqual(expected);
      }
    });

    it('undoing the change after the edits made in the new layout', async () => {
      const { designer, save, topic } = await buildDesigner(MAP);
      const before = save();
      designer.changeLayout('list');
      const dispatcher = designer.getActionDispatcher();
      dispatcher.dragTopic(FIRST_ID, topic(FIRST_ID).getPosition(), 3, topic(0));
      dispatcher.deleteEntities([FIRST_ID + 1], []);

      designer.undo();
      designer.undo();
      designer.undo();
      expect(save()).toEqual(before);
    });
  });

  it.each([
    ['mindmap', 'horizontal'],
    ['tree', 'vertical'],
  ] as const)('switches from %s to the list, and back with undo', async (from, orientation) => {
    const xml = SAMPLE_MAP.replace('version="tango"', `version="tango" layout="${from}"`);
    const { designer, save, topic } = await buildDesigner(xml);
    const before = save();

    designer.changeLayout('list');
    const after = save();
    expect(designer.getLayout()).toBe('list');
    expect(after).toContain('layout="list"');
    [0, 1, 2, 5].forEach((id) => expect(topic(id).getOrientation()).toBe('indented'));

    designer.undo();
    expect(designer.getLayout()).toBe(from);
    [0, 1, 2, 5].forEach((id) => expect(topic(id).getOrientation()).toBe(orientation));
    expect(save()).toEqual(before);

    designer.redo();
    expect(save()).toEqual(after);
  });

  it('refuses to be applied, or undone, twice in a row', async () => {
    const { designer } = await buildDesigner();
    const context = new CommandContext(designer);
    const command = new ChangeLayoutCommand('tree');

    expect(() => command.undoExecute(context)).toThrow('undo can not be applied');
    command.execute(context);
    expect(() => command.execute(context)).toThrow('two times in a row');
    command.undoExecute(context);
    expect(designer.getLayout()).toBe('mindmap');
    expect(() => command.undoExecute(context)).toThrow('undo can not be applied');
  });
});
