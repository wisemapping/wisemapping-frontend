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
import type StickyNote from '../../../src/components/StickyNote';
import SVGExporter from '../../../src/components/export/SVGExporter';
import StickyNoteModel from '../../../src/components/model/StickyNoteModel';
import isTouchDevice from '../../../src/components/util/touchDevice';
import { buildDesigner, SAMPLE_MAP, type Harness } from '../commands/designer-harness';
import { Room } from './room';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class {},
}));

jest.mock('../../../src/components/util/touchDevice', () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

const WITH_NOTE = SAMPLE_MAP.replace(
  '</map>',
  '<sticky id="20" position="50,60" text="Buy milk" bgColor="#ff0000"/></map>',
);

const noteOf = ({ designer }: Harness, id = 20): StickyNote =>
  designer.getModel().findStickyNoteById(id)!;

const deleteButton = (note: StickyNote): Element | null =>
  note.getNode().querySelector('[test-id="delete-sticky-note"]');

const fire = (target: EventTarget, type: string, init: MouseEventInit = {}): void => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init }));
};

const press = (note: StickyNote, init: MouseEventInit = {}): void =>
  fire(note.getNode(), 'mousedown', init);

/** The workspace is not laid out in jsdom: a client pixel is a map unit. */
const usePlainMouse = ({ designer }: Harness): void => {
  jest
    .spyOn(designer.getWorkSpace().getScreenManager(), 'getWorkspaceMousePosition')
    .mockImplementation((event) => {
      const { clientX, clientY } = event as MouseEvent;
      return { x: clientX, y: clientY };
    });
};

describe('A sticky note on the canvas', () => {
  let map: Harness;

  beforeEach(async () => {
    map = await buildDesigner(WITH_NOTE);
    usePlainMouse(map);
  });

  afterEach(() => {
    map.designer.dispose();
    jest.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('is selected with a press, which leaves the topics unselected', () => {
    map.topic(1).setOnFocus(true);
    press(noteOf(map));
    fire(document, 'mouseup');
    const model = map.designer.getModel();
    expect(model.filterSelectedStickyNotes()).toEqual([noteOf(map)]);
    expect(model.filterSelectedTopics()).toEqual([]);
  });

  it('follows the pointer, and is saved where it is left', () => {
    press(noteOf(map), { clientX: 60, clientY: 70 });
    fire(document, 'mousemove', { clientX: 160, clientY: 40 });
    expect(noteOf(map).getBox()).toMatchObject({ x: 150, y: 30 });
    expect(map.save()).toContain('position="50,60"');
    fire(document, 'mouseup');
    expect(map.save()).toContain('position="150,30"');

    map.designer.undo();
    expect(noteOf(map).getBox()).toMatchObject({ x: 50, y: 60 });
    map.designer.redo();
    expect(noteOf(map).getBox()).toMatchObject({ x: 150, y: 30 });
  });

  it('does not move with a press that trembles', () => {
    const before = map.save();
    press(noteOf(map), { clientX: 60, clientY: 70 });
    fire(document, 'mousemove', { clientX: 62, clientY: 71 });
    fire(document, 'mouseup');
    expect(map.save()).toBe(before);
  });

  it('goes back when the drag is given up with Escape', () => {
    const before = map.save();
    press(noteOf(map), { clientX: 60, clientY: 70 });
    fire(document, 'mousemove', { clientX: 160, clientY: 40 });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fire(document, 'mouseup');
    expect(noteOf(map).getBox()).toMatchObject({ x: 50, y: 60 });
    expect(map.save()).toBe(before);
    expect(map.designer.getWorkSpace().isWorkspaceEventsEnabled()).toBe(true);
  });

  it('opens its text with a double click, and does not add a topic', () => {
    const topics = map.designer.getModel().getTopics().length;
    fire(noteOf(map).getNode(), 'dblclick');
    expect(map.designer.getTextEditor().getActiveStickyNote()).toBe(noteOf(map));
    expect(map.designer.getModel().getTopics()).toHaveLength(topics);
  });

  it('is deleted together with the topics selected', () => {
    map.topic(2).setOnFocus(true);
    noteOf(map).setOnFocus(true);
    map.designer.deleteSelectedEntities();
    expect(map.save()).not.toContain('<sticky');
    expect(map.designer.getModel().findTopicById(2)).toBeUndefined();
    map.designer.undo();
    expect(map.save()).toContain('text="Buy milk"');
    expect(map.topic(2)).toBeDefined();
  });

  it('has a button that deletes only it, while it is selected', () => {
    expect(deleteButton(noteOf(map))).toBeNull();
    map.topic(2).setOnFocus(true);
    noteOf(map).setOnFocus(true);
    const button = deleteButton(noteOf(map))!;
    fire(button, 'mousedown');
    fire(button, 'click');
    expect(map.save()).not.toContain('<sticky');
    expect(map.topic(2)).toBeDefined();

    map.designer.undo();
    expect(map.save()).toContain('text="Buy milk"');
    noteOf(map).setOnFocus(true);
    expect(deleteButton(noteOf(map))).not.toBeNull();
    noteOf(map).setOnFocus(false);
    expect(deleteButton(noteOf(map))).toBeNull();
  });

  it('brings back what was being typed when its deletion is undone', () => {
    map.designer.editStickyNote(noteOf(map), 'Half a te');
    noteOf(map).setOnFocus(true);
    fire(deleteButton(noteOf(map))!, 'click');
    expect(map.save()).not.toContain('<sticky');
    map.designer.undo();
    expect(map.save()).toContain('text="Half a te"');
  });

  it('has no delete button on a touch screen, whose bar has one', () => {
    jest.mocked(isTouchDevice).mockReturnValue(true);
    noteOf(map).setOnFocus(true);
    expect(deleteButton(noteOf(map))).toBeNull();
    jest.mocked(isTouchDevice).mockReturnValue(false);
  });

  it('is exported without its delete button', async () => {
    noteOf(map).setOnFocus(true);
    const svg = map.designer.getContainer().querySelector('svg')!;
    expect(await new SVGExporter(svg).export()).not.toContain('delete-sticky-note');
    expect(deleteButton(noteOf(map))).not.toBeNull();
  });

  it('is in the exported picture, within its bounds', async () => {
    map.designer.getActionDispatcher().moveStickyNote(20, { x: 1500, y: -900 });
    const svg = map.designer.getContainer().querySelector('svg')!;
    const exported = await new SVGExporter(svg).export();
    expect(exported).toContain('Buy milk');
    const [x = 0, y = 0, width = 0] = /viewBox="([^"]*)"/
      .exec(exported)![1]!
      .split(/ +/)
      .map(Number);
    expect(y).toBeLessThan(-900);
    expect(x + width).toBeGreaterThan(1500 + noteOf(map).getBox().width);
  });

  it('goes back to the usual colour', () => {
    noteOf(map).setOnFocus(true);
    map.designer.changeStickyNoteColor(undefined);
    expect(map.save()).not.toContain('bgColor');
  });

  it('is added empty, selected, with its text open', () => {
    map.designer.addStickyNote();
    const [added, ...others] = map.designer.getModel().filterSelectedStickyNotes();
    expect(others).toEqual([]);
    expect(added).not.toBe(noteOf(map));
    expect(map.designer.getTextEditor().getActiveStickyNote()).toBe(added);
  });
});

