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
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { PolyLine } from '@wisemapping/web2d';
import { LineType } from '../../../src/components/LineType';
import ToolbarNotifier from '../../../src/components/model/ToolbarNotifier';
import type Topic from '../../../src/components/Topic';
import layoutStrategyOf from '../../../src/components/layout/strategy/layoutStrategyOf';
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/*
 * The timeline and the fishbone on a live designer: their lines, the arrow keys, and where a
 * dragged topic is dropped.
 */
const map = (
  layout: string,
  style = LineType.THIN_CURVED,
) => `<map name="m" version="tango" layout="${layout}">
<topic id="0" central="true" text="Central" connStyle="${style}">
  <topic id="1" text="A" order="0">
    <topic id="11" text="A1" order="0"><topic id="111" text="A1a" order="0"/></topic>
    <topic id="12" text="A2" order="1"/>
  </topic>
  <topic id="2" text="B" order="1">
    <topic id="21" text="B1" order="0"/>
    <topic id="22" text="B2" order="1"/>
  </topic>
  <topic id="3" text="C" order="2"/>
  <topic id="4" text="D" order="3" shrink="true"><topic id="41" text="D1" order="0"/></topic>
</topic>
<topic id="5" text="F" position="0,900"><topic id="51" text="F1" order="0"/></topic>
</map>`;

const harnesses: Harness[] = [];
const open = async (layout: string, style?: LineType): Promise<Harness> => {
  const harness = await buildDesigner(map(layout, style));
  harnesses.push(harness);
  harness.designer.deselectAll();
  harness.designer.getContainer().dispatchEvent(new MouseEvent('mouseenter'));
  return harness;
};

beforeEach(() => {
  jest.spyOn(ToolbarNotifier, 'show').mockImplementation(() => undefined);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  harnesses.splice(0).forEach((harness) => harness.designer.dispose());
  jest.restoreAllMocks();
});

const box = (harness: Harness, id: number) => {
  const { x, y } = harness.topic(id).getPosition();
  const { width, height } = harness.topic(id).getSize();
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
};
const lineOf = (harness: Harness, id: number) => harness.topic(id).getOutgoingLine()!;

describe('The lines', () => {
  it.each(Object.values(LineType).filter((value) => typeof value === 'number') as LineType[])(
    'of a timeline: the axis is an elbow with style %s, the lists keep it',
    async (style) => {
      const harness = await open('timeline', style);
      const isSharp = style === LineType.POLYLINE_STRAIGHT || style === LineType.POLYLINE_MIDDLE;
      [1, 2, 3, 4].forEach((id) =>
        expect(lineOf(harness, id).getLineType()).toBe(
          isSharp ? LineType.POLYLINE_STRAIGHT : LineType.POLYLINE_CURVED,
        ),
      );
      expect(lineOf(harness, 11).getLineType()).toBe(harness.topic(1).getConnectionStyle());
    },
  );

  it('of a timeline leave the axis up or down, into the line of the children', async () => {
    const harness = await open('timeline');
    const over = lineOf(harness, 1).getLine();
    expect(over.getFrom()).toMatchObject({ x: box(harness, 0).right, y: 0 });
    expect(over.getTo().y).toBe(box(harness, 1).bottom);
    expect(over.getTo().x).toBe(lineOf(harness, 11).getLine().getFrom().x);
    expect(lineOf(harness, 2).getLine().getTo().y).toBe(box(harness, 2).top);
  });

  it('of a fishbone are straight bones, with the children on them', async () => {
    const harness = await open('fishbone', LineType.THICK_CURVED);
    const bone = lineOf(harness, 1);
    expect(bone.getLineType()).toBe(LineType.POLYLINE_STRAIGHT);
    expect(bone.getLine()).toBeInstanceOf(PolyLine);
    expect(bone.getLine().getFrom()).toMatchObject({ x: box(harness, 0).left, y: 0 });
    const end = bone.getLine().getTo();
    expect(end).toMatchObject({ x: harness.topic(1).getPosition().x, y: box(harness, 1).bottom });

    const rib = lineOf(harness, 12).getLine();
    // Level, wherever the shape of the topic has its end.
    expect(rib.getFrom().y).toBe(rib.getTo().y);
    // Half a unit to the head for each one down.
    expect(rib.getFrom().x - end.x).toBeCloseTo((rib.getFrom().y - end.y) / 2);
    expect(rib.getTo().x).toBeGreaterThan(rib.getFrom().x);
  });

  it('change with the layout, and go back', async () => {
    const harness = await open('mindmap');
    expect(lineOf(harness, 1).getLineType()).toBe(LineType.THIN_CURVED);
    harness.designer.getActionDispatcher().changeLayout('fishbone');
    expect(lineOf(harness, 1).getLineType()).toBe(LineType.POLYLINE_STRAIGHT);
    harness.designer.getActionDispatcher().changeLayout('timeline');
    expect(lineOf(harness, 1).getLineType()).toBe(LineType.POLYLINE_CURVED);
    harness.designer.undo();
    harness.designer.undo();
    expect(lineOf(harness, 1).getLineType()).toBe(LineType.THIN_CURVED);
  });
});

