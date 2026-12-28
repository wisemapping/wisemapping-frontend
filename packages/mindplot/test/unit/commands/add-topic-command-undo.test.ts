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

import { buildDesigner } from './designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

// A is collapsed: its child A1 is hidden.
const MAP = [
  '<map name="collapsed" version="tango">',
  '  <topic id="0" central="true" text="Central">',
  '    <topic id="1" text="A" position="200,-50" order="0" shrink="true">',
  '      <topic id="2" text="A1" position="350,-50" order="0"/>',
  '    </topic>',
  '    <topic id="3" text="B" position="-200,50" order="1"/>',
  '  </topic>',
  '</map>',
].join('\n');

/**
 * Adding a topic under a collapsed parent expands the parent so the new topic
 * is visible, and that is part of the same undo step as the add.
 */
/** A topic that hangs from no other has no order among its siblings: what it says means nothing. */
const withoutFloatingOrders = (xml: string): string =>
  xml.replace(/(<\/topic>|<map[^>]*>)(<topic position="[^"]*") order="\d+"/g, '$1$2');

describe('AddTopicCommand undo/redo', () => {
  const createChild = (designer: Awaited<ReturnType<typeof buildDesigner>>['designer']) => {
    const model = designer.getMindmap().createNode('MainTopic');
    model.setText('A2');
    model.setPosition(350, 0);
    model.setOrder(1);
    return model;
  };

  it('expands a collapsed parent, and one undo collapses it again', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    expect(topic(1).areChildrenShrunken()).toBe(true);
    const before = save();

    const model = createChild(designer);
    designer.getActionDispatcher().addTopics([model], [1]);
    const after = save();
    expect(topic(1).areChildrenShrunken()).toBe(false);
    expect(topic(model.getId()).getParent()?.getId()).toBe(1);

    designer.undo();
    expect(designer.getModel().findTopicById(model.getId())).toBeUndefined();
    expect(topic(1).areChildrenShrunken()).toBe(true);
    expect(save()).toEqual(before);

    designer.redo();
    expect(topic(1).areChildrenShrunken()).toBe(false);
    expect(save()).toEqual(after);
  });

  it('expands every collapsed parent once when pasting several topics', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    const before = save();

    const first = createChild(designer);
    const second = createChild(designer);
    second.setOrder(2);
    designer.getActionDispatcher().addTopics([first, second], [1, 1]);
    expect(topic(1).areChildrenShrunken()).toBe(false);

    designer.undo();
    expect(topic(1).areChildrenShrunken()).toBe(true);
    expect(save()).toEqual(before);
  });

  it('leaves an expanded parent as it was', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    const before = save();

    const model = createChild(designer);
    designer.getActionDispatcher().addTopics([model], [3]);
    expect(topic(3).areChildrenShrunken()).toBe(false);
    expect(topic(1).areChildrenShrunken()).toBe(true);

    designer.undo();
    expect(topic(3).areChildrenShrunken()).toBe(false);
    expect(save()).toEqual(before);
  });
});

/**
 * A parent that is not on the canvas any more must not fail the whole command: the other topics
 * are still added, and the one that has lost its parent is added as a floating topic (BL4-07).
 */