describe('A sticky note of a map that is only viewed', () => {
  it('is shown, and takes no change', async () => {
    const container = document.body.appendChild(document.createElement('div'));
    const map = await buildDesigner(WITH_NOTE, container, 'viewonly-public');
    const before = map.save();
    const note = noteOf(map);
    press(note);
    note.setOnFocus(true);
    expect(deleteButton(note)).toBeNull();
    fire(document, 'mousemove', { clientX: 200, clientY: 200 });
    fire(document, 'mouseup');
    fire(note.getNode(), 'dblclick');
    map.designer.addStickyNote();
    expect(map.save()).toBe(before);
    expect(map.designer.getTextEditor().getActiveStickyNote()).toBeUndefined();
    map.designer.dispose();
  });
});

describe('A sticky note that two people change', () => {
  const people = async () => {
    const room = new Room(WITH_NOTE);
    return { room, ana: await room.join(1), leo: await room.join(2) };
  };

  it('keeps what each one changed', async () => {
    const { room, ana, leo } = await people();
    ana.act(() => ana.actions().changeTextToStickyNote(20, 'Buy bread'));
    leo.act(() => leo.actions().moveStickyNote(20, { x: 300, y: 10 }));
    ana.act(() => ana.actions().addStickyNote(new StickyNoteModel({ x: 1, y: 2 })));
    await room.settle();
    room.expectSame();
    const xml = leo.map.save();
    expect(xml).toContain('text="Buy bread"');
    expect(xml).toContain('position="300,10"');
    expect(leo.map.designer.getModel().getStickyNotes()).toHaveLength(2);
  });

  it('keeps the text being typed while the other moves it', async () => {
    const { room, ana, leo } = await people();
    ana.act((map) => map.designer.editStickyNote(noteOf(map), 'Half a te'));
    leo.act(() => leo.actions().moveStickyNote(20, { x: 300, y: 10 }));
    await room.settle();
    const note = noteOf(ana.map);
    expect(ana.map.designer.getTextEditor().getActiveStickyNote()).toBe(note);
    expect(note.getBox()).toMatchObject({ x: 300, y: 10 });
    ana.act((map) => map.designer.commitTextEdit());
    await room.settle();
    room.expectSame();
    expect(leo.map.save()).toContain('text="Half a te"');
  });

  it('closes the text when the other deletes it', async () => {
    const { room, ana, leo } = await people();
    ana.act((map) => map.designer.editStickyNote(noteOf(map), 'Half a te'));
    leo.act(() => leo.actions().deleteEntities([], [], [20]));
    await room.settle();
    expect(ana.map.designer.getTextEditor().getActiveStickyNote()).toBeUndefined();
    room.expectSame();
    expect(ana.map.save()).not.toContain('<sticky');
  });
});
