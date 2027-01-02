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
import { describe, expect, it } from '@jest/globals';
import { LAYOUT_ORIENTATION, type LayoutType } from '../../../../src/components/layout/LayoutType';
import LayoutManager from '../../../../src/components/layout/LayoutManager';
import { LIST_INDENT } from '../../../../src/components/layout/list/listGeometry';
import layoutStrategyOf from '../../../../src/components/layout/strategy/layoutStrategyOf';
import ListStrategy from '../../../../src/components/layout/list/ListStrategy';
import MindmapStrategy from '../../../../src/components/layout/mindmap/MindmapStrategy';
import FishboneStrategy from '../../../../src/components/layout/fishbone/FishboneStrategy';
import TimelineStrategy from '../../../../src/components/layout/timeline/TimelineStrategy';
import TreeStrategy from '../../../../src/components/layout/tree/TreeStrategy';
import type { TopicShapeType } from '../../../../src/components/model/INodeModel';
import type Topic from '../../../../src/components/Topic';
import TopicConfig from '../../../../src/components/TopicConfig';

type Stub = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  shape?: TopicShapeType;
  central?: boolean;
};

/** The slice of Topic a strategy reads to place its lines. */
const topic = ({
  x = 0,
  y = 0,
  width = 100,
  height = 40,
  shape = 'rectangle',
  central = false,
}: Stub = {}): Topic =>
  ({
    getPosition: () => ({ x, y }),
    getSize: () => ({ width, height }),
    getShapeType: () => shape,
    isCentralTopic: () => central,
    getInnerShape: () => ({ getSize: () => ({ width, height }) }),
    get2DElement: () => ({ getPosition: () => ({ x: x - width / 2, y: y - height / 2 }) }),
  }) as unknown as Topic;

const ORIGIN = { x: 0, y: 0 };

describe('layoutStrategyOf', () => {
  it.each([
    ['mindmap', MindmapStrategy],
    ['tree', TreeStrategy],
    ['list', ListStrategy],
    ['timeline', TimelineStrategy],
    ['fishbone', FishboneStrategy],
  ] as const)('gives the strategy of the %s layout', (layout, strategy) => {
    const { getOrientation } = { getOrientation: () => LAYOUT_ORIENTATION[layout] };
    expect(layoutStrategyOf(getOrientation())).toBeInstanceOf(strategy);
  });

  it.each(Object.keys(LAYOUT_ORIENTATION) as LayoutType[])(
    'agrees with the layout manager on the orientation of a %s',
    (layout) => {
      const manager = new LayoutManager(0, { width: 10, height: 10 }, layout);
      expect(manager.getOrientation()).toBe(LAYOUT_ORIENTATION[layout]);
    },
  );
});

describe('ListStrategy lines', () => {
  const strategy = new ListStrategy();
  const SPINE = LIST_INDENT / 2;

  it.each([true, false])('leave from the bottom, near the left end (central: %s)', (central) => {
    const parent = topic({ x: 200, y: 50, width: 100, height: 40, central });
    expect(strategy.parentConnectionPoint(parent, ORIGIN)).toEqual({ x: 150 + SPINE, y: 70 });
  });

  it('leave from the middle of a topic too narrow for that', () => {
    const parent = topic({ width: 24 });
    expect(strategy.parentConnectionPoint(parent, ORIGIN).x).toBe(0);
  });

  it.each(['rectangle', 'rounded rectangle', 'elipse', 'none'] as TopicShapeType[])(
    'reach the left side of a child of shape %s, at half its height',
    (shape) => {
      const { x, y } = strategy.childConnectionPoint(topic({ x: 90, y: 100, shape }), ORIGIN);
      // A bit inside, so that no gap shows between the line and the border.
      expect(x).toBeGreaterThanOrEqual(40);
      expect(x).toBeLessThan(45);
      expect(y).toBe(100);
    },
  );

  it('run into the underline of a child that has one', () => {
    const { x, y } = strategy.childConnectionPoint(topic({ x: 90, y: 100, shape: 'line' }), ORIGIN);
    expect(x).toBeCloseTo(40, 0);
    expect(y).toBe(120);
  });

  it('reach the left side also of a child left of the centre of the map', () => {
    expect(strategy.childConnectionPoint(topic({ x: -300 }), ORIGIN).x).toBeLessThan(-300);
  });

  it('bend with both control points at the corner, or short of it when organic', () => {
    const from = { x: 10, y: 20 };
    const to = { x: 30, y: 120 };
    expect(strategy.curveControlPoints(from, to, false, topic())).toEqual([
      { x: 0, y: 100 },
      { x: -20, y: 0 },
    ]);
    const [src, dest] = strategy.curveControlPoints(from, to, true, topic());
    expect(src.x).toBe(0);
    expect(src.y).toBeLessThan(100);
    expect(dest.x).toBeGreaterThan(-20);
    expect(dest.y).toBe(0);
  });

  it('are thin whatever the style, and no wider than the style asks', () => {
    expect([15, 10, 3, 1].map((width) => strategy.curveWidth(width))).toEqual([1, 1, 1, 1]);
    expect(strategy.curveWidth(0.5)).toBe(0.5);
  });

  it('start an arc where the line does', () => {
    const point = { x: -12, y: 34 };
    expect(strategy.arcStart(point)).toEqual(point);
  });

  it.each([24, 100, 300])('put the collapse connector on them (%i wide)', (width) => {
    const parent = topic({ width, height: 40 });
    const { x, y } = strategy.collapseConnectorPosition(parent);
    const line = strategy.parentConnectionPoint(parent, ORIGIN);
    // The connector is placed from the corner of the topic, the line on the map.
    expect(x + TopicConfig.CONNECTOR_WIDTH / 2).toBe(line.x + width / 2);
    expect(y).toBe(line.y + 20);
  });
});