describe('AddTopicCommand with a missing parent', () => {
  const createTopic = (
    designer: Awaited<ReturnType<typeof buildDesigner>>['designer'],
    text: string,
  ) => {
    const model = designer.getMindmap().createNode('MainTopic');
    model.setText(text);
    model.setPosition(350, 0);
    model.setOrder(1);
    return model;
  };

  it('adds the topics whose parent exists and the others as floating topics', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { designer, save, topic } = await buildDesigner(MAP);
    const before = save();

    const child = createTopic(designer, 'Child');
    const orphan = createTopic(designer, 'Orphan');
    designer.getActionDispatcher().addTopics([child, orphan], [3, 999]);
    const after = save();

    expect(topic(child.getId()).getParent()?.getId()).toBe(3);
    expect(topic(orphan.getId()).getParent()).toBeUndefined();
    expect(
      designer
        .getMindmap()
        .getBranches()
        .map((b) => b.getId()),
    ).toContain(orphan.getId());
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('999'));

    designer.undo();
    expect(designer.getModel().findTopicById(child.getId())).toBeUndefined();
    expect(designer.getModel().findTopicById(orphan.getId())).toBeUndefined();
    expect(save()).toEqual(before);

    designer.redo();
    expect(withoutFloatingOrders(save())).toEqual(withoutFloatingOrders(after));
    warn.mockRestore();
  });

  // BL5-43: a null entry was neither connected nor added as a branch, so it was never saved.
  it('adds a topic with a null parent id as a floating topic', async () => {
    const { designer, save } = await buildDesigner(MAP);

    const child = createTopic(designer, 'Child');
    const floating = createTopic(designer, 'Floating');
    designer.getActionDispatcher().addTopics([child, floating], [3, null as unknown as number]);

    expect(
      designer
        .getMindmap()
        .getBranches()
        .map((b) => b.getId()),
    ).toContain(floating.getId());
    expect(save()).toContain('text="Floating"');
  });
});

/**
 * New Relic: "Could not find topic. Result: Filter Criteria:31". A branch pasted with its
 * children, deleted, the delete undone and then the paste undone and redone, came back without
 * its children: the delete had detached them from the models the paste kept, and its undo
 * rebuilt the topics from models of its own. A later redo naming a child then threw.
 */
describe('AddTopicCommand redo of a branch deleted and restored since', () => {
  const createBranch = (designer: Awaited<ReturnType<typeof buildDesigner>>['designer']) => {
    const mindmap = designer.getMindmap();
    const parent = mindmap.createNode('MainTopic');
    parent.setText('Pasted');
    parent.setPosition(350, 100);
    parent.setOrder(1);
    const child = mindmap.createNode('MainTopic');
    child.setText('Pasted child');
    child.setOrder(0);
    parent.append(child);
    return { parent, child };
  };

  it('brings the branch back with its children', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    const { parent, child } = createBranch(designer);
    designer.getActionDispatcher().addTopics([parent], [3]);
    const after = save();

    designer.getActionDispatcher().deleteEntities([parent.getId()], []);
    designer.undo(); // the delete
    designer.undo(); // the paste
    designer.redo(); // the paste

    expect(topic(child.getId()).getParent()?.getId()).toBe(parent.getId());
    expect(withoutFloatingOrders(save())).toEqual(withoutFloatingOrders(after));
  });

  it('redoes a later change of a pasted child', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    const { parent, child } = createBranch(designer);
    const dispatcher = designer.getActionDispatcher();
    dispatcher.addTopics([parent], [3]);
    dispatcher.changeBackgroundColorToTopic([child.getId()], '#ff0000');
    dispatcher.deleteEntities([parent.getId()], []);
    const deleted = save();

    designer.undo(); // the delete
    designer.undo(); // the colour
    designer.undo(); // the paste
    designer.redo(); // the paste
    designer.redo(); // the colour: threw "Could not find topic"
    expect(topic(child.getId()).getModel().getBackgroundColor()).toBe('#ff0000');

    designer.redo(); // the delete
    expect(save()).toEqual(deleted);
  });

  it('brings a floating branch back with its children, as a clipboard paste adds it', async () => {
    const { designer, save, topic } = await buildDesigner(MAP);
    const { parent, child } = createBranch(designer);
    designer.getActionDispatcher().addTopics([parent]);
    const after = save();

    designer.getActionDispatcher().deleteEntities([parent.getId()], []);
    designer.undo(); // the delete
    designer.undo(); // the paste
    designer.redo(); // the paste

    expect(topic(child.getId()).getParent()?.getId()).toBe(parent.getId());
    expect(withoutFloatingOrders(save())).toEqual(withoutFloatingOrders(after));
  });
});