describe('The arrow keys', () => {
  const arrow = (harness: Harness, from: number, key: string) => {
    harness.designer.deselectAll();
    harness.topic(from).setOnFocus(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: `Arrow${key}`, bubbles: true }));
    return harness.designer.getModel().selectedTopic()?.getId();
  };

  it.each([
    ['timeline', 'Right', 'Left'],
    ['fishbone', 'Left', 'Right'],
  ])('of a %s follow the spine with %s, and come back with %s', async (layout, forward, back) => {
    const harness = await open(layout);
    expect([0, 1, 2, 3].map((id) => arrow(harness, id, forward))).toEqual([1, 2, 3, 4]);
    expect([4, 3, 2, 1].map((id) => arrow(harness, id, back))).toEqual([3, 2, 1, 0]);
  });

  it('of a timeline go down the rows of a branch, on either side', async () => {
    const harness = await open('timeline');
    expect([1, 11, 111].map((id) => arrow(harness, id, 'Down'))).toEqual([11, 111, 12]);
    expect([2, 21].map((id) => arrow(harness, id, 'Down'))).toEqual([21, 22]);
    expect([22, 21].map((id) => arrow(harness, id, 'Up'))).toEqual([21, 2]);
  });

  it('of a fishbone go up from a main topic under its children', async () => {
    const harness = await open('fishbone');
    expect([1, 11].map((id) => arrow(harness, id, 'Down'))).toEqual([11, 111]);
    expect([2, 22].map((id) => arrow(harness, id, 'Up'))).toEqual([22, 21]);
    expect(arrow(harness, 22, 'Down')).toBe(2);
  });

  it.each(['timeline', 'fishbone'])('of a %s go in and out of a branch', async (layout) => {
    const harness = await open(layout);
    expect(arrow(harness, 11, 'Right')).toBe(111);
    expect(arrow(harness, 111, 'Left')).toBe(11);
    expect(arrow(harness, 11, 'Left')).toBe(1);
  });

  it('open a collapsed branch on the way to it', async () => {
    const harness = await open('timeline');
    expect(arrow(harness, 4, 'Down')).toBe(41);
    expect(harness.topic(4).areChildrenShrunken()).toBe(false);
  });

  it('move within a floating list', async () => {
    const harness = await open('timeline');
    expect(arrow(harness, 5, 'Down')).toBe(51);
    expect(arrow(harness, 51, 'Left')).toBe(5);
  });
});

describe('Dropping a topic', () => {
  /** The parent and the order a drag of `id` with its left edge and centre there gets. */
  const drop = (harness: Harness, id: number, at: { left: number; y: number }) => {
    const { designer } = harness;
    const dragged = harness.topic(id);
    const branch = new Set<number>();
    const visit = (topic: Topic): void => {
      branch.add(topic.getId());
      topic.getChildren().forEach(visit);
    };
    visit(dragged);
    const position = { x: at.left + dragged.getSize().width / 2, y: at.y };
    const [parent] = layoutStrategyOf(dragged.getOrientation())
      .createDropSearch(designer.getModel().getTopics(), dragged, branch)
      .parentsAt(position, undefined);
    if (!parent) {
      return undefined;
    }
    const layout = (
      designer as unknown as {
        _eventBussDispatcher: {
          getLayoutManager(): { predict(...args: unknown[]): { order: number } };
        };
      }
    )._eventBussDispatcher.getLayoutManager();
    return [parent.getId(), layout.predict(parent.getId(), id, position).order];
  };

  it.each(['timeline', 'fishbone'])('where it was leaves a %s as it is', async (layout) => {
    const harness = await open(layout);
    [1, 2, 3, 11, 12, 21, 22, 111].forEach((id) => {
      const topic = harness.topic(id);
      expect([
        id,
        drop(harness, id, { left: box(harness, id).left, y: topic.getPosition().y }),
      ]).toEqual([id, [topic.getParent()!.getId(), topic.getOrder()]]);
    });
  });

  it.each(['timeline', 'fishbone'])('on the spine of a %s makes it a main one', async (layout) => {
    const harness = await open(layout);
    const half = harness.topic(12).getSize().width / 2;
    const between = (a: number, b: number) =>
      (lineOf(harness, a).getLine().getTo().x + lineOf(harness, b).getLine().getTo().x) / 2;
    const end = layout === 'timeline' ? box(harness, 4).right : box(harness, 4).left;
    expect(drop(harness, 12, { left: end - half, y: 0 })?.[0]).toBe(0);
    expect(
      drop(harness, 12, { left: end + (layout === 'timeline' ? 60 : -60) - half, y: 0 }),
    ).toEqual([0, 4]);
    expect(drop(harness, 12, { left: between(1, 3) - half, y: 2 })?.[0]).toBe(0);
  });

  it.each(['timeline', 'fishbone'])('between two rows of a %s puts it there', async (layout) => {
    const harness = await open(layout);
    const rows = { left: box(harness, 22).left, y: 0 };
    const middle = (box(harness, 21).bottom + box(harness, 22).top) / 2;
    expect(drop(harness, 3, { ...rows, y: middle })).toEqual([2, 1]);
    // One step in, under the first one.
    expect(drop(harness, 3, { left: box(harness, 21).left + 40, y: middle })).toEqual([21, 0]);
    expect(drop(harness, 12, { left: box(harness, 11).left, y: box(harness, 11).top - 4 })).toEqual(
      [1, 0],
    );
  });

  it('under a main topic without children makes it its child', async () => {
    const harness = await open('timeline');
    const { left, bottom } = box(harness, 3);
    expect(drop(harness, 22, { left: left + 20, y: bottom + 5 })).toEqual([3, 0]);
  });

  it('far from everything connects to nothing, and by a floating topic, to it', async () => {
    const harness = await open('fishbone');
    expect(drop(harness, 3, { left: 3000, y: 3000 })).toBeUndefined();
    const floating = box(harness, 51);
    expect(drop(harness, 3, { left: floating.left, y: floating.bottom + 5 })).toEqual([5, 1]);
  });
});