describe('ListStrategy drag', () => {
  const strategy = new ListStrategy();

  it('moves the topic as much as the mouse did', () => {
    const dragged = topic({ x: 100, y: 200 });
    const grab = { x: 130, y: 205 };
    expect(strategy.dropPosition({ x: 150, y: 305 }, grab, dragged)).toEqual({ x: 120, y: 300 });
    expect(strategy.dropPosition(grab, grab, dragged)).toEqual({ x: 100, y: 200 });
  });

  it('keeps the mouse on the topic when the press scrolled it away', () => {
    // 100x40 at (100, 200), and the mouse way below it and to its left.
    const dragged = topic({ x: 100, y: 200 });
    expect(strategy.dropPosition({ x: 0, y: 0 }, { x: -500, y: 900 }, dragged)).toEqual({
      x: 50,
      y: -20,
    });
  });

  it('centres the topic on the mouse when it was not told where it was taken', () => {
    expect(strategy.dropPosition({ x: 1, y: 2 }, undefined, topic())).toEqual({ x: 1, y: 2 });
  });

  it('draws the shadow centred on the drop, on either half of the map', () => {
    const size = { width: 100, height: 40 };
    expect(strategy.dragShadowPosition({ x: 60, y: 60 }, size)).toEqual({ x: 10, y: 40 });
    expect(strategy.dragShadowPosition({ x: -60, y: 60 }, size)).toEqual({ x: -110, y: 40 });
  });

  it('joins the pivot by its left side', () => {
    const { x, y } = strategy.pivotConnectionPoint(
      { x: 100, y: 50 },
      { width: 50, height: 6 },
      topic(),
    );
    expect(x).toBeCloseTo(75, -1);
    expect(y).toBe(50);
  });
});

describe('The buttons that add a topic', () => {
  it.each([
    ['mindmap', { child: 'side', childOnParents: false, twoSided: true }],
    ['tree', { child: 'bottom', childOnParents: false, twoSided: true }],
    ['list', { child: 'side', childOnParents: true, twoSided: false }],
    ['timeline', { child: 'side', childOnParents: true, twoSided: false }],
    ['fishbone', { child: 'side', childOnParents: true, twoSided: false }],
  ] as const)('of a %s', (layout, expected) => {
    expect(layoutStrategyOf(LAYOUT_ORIENTATION[layout]).addButtons).toEqual(expected);
  });
});

describe('childrenBySide', () => {
  /** A parent whose children, given in this sequence, have these orders. */
  const parentOf = (central: boolean, orders: (number | undefined)[]): Topic =>
    ({
      isCentralTopic: () => central,
      getChildren: () =>
        orders.map((order, index) => ({ getId: () => index, getOrder: () => order })),
    }) as unknown as Topic;
  const ids = (sides: Topic[][]) => sides.map((side) => side.map((child) => child.getId()));

  it("splits the central topic's children of a mind map: the right side (even), then the left", () => {
    const sides = new MindmapStrategy().childrenBySide(parentOf(true, [3, 0, 1, 2]));
    expect(ids(sides)).toEqual([
      [1, 3],
      [2, 0],
    ]);
  });

  it('keeps the children of any other topic of a mind map on one side, by order', () => {
    expect(ids(new MindmapStrategy().childrenBySide(parentOf(false, [2, 0, 1])))).toEqual([
      [1, 2, 0],
    ]);
  });

  it.each([
    ['tree', new TreeStrategy()],
    ['list', new ListStrategy()],
  ] as const)('has a single side in a %s, the central topic included', (_layout, strategy) => {
    expect(ids(strategy.childrenBySide(parentOf(true, [1, 3, 0, 2])))).toEqual([[2, 0, 3, 1]]);
  });

  it('puts the children without an order last, in the sequence they came in', () => {
    expect(
      ids(new TreeStrategy().childrenBySide(parentOf(false, [undefined, 1, undefined, 0]))),
    ).toEqual([[3, 1, 0, 2]]);
  });
});
