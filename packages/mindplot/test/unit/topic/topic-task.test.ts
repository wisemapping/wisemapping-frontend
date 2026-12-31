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
import { $msg } from '../../../src/components/Messages';
import ToolbarNotifier from '../../../src/components/model/ToolbarNotifier';
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/** C (0) ── P (1) ── A (2), B (3), Plain (4); C ── Q (5); F (6), floating. */
const buildMap = (features: Record<number, string> = {}, toCentral = true): string => {
  const f = (id: number) => features[id] ?? '';
  return `<map name="tasks" version="tango" tasksToCentral="${toCentral}"><topic id="0" central="true" text="C">${f(0)}
  <topic id="1" text="P" position="200,0" order="0">${f(1)}
    <topic id="2" text="A" position="300,-50" order="0">${f(2)}</topic>
    <topic id="3" text="B" position="300,0" order="1">${f(3)}</topic>
    <topic id="4" text="Plain" position="300,50" order="2">${f(4)}</topic>
  </topic>
  <topic id="5" text="Q" position="-200,0" order="1">${f(5)}</topic>
</topic><topic id="6" text="F" position="400,400">${f(6)}</topic></map>`;
};
const task = (progress: number) => `<task progress="${progress}"/>`;

const iconOf = ({ topic }: Harness, id: number): Element | undefined => {
  const icons = topic(id).get2DElement().getNode().querySelectorAll('[test-id="topic-task-icon"]');
  expect(icons.length).toBeLessThanOrEqual(1);
  return icons[0];
};

/** What each topic shows, as its tooltip reads: '' for a topic that is not a task. */
const shown = (harness: Harness, ids: number[] = [0, 1, 2, 3, 4, 5, 6]): string[] =>
  ids.map((id) => iconOf(harness, id)?.querySelector('title')?.textContent ?? '');

const click = (harness: Harness, id: number) =>
  iconOf(harness, id)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

const select = ({ designer, topic }: Harness, ...ids: number[]) => {
  designer.deselectAll();
  ids.forEach((id) => topic(id).setOnFocus(true));
};

describe('the tasks of a map that sums them up as far as the central topic', () => {
  it('shows the progress of its tasks, and of their parents, once loaded', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(100), 3: task(0), 6: task(60) }));
    expect(shown(harness)).toEqual(['50%', '50%', '100%', '0%', '', '', '60%']);
  });

  it('does not save the progress worked out for a parent', async () => {
    const { save } = await buildDesigner(buildMap({ 2: task(100) }));
    expect(save().match(/<task/g)).toHaveLength(1);
  });

  it('moves a task to its next step on click, and its parents with it', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(0), 3: task(100) }));
    const seen = [0, 1, 2, 3, 4].map(() => {
      click(harness, 2);
      return shown(harness, [0, 1, 2]);
    });
    expect(seen).toEqual([
      ['63%', '63%', '25%'],
      ['75%', '75%', '50%'],
      ['88%', '88%', '75%'],
      ['100%', '100%', '100%'],
      ['50%', '50%', '0%'],
    ]);
  });

  it('undoes and redoes a click, parents included', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(60) }));
    const before = harness.save();
    click(harness, 2);
    expect(shown(harness, [1, 2])).toEqual(['75%', '75%']);

    harness.designer.undo();
    expect(shown(harness, [1, 2])).toEqual(['60%', '60%']);
    expect(harness.save()).toBe(before);

    harness.designer.redo();
    expect(shown(harness, [1, 2])).toEqual(['75%', '75%']);
  });

  it('does not change on a click on the progress of a parent', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(50) }));
    const before = harness.save();
    click(harness, 1);
    expect(harness.save()).toBe(before);
  });

  it('does not change on a click in a read-only map', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(50) }), undefined, 'viewonly-public');
    const before = harness.save();
    click(harness, 2);
    expect(shown(harness, [1, 2])).toEqual(['50%', '50%']);
    expect(harness.save()).toBe(before);
  });

  it('goes back to its own progress when its task subtopics are deleted', async () => {
    const harness = await buildDesigner(buildMap({ 1: task(25), 2: task(100) }));
    expect(shown(harness, [0, 1])).toEqual(['100%', '100%']);

    select(harness, 2);
    harness.designer.deleteSelectedEntities();
    expect(shown(harness, [0, 1])).toEqual(['25%', '25%']);
    click(harness, 1);
    expect(shown(harness, [0, 1])).toEqual(['50%', '50%']);

    harness.designer.undo();
    harness.designer.undo();
    expect(shown(harness, [0, 1, 2])).toEqual(['100%', '100%', '100%']);
  });

  it('counts for its new parent when it is dragged', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(100), 3: task(0) }));
    const { designer, topic } = harness;
    designer.getActionDispatcher().dragTopic(2, { x: -300, y: 0 }, 0, topic(5));
    expect(shown(harness, [0, 1, 5])).toEqual(['50%', '0%', '100%']);

    designer.undo();
    expect(shown(harness, [0, 1, 5])).toEqual(['50%', '50%', '']);
  });

  it('is changed by the generic feature commands too', async () => {
    const harness = await buildDesigner(buildMap());
    const dispatcher = harness.designer.getActionDispatcher();
    dispatcher.addFeatureToTopic([2], 'task', { progress: '50' });
    expect(shown(harness, [1, 2])).toEqual(['50%', '50%']);

    const id = harness.topic(2).getModel().findFeatureByType('task')[0]!.getId();
    dispatcher.changeFeatureToTopic(2, id, { progress: '75' });
    expect(shown(harness, [1, 2])).toEqual(['75%', '75%']);
    dispatcher.removeFeatureFromTopic(2, id);
    expect(shown(harness, [1, 2])).toEqual(['', '']);
  });
});

