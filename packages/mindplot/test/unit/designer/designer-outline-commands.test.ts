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

import type Topic from '../../../src/components/Topic';
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/**
 * The commands that edit a given topic rather than the selection, as the outline view does:
 * each is one undo step, lands where the map draws it, and does nothing on a read-only map.
 *
 *   C
 *   ├── R1 (right), collapsed: R1a, R1b
 *   ├── L1 (left): L1a
 *   └── R2 (right), bold
 */
const MAP = `<map name="outline" version="tango">
<topic id="0" central="true" text="C">
  <topic id="1" text="R1" order="0" shrink="true">
    <topic id="11" text="R1a" order="0"/>
    <topic id="12" text="R1b" order="1"/>
  </topic>
  <topic id="2" text="L1" order="1"><topic id="21" text="L1a" order="0"/></topic>
  <topic id="3" text="R2" order="2" fontStyle=";;;bold;;"/>
</topic>
</map>`;
const EXPANDED = MAP.replace(' shrink="true"', '');
const TREE = EXPANDED.replace('version="tango"', 'version="tango" layout="tree"');

const harnesses: Harness[] = [];

const open = async (xml = MAP, mode: 'edition-owner' | 'edition-viewer' = 'edition-owner') => {
  const harness = await buildDesigner(
    xml,
    document.body.appendChild(document.createElement('div')),
    mode,
  );
  harnesses.push(harness);
  return harness;
};

afterEach(() => {
  harnesses.splice(0).forEach((harness) => harness.designer.dispose());
  document.body.innerHTML = '';
});

/** Counts the undo steps the designer records from now on. */
const countSteps = (harness: Harness): (() => number) => {
  let steps = 0;
  harness.designer.addEvent('modelUpdate', () => {
    steps += 1;
  });
  return () => steps;
};

const text = (topic: Topic) => topic.getModel().getText();

/** The texts of the children of `parent` on one side, top to bottom as the map draws them. */
const column = (harness: Harness, parentId: number, side: 'right' | 'left' = 'right') =>
  harness
    .topic(parentId)
    .getChildren()
    .filter((child) => (side === 'right' ? child.getPosition().x > 0 : child.getPosition().x < 0))
    .sort((a, b) => a.getPosition().y - b.getPosition().y)
    .map(text);

/** The texts of the children of `parent`, left to right as a tree draws them. */
const row = (harness: Harness, parentId: number) =>
  harness
    .topic(parentId)
    .getChildren()
    .sort((a, b) => a.getPosition().x - b.getPosition().x)
    .map(text);

const selectedIds = (harness: Harness) =>
  harness.designer
    .getModel()
    .filterSelectedTopics()
    .map((topic) => topic.getId());

describe('Designer.addChildTopic', () => {
  it('adds a child with its text, selected, in one undo step', async () => {
    const harness = await open(EXPANDED);
    const before = harness.save();
    const steps = countSteps(harness);

    const id = harness.designer.addChildTopic(harness.topic(2), 'New');

    expect(id).toBeDefined();
    const added = harness.topic(id!);
    expect(text(added)).toBe('New');
    expect(added.getParent()?.getId()).toBe(2);
    expect(column(harness, 2, 'left')).toEqual(['L1a', 'New']);
    expect(selectedIds(harness)).toEqual([id]);
    expect(steps()).toBe(1);

    harness.designer.undo();
    expect(harness.designer.getModel().findTopicById(id!)).toBeUndefined();
    expect(harness.save()).toBe(before);
  });

  it('opens a collapsed parent in the same undo step, and closes it on undo', async () => {
    const harness = await open();
    expect(harness.topic(11).isVisible()).toBe(false);

    const id = harness.designer.addChildTopic(harness.topic(1), 'New');

    expect(harness.topic(1).areChildrenShrunken()).toBe(false);
    expect(harness.topic(id!).isVisible()).toBe(true);
    expect(harness.topic(11).isVisible()).toBe(true);

    harness.designer.undo();
    expect(harness.topic(1).areChildrenShrunken()).toBe(true);
    expect(harness.topic(11).isVisible()).toBe(false);
  });
});

