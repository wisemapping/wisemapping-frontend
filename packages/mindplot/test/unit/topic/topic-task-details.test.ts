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
import ElementDeleteWidget from '../../../src/components/ElementDeleteWidget';
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/** C (0) ── P (1) ── A (2), B (3). */
const buildMap = (a = '', b = '', p = ''): string =>
  `<map name="tasks" version="tango" tasksToCentral="true"><topic id="0" central="true" text="C">
  <topic id="1" text="P" position="200,0" order="0">${p}
    <topic id="2" text="A" position="300,-50" order="0">${a}</topic>
    <topic id="3" text="B" position="300,0" order="1">${b}</topic>
  </topic></topic></map>`;

const node = ({ topic }: Harness, id: number): Element => topic(id).get2DElement().getNode();

/** The tooltips of the task icons of a topic, in the order they are drawn. */
const titles = (harness: Harness, id: number): string[] =>
  [...node(harness, id).querySelectorAll('[test-id^="topic-task-"] title')].map(
    (title) => title.textContent ?? '',
  );

const isStruckThrough = (harness: Harness, id: number): boolean =>
  node(harness, id).querySelector('text[text-decoration="line-through"]') !== null;

const select = ({ designer, topic }: Harness, ...ids: number[]) => {
  designer.deselectAll();
  ids.forEach((id) => topic(id).setOnFocus(true));
};

const clickOnTask = (harness: Harness, id: number) =>
  node(harness, id)
    .querySelector('[test-id="topic-task-icon"]')!
    .dispatchEvent(new MouseEvent('click', { bubbles: true }));

afterEach(() => jest.useRealTimers());

const open = async (...tasks: string[]): Promise<Harness> => {
  // Before the map is drawn: the year of a due date shows, and takes room, only when it is not this one.
  // Only the date: the map loads with the timers.
  jest.useFakeTimers({
    now: new Date(2026, 11, 27),
    doNotFake: [
      'cancelAnimationFrame',
      'clearImmediate',
      'clearInterval',
      'clearTimeout',
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'setImmediate',
      'setInterval',
      'setTimeout',
    ],
  });
  return buildDesigner(buildMap(...tasks));
};

describe('the priority and the due date of a task', () => {
  it('are shown after its progress', async () => {
    const harness = await open('<task progress="50" priority="2" due="2026-12-28"/>');
    expect(titles(harness, 2)).toEqual(['50%', 'Priority: 2', 'Due: December 28, 2026']);
  });

  it('tell the ones that are overdue, until they are finished', async () => {
    const harness = await open('<task progress="75" due="2026-12-26"/>');
    expect(titles(harness, 2)).toEqual(['75%', 'Overdue: December 26, 2026']);
    clickOnTask(harness, 2);
    expect(titles(harness, 2)).toEqual(['100%', 'Due: December 26, 2026']);
  });

  it('take room in the topic', async () => {
    const harness = await open('<task progress="50"/>');
    const before = harness.topic(2).getSize().width;
    select(harness, 2);
    harness.designer.changeTask({ dueDate: '2026-12-28' });
    const withDate = harness.topic(2).getSize().width;
    expect(withDate).toBeGreaterThan(before);
    harness.designer.changeTask({ priority: 1 });
    expect(harness.topic(2).getSize().width).toBeGreaterThan(withDate);
  });

  it('make the selected topics tasks, in one step', async () => {
    const harness = await open('<task progress="50" due="2027-01-01"/>');
    const before = harness.save();
    select(harness, 2, 3);
    harness.designer.changeTask({ priority: 3 });
    expect(harness.save()).toContain('<task progress="50" due="2027-01-01" priority="3"/>');
    expect(harness.save()).toContain('<task progress="0" priority="3"/>');

    harness.designer.undo();
    expect(harness.save()).toBe(before);
    harness.designer.redo();
    expect(harness.topic(3).getTask()?.priority).toBe(3);
  });

  it('can be undone and redone, a due date too', async () => {
    const harness = await open('<task progress="50"/>');
    select(harness, 2);
    harness.designer.changeTask({ dueDate: '2027-01-01' });
    harness.designer.undo();
    expect(harness.topic(2).getTask()?.dueDate).toBeUndefined();
    expect(titles(harness, 2)).toEqual(['50%']);
    harness.designer.redo();
    expect(titles(harness, 2)).toEqual(['50%', 'Due: January 1, 2027']);
  });

  it('have no trash when they are hovered, nor has the progress, unlike a note', async () => {
    const show = jest.spyOn(ElementDeleteWidget.prototype, 'show').mockImplementation(() => {});
    const harness = await open('<task progress="50" priority="1" due="2027-01-01"/>');
    const topic = harness.topic(2);
    topic.addFeature(topic.getModel().createFeature('note', { text: 'hello' }));
    const hover = (testId: string) =>
      topic
        .get2DElement()
        .getNode()
        .querySelector(`[test-id="${testId}"]`)!
        .dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));

    ['topic-task-icon', 'topic-task-priority', 'topic-task-due'].forEach(hover);
    expect(show).not.toHaveBeenCalled();
    hover('topic-note-icon');
    expect(show).toHaveBeenCalledTimes(1);
    show.mockRestore();
  });

  it('come back when the removal of the task is undone', async () => {
    const harness = await open('<task progress="50" priority="1" due="2027-01-01"/>');
    const before = harness.save();
    select(harness, 2);
    harness.designer.toggleTask();
    expect(titles(harness, 2)).toEqual([]);
    harness.designer.undo();
    expect(harness.save()).toBe(before);
    expect(titles(harness, 2)).toHaveLength(3);
  });

  it('stay when the progress changes', async () => {
    const harness = await open('<task progress="0" priority="1" due="2027-01-01"/>');
    clickOnTask(harness, 2);
    expect(harness.topic(2).getTask()).toEqual({
      progress: 25,
      priority: 1,
      dueDate: '2027-01-01',
    });
  });

  it('can be given to a topic with task subtopics, and leave nothing behind', async () => {
    const harness = await open('<task progress="50"/>');
    const before = harness.save();
    select(harness, 1);
    harness.designer.changeTask({ dueDate: '2026-12-01' });
    expect(titles(harness, 1)).toEqual(['50%', 'Overdue: December 1, 2026']);
    harness.designer.changeTask({ dueDate: undefined });
    expect(titles(harness, 1)).toEqual(['50%']);
    expect(harness.save()).toBe(before);
  });

  it('do not make a topic a task when they are cleared', async () => {
    const harness = await open();
    const before = harness.save();
    select(harness, 3);
    harness.designer.changeTask({ priority: undefined });
    expect(harness.save()).toBe(before);
  });
});

describe('a finished topic', () => {
  it('is struck through, and so are its parents, but not the central topic', async () => {
    const harness = await open('<task progress="75"/>');
    expect([0, 1, 2, 3].map((id) => isStruckThrough(harness, id))).toEqual([
      false,
      false,
      false,
      false,
    ]);
    clickOnTask(harness, 2);
    expect([0, 1, 2, 3].map((id) => isStruckThrough(harness, id))).toEqual([
      false,
      true,
      true,
      false,
    ]);
    harness.designer.undo();
    expect(isStruckThrough(harness, 1)).toBe(false);
    expect(isStruckThrough(harness, 2)).toBe(false);
  });

  it('is struck through once loaded', async () => {
    const harness = await buildDesigner(buildMap('<task progress="100"/>'));
    expect(isStruckThrough(harness, 2)).toBe(true);
  });
});
