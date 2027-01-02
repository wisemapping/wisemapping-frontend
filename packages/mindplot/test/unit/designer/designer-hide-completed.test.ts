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
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';
import type { LayoutType } from '../../../src/components/layout/LayoutType';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

const task = (progress: number) => `<task progress="${progress}"/>`;

/**
 * C (0) ── P (1) ── A (2), Done (3) ── Detail (4), B (5); C ── Q (6). A relationship goes from
 * Detail to Q.
 */
const buildMap = (layout: LayoutType = 'mindmap', done = true, collapsed = false): string => {
  const doneTopic = `<topic id="3" text="Done" position="300,0" order="1">${task(100)}
    <topic id="4" text="Detail" position="400,0" order="0"/></topic>`;
  const relationship = '<relationship srcTopicId="4" destTopicId="6" lineType="3"/>';
  return `<map name="tasks" version="tango" layout="${layout}"><topic id="0" central="true" text="C">
  <topic id="1" text="P" position="200,0" order="0"${collapsed ? ' shrink="true"' : ''}>
    <topic id="2" text="A" position="300,-50" order="0">${task(0)}</topic>
    ${done ? doneTopic : ''}
    <topic id="5" text="B" position="300,50" order="${done ? 2 : 1}">${task(50)}</topic>
  </topic>
  <topic id="6" text="Q" position="-200,0" order="1"/>
</topic>${done ? relationship : ''}</map>`;
};

const ALL = [0, 1, 2, 3, 4, 5, 6];
const visible = ({ topic }: Harness): number[] => ALL.filter((id) => topic(id).isVisible());

const clickOnTask = ({ topic }: Harness, id: number) =>
  topic(id)
    .get2DElement()
    .getNode()
    .querySelector('[test-id="topic-task-icon"]')!
    .dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('hiding the finished topics', () => {
  it('hides them with their branches and relationships, and shows them again', async () => {
    const harness = await buildDesigner(buildMap());
    const { designer, topic } = harness;
    const before = ALL.map((id) => topic(id).getPosition());
    const [relationship] = topic(4).getRelationships();
    expect(designer.countCompletedTopics()).toBe(1);

    designer.setCompletedHidden(true);
    expect(visible(harness)).toEqual([0, 1, 2, 5, 6]);
    expect(topic(3).getOutgoingLine()?.isVisible()).toBe(false);
    expect(relationship?.isVisible()).toBe(false);

    designer.setCompletedHidden(false);
    expect(visible(harness)).toEqual(ALL);
    expect(topic(3).getOutgoingLine()?.isVisible()).toBe(true);
    expect(relationship?.isVisible()).toBe(true);
    expect(ALL.map((id) => topic(id).getPosition())).toEqual(before);
  });

  it.each<LayoutType>(['mindmap', 'tree', 'list', 'timeline', 'fishbone'])(
    'gives them no room in the %s layout, as if they were not there',
    async (layout) => {
      const { designer, topic } = await buildDesigner(buildMap(layout));
      const without = await buildDesigner(buildMap(layout, false));
      designer.setCompletedHidden(true);
      [0, 1, 2, 5, 6].forEach((id) => {
        const { x, y } = topic(id).getPosition();
        const expected = without.topic(id).getPosition();
        expect({ id, x, y }).toEqual({
          id,
          x: expect.closeTo(expected.x, 0),
          y: expect.closeTo(expected.y, 0),
        });
      });
    },
  );

  it('is not a change of the map', async () => {
    const { designer, save } = await buildDesigner(buildMap());
    const structure = () => save().replace(/ position="[^"]*"/g, '');
    const before = structure();
    const update = jest.fn();
    const change = jest.fn();
    designer.addEvent('modelUpdate', update);
    designer.addEvent('completedHidden', change);
    designer.setCompletedHidden(true);
    designer.setCompletedHidden(true);
    expect(structure()).toBe(before);
    expect(update).not.toHaveBeenCalled();
    expect(change.mock.calls).toEqual([[{ hidden: true }]]);
  });

  it('hides a topic as it is finished, unselecting it, and undo brings it back', async () => {
    const harness = await buildDesigner(buildMap());
    const { designer, topic } = harness;
    designer.setCompletedHidden(true);
    designer.deselectAll();
    topic(5).setOnFocus(true);
    clickOnTask(harness, 5);
    clickOnTask(harness, 5);
    expect(topic(5).isVisible()).toBe(false);
    expect(topic(5).isOnFocus()).toBe(false);
    designer.undo();
    expect(topic(5).isVisible()).toBe(true);
  });

  it('keeps them hidden when their branch is collapsed and expanded', async () => {
    const harness = await buildDesigner(buildMap());
    const { designer } = harness;
    designer.setCompletedHidden(true);
    designer.collapseAllNodes();
    expect(visible(harness)).toEqual([0, 1, 6]);
    designer.expandAllNodes();
    expect(visible(harness)).toEqual([0, 1, 2, 5, 6]);
  });

  it('does not show what a collapsed branch hides', async () => {
    const harness = await buildDesigner(buildMap('mindmap', true, true));
    harness.designer.setCompletedHidden(true);
    harness.designer.setCompletedHidden(false);
    expect(visible(harness)).toEqual([0, 1, 6]);
  });

  it('shows them again to go to one of them', async () => {
    const harness = await buildDesigner(buildMap());
    harness.designer.setCompletedHidden(true);
    harness.designer.revealNode(harness.topic(4));
    expect(harness.designer.isCompletedHidden()).toBe(false);
    expect(harness.topic(4).isVisible()).toBe(true);
    expect(harness.topic(4).isOnFocus()).toBe(true);
  });

  it('leaves them out of a selection of everything', async () => {
    const { designer, topic } = await buildDesigner(buildMap());
    designer.setCompletedHidden(true);
    designer.selectAll();
    expect(ALL.filter((id) => topic(id).isOnFocus())).toEqual([0, 1, 2, 5, 6]);
  });

  it('moves a topic past the ones that are shown', async () => {
    const { designer, topic } = await buildDesigner(buildMap());
    designer.setCompletedHidden(true);
    designer.moveTopicInTree(topic(5), 'up');
    expect(topic(5).getOrder()).toBe(0);
    expect(topic(2).getOrder()).toBe(1);
    expect(topic(3).getOrder()).toBe(2);
  });

  it.each<LayoutType>(['mindmap', 'tree', 'list', 'timeline', 'fishbone'])(
    'drops a topic after the shown one before it in the %s layout',
    async (layout) => {
      const { designer, topic } = await buildDesigner(buildMap(layout));
      designer.setCompletedHidden(true);
      const { x, y } = topic(5).getPosition();
      const after = { x: x + (layout === 'tree' ? 5 : 0), y: y + (layout === 'tree' ? 0 : 5) };
      const { order } = designer._eventBussDispatcher.getLayoutManager().predict(1, 6, after);
      expect(order).toBe(3);
      const between = {
        x: (topic(2).getPosition().x + x) / 2,
        y: (topic(2).getPosition().y + y) / 2,
      };
      expect(designer._eventBussDispatcher.getLayoutManager().predict(1, 6, between).order).toBe(1);
    },
  );

  it('shows the whole map in a presentation, and hides them again after it', async () => {
    const harness = await buildDesigner(buildMap());
    const { designer, topic } = harness;
    designer.setCompletedHidden(true);
    const presentation = designer.startPresentation({ animate: false });
    expect(designer.isCompletedHidden()).toBe(false);
    presentation.stop();
    expect(designer.isCompletedHidden()).toBe(true);
    expect(topic(3).isVisible()).toBe(false);
  });
});