describe('Designer.addSiblingTopic', () => {
  it('adds a sibling right after the topic', async () => {
    const harness = await open(EXPANDED);

    const id = harness.designer.addSiblingTopic(harness.topic(11), { text: 'New' });

    expect(harness.topic(id!).getParent()?.getId()).toBe(1);
    expect(column(harness, 1)).toEqual(['R1a', 'New', 'R1b']);
    expect(selectedIds(harness)).toEqual([id]);
  });

  it('adds a sibling right before the topic', async () => {
    const harness = await open(EXPANDED);

    harness.designer.addSiblingTopic(harness.topic(11), { before: true, text: 'New' });

    expect(column(harness, 1)).toEqual(['New', 'R1a', 'R1b']);
  });

  it('keeps a first-level sibling on the side of its topic, before or after it', async () => {
    const harness = await open(EXPANDED);

    harness.designer.addSiblingTopic(harness.topic(1), { text: 'After R1' });
    harness.designer.addSiblingTopic(harness.topic(3), { before: true, text: 'Before R2' });
    harness.designer.addSiblingTopic(harness.topic(2), { before: true, text: 'Before L1' });

    expect(column(harness, 0, 'right')).toEqual(['R1', 'After R1', 'Before R2', 'R2']);
    expect(column(harness, 0, 'left')).toEqual(['Before L1', 'L1']);
  });

  it('adds next to the topic in a tree, before or after it', async () => {
    const harness = await open(TREE);

    harness.designer.addSiblingTopic(harness.topic(1), { text: 'After R1' });
    harness.designer.addSiblingTopic(harness.topic(3), { before: true, text: 'Before R2' });

    expect(row(harness, 0)).toEqual(['R1', 'After R1', 'L1', 'Before R2', 'R2']);
  });

  it('adds a child to the central topic, which has no siblings', async () => {
    const harness = await open(EXPANDED);

    const id = harness.designer.addSiblingTopic(harness.topic(0), { text: 'New' });

    expect(harness.topic(id!).getParent()?.getId()).toBe(0);
  });

  it('is undone in one step and redone with its text', async () => {
    const harness = await open(EXPANDED);
    const before = harness.save();
    const steps = countSteps(harness);

    const id = harness.designer.addSiblingTopic(harness.topic(11), { text: 'New' })!;
    expect(steps()).toBe(1);

    harness.designer.undo();
    expect(harness.save()).toBe(before);

    harness.designer.redo();
    expect(text(harness.topic(id))).toBe('New');
    expect(column(harness, 1)).toEqual(['R1a', 'New', 'R1b']);
  });
});

describe('Designer.renameTopic', () => {
  it('changes the text in one undo step, and undo brings it back', async () => {
    const harness = await open();
    const steps = countSteps(harness);

    expect(harness.designer.renameTopic(harness.topic(2), 'Left')).toBe(true);

    expect(text(harness.topic(2))).toBe('Left');
    expect(harness.save()).toContain('text="Left"');
    expect(steps()).toBe(1);

    harness.designer.undo();
    expect(text(harness.topic(2))).toBe('L1');
  });

  it('keeps the font of the topic', async () => {
    const harness = await open();

    harness.designer.renameTopic(harness.topic(3), 'Second');

    expect(harness.topic(3).getFontWeight()).toBe('bold');
    expect(harness.save()).toMatch(/<topic[^>]*text="Second"[^>]*fontStyle=";;;bold;;"/);
  });

  it('clears the text of a blank one', async () => {
    const harness = await open();

    expect(harness.designer.renameTopic(harness.topic(2), '   ')).toBe(true);

    expect(text(harness.topic(2))).toBeUndefined();
    expect(harness.save()).not.toContain('text="L1"');
  });

  it('records no step when the text is the same', async () => {
    const harness = await open();
    const steps = countSteps(harness);

    expect(harness.designer.renameTopic(harness.topic(2), 'L1')).toBe(false);
    expect(steps()).toBe(0);
  });
});

describe('Designer.setBranchCollapsed', () => {
  it('collapses and expands a branch, one undo step each', async () => {
    const harness = await open(EXPANDED);
    const steps = countSteps(harness);

    expect(harness.designer.setBranchCollapsed(harness.topic(1), true)).toBe(true);
    expect(harness.topic(11).isVisible()).toBe(false);
    expect(harness.save()).toContain('shrink="true"');

    expect(harness.designer.setBranchCollapsed(harness.topic(1), false)).toBe(true);
    expect(harness.topic(11).isVisible()).toBe(true);
    expect(steps()).toBe(2);

    harness.designer.undo();
    expect(harness.topic(11).isVisible()).toBe(false);
  });

  it('records no step for a branch already so, a leaf or the central topic', async () => {
    const harness = await open();
    const steps = countSteps(harness);

    expect(harness.designer.setBranchCollapsed(harness.topic(1), true)).toBe(false);
    expect(harness.designer.setBranchCollapsed(harness.topic(3), true)).toBe(false);
    expect(harness.designer.setBranchCollapsed(harness.topic(0), true)).toBe(false);
    expect(steps()).toBe(0);
  });
});