describe('the tasks of a map that sums them up where there is a task', () => {
  const build = (features: Record<number, string>) => buildDesigner(buildMap(features, false));

  it('shows nothing in the topics that are not tasks', async () => {
    const harness = await build({ 2: task(100), 3: task(0) });
    expect(shown(harness)).toEqual(['', '', '100%', '0%', '', '', '']);
  });

  it('sums up two tasks in their parent once it is made a task, and no longer after', async () => {
    const harness = await build({ 2: task(100), 3: task(0) });
    const before = harness.save();
    select(harness, 1);
    harness.designer.toggleTask();
    expect(shown(harness, [0, 1, 2, 3])).toEqual(['', '50%', '100%', '0%']);
    click(harness, 3);
    expect(shown(harness, [0, 1, 2, 3])).toEqual(['', '63%', '100%', '25%']);

    harness.designer.toggleTask();
    expect(shown(harness, [0, 1, 2, 3])).toEqual(['', '', '100%', '25%']);
    [1, 2, 3].forEach(() => harness.designer.undo());
    expect(harness.save()).toBe(before);
  });

  it('sums up in the central topic the tasks of topics that are not one', async () => {
    const harness = await build({ 2: task(100), 3: task(0), 5: task(50) });
    select(harness, 0);
    harness.designer.toggleTask();
    expect(shown(harness, [0, 1])).toEqual(['50%', '']);
  });

  it('keeps a parent a task when its due date is cleared', async () => {
    const harness = await build({ 1: task(0), 2: task(100) });
    select(harness, 1);
    harness.designer.changeTask({ dueDate: '2030-01-31' });
    harness.designer.changeTask({ dueDate: undefined });
    expect(shown(harness, [1])).toEqual(['100%']);
  });

  it('changes to the central topic and back, in one step each, and is saved', async () => {
    const harness = await build({ 2: task(100), 3: task(0) });
    const before = harness.save();
    expect(before).not.toContain('tasksToCentral');
    harness.designer.setTasksToCentral(true);
    expect(shown(harness, [0, 1])).toEqual(['50%', '50%']);
    expect(harness.save()).toContain('tasksToCentral="true"');

    harness.designer.undo();
    expect(shown(harness, [0, 1])).toEqual(['', '']);
    expect(harness.save()).toBe(before);
    harness.designer.redo();
    harness.designer.setTasksToCentral(false);
    expect(harness.save()).toBe(before);
  });
});