describe('Designer.deleteTopics', () => {
  it('deletes the topics with their branches in one undo step', async () => {
    const harness = await open(EXPANDED);
    const before = harness.save();
    const steps = countSteps(harness);

    expect(harness.designer.deleteTopics([harness.topic(1), harness.topic(3)])).toBe(true);

    const model = harness.designer.getModel();
    [1, 11, 12, 3].forEach((id) => expect(model.findTopicById(id)).toBeUndefined());
    expect(model.findTopicById(2)).toBeDefined();
    expect(steps()).toBe(1);

    harness.designer.undo();
    expect(harness.save()).toBe(before);
  });

  it('never deletes the central topic', async () => {
    const harness = await open();
    const steps = countSteps(harness);

    expect(harness.designer.deleteTopics([harness.topic(0)])).toBe(false);
    expect(steps()).toBe(0);

    harness.designer.deleteTopics([harness.topic(0), harness.topic(3)]);
    expect(harness.designer.getModel().findTopicById(0)).toBeDefined();
    expect(harness.designer.getModel().findTopicById(3)).toBeUndefined();
  });
});

describe('Designer.addBranchesAfter', () => {
  const PASTED = [
    {
      text: 'P1',
      children: [
        { text: 'P1a', children: [] },
        { text: 'P1b', children: [] },
      ],
    },
    { text: 'P2', children: [] },
  ];

  it('adds the branches right after the topic, in order, with their children', async () => {
    const harness = await open(EXPANDED);
    const before = harness.save();
    const steps = countSteps(harness);

    const ids = harness.designer.addBranchesAfter(harness.topic(11), PASTED);

    expect(ids).toHaveLength(2);
    expect(column(harness, 1)).toEqual(['R1a', 'P1', 'P2', 'R1b']);
    const p1 = harness.topic(ids[0]!);
    expect(
      p1
        .getChildren()
        .sort((a, b) => a.getPosition().y - b.getPosition().y)
        .map(text),
    ).toEqual(['P1a', 'P1b']);
    expect(steps()).toBe(1);

    harness.designer.undo();
    expect(harness.save()).toBe(before);
  });

  it('keeps the branches on the side of a first-level topic', async () => {
    const harness = await open(EXPANDED);

    harness.designer.addBranchesAfter(harness.topic(2), PASTED);

    expect(column(harness, 0, 'left')).toEqual(['L1', 'P1', 'P2']);
  });

  it('adds them as children of the central topic', async () => {
    const harness = await open(EXPANDED);

    const ids = harness.designer.addBranchesAfter(harness.topic(0), PASTED);

    ids.forEach((id) => expect(harness.topic(id).getParent()?.getId()).toBe(0));
  });
});

describe('Designer.moveTopicInTree, outdent', () => {
  it('puts the topic right after its old parent, on its side', async () => {
    const harness = await open(EXPANDED);

    harness.designer.moveTopicInTree(harness.topic(11), 'outdent');

    expect(harness.topic(11).getParent()?.getId()).toBe(0);
    expect(column(harness, 0, 'right')).toEqual(['R1', 'R1a', 'R2']);

    harness.designer.moveTopicInTree(harness.topic(21), 'outdent');
    expect(column(harness, 0, 'left')).toEqual(['L1', 'L1a']);
  });
});

describe('the outline commands on a read-only map', () => {
  it('change nothing', async () => {
    const harness = await open(EXPANDED, 'edition-viewer');
    const before = harness.save();
    const steps = countSteps(harness);
    const { designer } = harness;

    expect(designer.addChildTopic(harness.topic(1), 'New')).toBeUndefined();
    expect(designer.addSiblingTopic(harness.topic(11), { text: 'New' })).toBeUndefined();
    expect(designer.renameTopic(harness.topic(2), 'Left')).toBe(false);
    expect(designer.setBranchCollapsed(harness.topic(1), true)).toBe(false);
    expect(designer.deleteTopics([harness.topic(3)])).toBe(false);
    expect(designer.addBranchesAfter(harness.topic(3), [{ text: 'P', children: [] }])).toEqual([]);

    expect(steps()).toBe(0);
    expect(harness.save()).toBe(before);
  });
});