describe('Designer.setTaskProgress', () => {
  it('gives any percentage to the selected topics, tasks or not, in one step', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(50) }));
    const before = harness.save();
    select(harness, 2, 3);

    harness.designer.setTaskProgress(65);
    expect(shown(harness, [1, 2, 3])).toEqual(['65%', '65%', '65%']);
    expect(harness.topic(1).getShownTaskProgress()).toBe(65);

    harness.designer.undo();
    expect(harness.save()).toBe(before);
    expect(harness.topic(3).getShownTaskProgress()).toBeUndefined();
  });

  it('leaves the topics worked out from their subtopics alone', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(50) }));
    select(harness, 1, 2);
    harness.designer.setTaskProgress(80);
    expect(harness.topic(1).getTask()).toBeUndefined();
    expect(shown(harness, [1, 2])).toEqual(['80%', '80%']);
  });
});

describe('Designer.toggleTask', () => {
  it('makes the selected topics tasks, then no longer tasks, in one step each', async () => {
    const harness = await buildDesigner(buildMap({ 2: task(50) }));
    const before = harness.save();
    select(harness, 2, 3);

    // A already is one: it keeps its progress.
    harness.designer.toggleTask();
    expect(shown(harness, [1, 2, 3])).toEqual(['25%', '50%', '0%']);
    harness.designer.toggleTask();
    expect(shown(harness, [1, 2, 3])).toEqual(['', '', '']);

    harness.designer.undo();
    expect(shown(harness, [1, 2, 3])).toEqual(['25%', '50%', '0%']);
    harness.designer.undo();
    expect(harness.save()).toBe(before);
  });

  it('leaves the topics worked out from their subtopics alone, and says so', async () => {
    const notify = jest.spyOn(ToolbarNotifier, 'show').mockImplementation(() => {});
    const harness = await buildDesigner(buildMap({ 2: task(50) }));
    const before = harness.save();
    select(harness, 1);
    harness.designer.toggleTask();
    expect(harness.save()).toBe(before);
    expect(notify).toHaveBeenCalledWith($msg('TASK_PROGRESS_IS_DERIVED'), true);
    notify.mockRestore();
  });

  it('does nothing without a selection', async () => {
    const harness = await buildDesigner(buildMap());
    const before = harness.save();
    harness.designer.deselectAll();
    harness.designer.toggleTask();
    expect(harness.save()).toBe(before);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }])(
    'has a shortcut: %p+Shift+9',
    async (modifier) => {
      const harness = await buildDesigner(buildMap());
      harness.designer.getContainer().dispatchEvent(new MouseEvent('mouseenter'));
      select(harness, 2);
      document.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: '(',
          keyCode: 57,
          shiftKey: true,
          bubbles: true,
          ...modifier,
        }),
      );
      expect(shown(harness, [1, 2])).toEqual(['0%', '0%']);
    },
  );
});

describe('the progress icons of the icon gallery', () => {
  it('set the progress of the task instead of adding an icon', async () => {
    const harness = await buildDesigner(buildMap());
    select(harness, 2);
    harness.designer.addIconType('image', 'task_25');
    harness.designer.addIconType('image', 'task_75');
    harness.designer.addIconType('image', 'flag_blue');

    const features = harness.topic(2).getModel().getFeatures();
    expect(features.map((f) => [f.getType(), f.getAttributes()])).toEqual([
      ['task', { progress: '75' }],
      ['icon', { id: 'flag_blue' }],
    ]);
    expect(shown(harness, [0, 1, 2])).toEqual(['75%', '75%', '75%']);
  });
});
