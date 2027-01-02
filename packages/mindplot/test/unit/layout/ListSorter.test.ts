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
import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import DragPivot from '../../../src/components/DragPivot';
import LayoutManager from '../../../src/components/layout/LayoutManager';
import ListSorter from '../../../src/components/layout/list/ListSorter';
import {
  LIST_DROP_MARK_WIDTH,
  LIST_INDENT,
  LIST_ROW_PADDING,
  listSpineOffset,
} from '../../../src/components/layout/list/listGeometry';
import type SizeType from '../../../src/components/SizeType';

const ROOT = { width: 200, height: 50 };
const SIZE = { width: 80, height: 30 };
const GAP = LIST_ROW_PADDING * 2;
const ORIGIN = { x: 0, y: 0 };

type Spec = { id: number; size?: SizeType; children?: Spec[] };

/** A list with `specs` under the central topic, 0. */
const build = (specs: Spec[]): LayoutManager => {
  const manager = new LayoutManager(0, ROOT, 'list');
  const add = (parent: number, { id, size = SIZE, children = [] }: Spec, order: number) => {
    manager.addNode(id, size, ORIGIN).connectNode(parent, id, order);
    children.forEach((child, index) => add(id, child, index));
  };
  specs.forEach((spec, index) => add(0, spec, index));
  return manager.layout(true);
};

const box = (manager: LayoutManager, id: number) => {
  const node = manager.find(id);
  const { x, y } = node.getPosition();
  const { width, height } = node.getSize();
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
};

const ordersOf = (manager: LayoutManager, ids: number[]) =>
  ids.map((id) => manager.find(id).getOrder());

/** The ids from the top row to the bottom one. */
const topToBottom = (manager: LayoutManager, ids: number[]): number[] =>
  [...ids].sort((a, b) => manager.find(a).getPosition().y - manager.find(b).getPosition().y);

/*
 * 0 ─┬─ 1 ─┬─ 11
 *    │     └─ 12 ── 121
 *    ├─ 2
 *    └─ 3 ─── 31
 */
const NESTED: Spec[] = [
  { id: 1, children: [{ id: 11 }, { id: 12, children: [{ id: 121 }] }] },
  { id: 2 },
  { id: 3, children: [{ id: 31 }] },
];
const NESTED_ROWS = [0, 1, 11, 12, 121, 2, 3, 31];

afterEach(() => {
  jest.restoreAllMocks();
});

describe('ListSorter: where the topics go', () => {
  it('leaves the central topic where it was', () => {
    expect(build(NESTED).find(0).getPosition()).toEqual(ORIGIN);
  });

  it('gives every topic a row of its own, a parent right before its children', () => {
    const manager = build(NESTED);
    expect(topToBottom(manager, NESTED_ROWS)).toEqual(NESTED_ROWS);
  });

  it('leaves the same gap between any two rows, whatever their levels', () => {
    const manager = build(NESTED);
    NESTED_ROWS.slice(1).forEach((id, index) => {
      expect(box(manager, id).top - box(manager, NESTED_ROWS[index]!).bottom).toBe(GAP);
    });
  });

  it('starts every child an indent right of where its parent starts', () => {
    const manager = build(NESTED);
    const left = (id: number) => box(manager, id).left;
    [1, 2, 3].forEach((id) => expect(left(id)).toBe(left(0) + LIST_INDENT));
    [11, 12, 31].forEach((id) => expect(left(id)).toBe(left(0) + 2 * LIST_INDENT));
    expect(left(121)).toBe(left(0) + 3 * LIST_INDENT);
  });

  it('aligns siblings on the left, however wide and tall each one is', () => {
    const manager = build([
      { id: 1, size: { width: 20, height: 20 } },
      { id: 2, size: { width: 333, height: 91 } },
      { id: 3, size: { width: 81.5, height: 30.25 } },
    ]);
    const lefts = [1, 2, 3].map((id) => box(manager, id).left);
    expect(new Set(lefts).size).toBe(1);
    expect(box(manager, 2).top - box(manager, 1).bottom).toBeCloseTo(GAP);
    expect(box(manager, 3).top - box(manager, 2).bottom).toBeCloseTo(GAP);
  });

  it('lays a central topic with no children, or with one, out', () => {
    expect(build([]).find(0).getPosition()).toEqual(ORIGIN);
    const manager = build([{ id: 1 }]);
    expect(box(manager, 1).top).toBe(ROOT.height / 2 + GAP);
  });

  it('indents a chain of twenty levels one step each', () => {
    let chain: Spec = { id: 20 };
    for (let id = 19; id >= 1; id--) {
      chain = { id, children: [chain] };
    }
    const manager = build([chain]);
    for (let id = 1; id <= 20; id++) {
      expect(box(manager, id).left).toBe(-ROOT.width / 2 + id * LIST_INDENT);
      expect(box(manager, id).top - box(manager, id - 1).bottom).toBe(GAP);
    }
  });

  it('lays a floating topic out as a list of its own, where it is', () => {
    const manager = build(NESTED);
    manager.addNode(50, SIZE, { x: 700, y: -300 });
    manager.addNode(51, SIZE, ORIGIN).connectNode(50, 51, 0);
    manager.layout(true);
    expect(manager.find(50).getPosition()).toEqual({ x: 700, y: -300 });
    expect(box(manager, 51).left).toBe(box(manager, 50).left + LIST_INDENT);
    expect(box(manager, 51).top).toBe(box(manager, 50).bottom + GAP);
  });

  it('gives a collapsed branch a single row, and its rows back when expanded', () => {
    const manager = build(NESTED);
    const before = NESTED_ROWS.map((id) => manager.find(id).getPosition());
    manager.updateShrinkState(1, true);
    manager.layout(true);
    expect(box(manager, 2).top - box(manager, 1).bottom).toBe(GAP);

    manager.updateShrinkState(1, false);
    manager.layout(true);
    expect(NESTED_ROWS.map((id) => manager.find(id).getPosition())).toEqual(before);
  });

  it('pushes the rows below down when a topic grows, and nothing sideways', () => {
    const manager = build(NESTED);
    const before = NESTED_ROWS.map((id) => box(manager, id));
    manager.updateNodeSize(11, { width: SIZE.width + 40, height: SIZE.height + 12 });
    manager.layout(true);
    NESTED_ROWS.forEach((id, index) => {
      const now = box(manager, id);
      expect(now.left).toBe(before[index]!.left);
      expect(now.top).toBe(before[index]!.top + (index > NESTED_ROWS.indexOf(11) ? 12 : 0));
    });
  });

  it('follows the central topic when it moves or gets wider', () => {
    const manager = build(NESTED);
    manager.moveNode(0, { x: 100, y: 60 });
    manager.updateNodeSize(0, { width: ROOT.width + 50, height: ROOT.height });
    manager.layout(true);
    [1, 2, 3].forEach((id) =>
      expect(box(manager, id).left).toBe(box(manager, 0).left + LIST_INDENT),
    );
    expect(box(manager, 1).top).toBe(box(manager, 0).bottom + GAP);
  });

  it('moves nothing when laid out again', () => {
    const manager = build(NESTED);
    const changes = jest.fn();
    manager.addEvent('change', changes);
    manager.layout(true);
    manager.layout(true);
    expect(changes).not.toHaveBeenCalled();
  });
});

describe('ListSorter on real maps', () => {
  type TreeNode = { id: number; text: string; shrink: boolean; children: TreeNode[] };
  const readTree = (file: string): TreeNode => {
    const xml = fs.readFileSync(path.resolve(__dirname, '../export/input', file), 'utf8');
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    const toNode = (element: Element): TreeNode => ({
      id: Number(element.getAttribute('id')),
      text: element.getAttribute('text') ?? '',
      shrink: element.getAttribute('shrink') === 'true',
      children: Array.from(element.children)
        .filter((child) => child.tagName === 'topic')
        .map(toNode),
    });
    return toNode(
      Array.from(doc.documentElement.children).find(
        (element) => element.getAttribute('central') === 'true',
      )!,
    );
  };

  // 279 topics, and 17 with collapsed branches.
  it.each(['bug3.wxml', 'complex.wxml'])('%s: no two rows overlap, in reading order', (file) => {
    const tree = readTree(file);
    const manager = new LayoutManager(tree.id, ROOT, 'list');
    const shown: { id: number; level: number }[] = [];
    const add = (node: TreeNode, level: number, visible: boolean) => {
      if (visible) {
        shown.push({ id: node.id, level });
      }
      node.children.forEach((child, order) => {
        const size = { width: 30 + child.text.length * 6, height: 18 + (child.id % 4) * 9 };
        manager.addNode(child.id, size, ORIGIN).connectNode(node.id, child.id, order);
        add(child, level + 1, visible && !node.shrink);
      });
      manager.updateShrinkState(node.id, node.shrink);
    };
    add(tree, 0, true);
    manager.layout(true);

    expect(shown.length).toBeGreaterThan(5);
    shown.forEach(({ id, level }, index) => {
      expect(box(manager, id).left).toBeCloseTo(-ROOT.width / 2 + level * LIST_INDENT);
      if (index > 0) {
        expect(box(manager, id).top - box(manager, shown[index - 1]!.id).bottom).toBeCloseTo(GAP);
      }
    });
  });
});

describe('ListSorter: orders', () => {
  it('shifts the siblings from the place a topic is inserted at', () => {
    const manager = build([{ id: 1 }, { id: 2 }, { id: 3 }]);
    manager.addNode(4, SIZE, ORIGIN).connectNode(0, 4, 1);
    manager.layout(true);
    expect(ordersOf(manager, [1, 4, 2, 3])).toEqual([0, 1, 2, 3]);
    expect(topToBottom(manager, [1, 2, 3, 4])).toEqual([1, 4, 2, 3]);
  });

  it.each([
    [1, [2, 3]],
    [2, [1, 3]],
    [3, [1, 2]],
  ])('closes the gap when topic %i is removed', (id, rest) => {
    const manager = build([{ id: 1 }, { id: 2 }, { id: 3 }]);
    manager.removeNode(id);
    manager.layout(true);
    expect(ordersOf(manager, rest)).toEqual([0, 1]);
    expect(box(manager, rest[1]!).top - box(manager, rest[0]!).bottom).toBe(GAP);
  });

  it('moves a whole branch under another topic', () => {
    const manager = build(NESTED);
    manager.disconnectNode(1);
    manager.connectNode(3, 1, 1);
    manager.layout(true);
    expect(topToBottom(manager, NESTED_ROWS)).toEqual([0, 2, 3, 31, 1, 11, 12, 121]);
    expect(box(manager, 121).left).toBe(-ROOT.width / 2 + 4 * LIST_INDENT);
  });

  it.each([
    ['past the end', 10],
    ['negative', -1],
    ['not a number', NaN],
  ])('repairs an order %s, and says so with its own name', (_name, order) => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const manager = build([{ id: 1 }, { id: 2 }]);
    manager.addNode(3, SIZE, ORIGIN).connectNode(0, 3, order);
    expect(ordersOf(manager, [1, 2, 3])).toEqual([0, 1, 2]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('[ListSorter]'));
  });

  it('closes a hole left in the orders before inserting, and refuses one when it checks', () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const manager = build([{ id: 1 }, { id: 2 }]);
    (manager.find(2) as unknown as { setOrder(order: number): void }).setOrder(7);
    manager.addNode(3, SIZE, ORIGIN).connectNode(0, 3, 1);
    expect(ordersOf(manager, [1, 3, 2])).toEqual([0, 1, 2]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('[ListSorter]'));
  });

  it('puts the topics added in one go after the last one, in sequence', () => {
    const manager = build([{ id: 1 }, { id: 2 }]);
    expect(manager.getOrdersForNewChildren(0, 3)).toEqual([2, 3, 4]);
    expect(manager.getOrdersForNewChildren(1, 2)).toEqual([0, 1]);
    expect(manager.getOrderAfter(0, 0)).toBe(1);
  });
});

describe('ListSorter.predict', () => {
  const FLAT = [{ id: 1 }, { id: 2 }, { id: 3 }];
  // Where a mark goes sideways under the central topic.
  const markX = -ROOT.width / 2 + LIST_INDENT + LIST_DROP_MARK_WIDTH / 2;

  it('draws the mark as wide as the drag pivot', () => {
    expect(LIST_DROP_MARK_WIDTH).toBe(DragPivot.DEFAULT_PIVOT_SIZE.width);
  });

  it('adds a topic after the last one, or as the first of a topic with none', () => {
    const manager = build(FLAT);
    expect(manager.predict(0, undefined, undefined)).toEqual({
      order: 3,
      position: { x: markX, y: box(manager, 3).bottom + LIST_ROW_PADDING },
    });
    expect(manager.predict(3, undefined, undefined)).toEqual({
      order: 0,
      position: { x: markX + LIST_INDENT, y: box(manager, 3).bottom + LIST_ROW_PADDING },
    });
  });

  it('keeps a topic dragged nowhere in its place', () => {
    const manager = build(FLAT);
    expect(manager.predict(0, 2, undefined)).toEqual({
      order: 1,
      position: manager.find(2).getPosition(),
    });
  });

  it('drops between two rows, before the first and after the last', () => {
    const manager = build(FLAT);
    // 9 comes from elsewhere: it shifts nothing here.
    manager.addNode(9, SIZE, { x: 900, y: 900 });
    const at = (y: number) => manager.predict(0, 9, { x: 0, y });
    const middle = (id: number) => manager.find(id).getPosition().y;

    expect(at(middle(1) - 1)).toEqual({
      order: 0,
      position: { x: markX, y: ROOT.height / 2 + LIST_ROW_PADDING },
    });
    [1, 2, 3].forEach((id) => {
      expect(at(middle(id) + 1)).toEqual({
        order: id,
        position: { x: markX, y: box(manager, id).bottom + LIST_ROW_PADDING },
      });
      // Exactly at the centre of a row is still above it, as in the other layouts.
      expect(at(middle(id))).toEqual(at(middle(id) - 1));
    });
  });

  it('puts the mark below the whole branch of the sibling before it', () => {
    const manager = build(NESTED);
    manager.addNode(9, SIZE, { x: 900, y: 900 });
    const { order, position } = manager.predict(0, 9, { x: 0, y: box(manager, 11).top });
    expect(order).toBe(1);
    expect(position.y).toBe(box(manager, 121).bottom + LIST_ROW_PADDING);

    // With the branch collapsed it is right under the sibling.
    manager.updateShrinkState(1, true);
    manager.layout(true);
    expect(manager.predict(0, 9, { x: 0, y: box(manager, 1).bottom }).position.y).toBe(
      box(manager, 1).bottom + LIST_ROW_PADDING,
    );
  });

  it.each([1, 2, 3])('dropping %i back on its own place gives the order it has', (id) => {
    const manager = build(FLAT);
    const { x, y } = manager.find(id).getPosition();
    const { order } = manager.predict(0, id, { x, y });
    expect(order).toBe(manager.find(id).getOrder());

    manager.disconnectNode(id);
    manager.connectNode(0, id, order);
    manager.layout(true);
    expect(topToBottom(manager, [1, 2, 3])).toEqual([1, 2, 3]);
  });

  it.each([
    [1, 3, [2, 3, 1]],
    [1, 2, [2, 1, 3]],
    [3, 1, [1, 3, 2]],
    [2, 3, [1, 3, 2]],
  ])('dropping %i right under %i leaves %j', (dragged, under, expected) => {
    const manager = build(FLAT);
    const { x, y } = manager.find(under).getPosition();
    const { order } = manager.predict(0, dragged, { x, y: y + 2 });
    manager.disconnectNode(dragged);
    manager.connectNode(0, dragged, order);
    manager.layout(true);
    expect(topToBottom(manager, [1, 2, 3])).toEqual(expected);
  });

  it('never goes back up as the mouse goes down', () => {
    const manager = build(NESTED);
    let previous = manager.predict(0, 121, { x: 0, y: -100 });
    for (let y = -99; y < 600; y++) {
      const next = manager.predict(0, 121, { x: 0, y });
      expect(next.order).toBeGreaterThanOrEqual(previous.order);
      expect(next.position.y).toBeGreaterThanOrEqual(previous.position.y);
      previous = next;
    }
    expect(previous.order).toBe(3);
  });
});

describe('ListSorter measures', () => {
  const sorter = new ListSorter();

  it('does not share its branch heights with the sorters that measure them otherwise', () => {
    expect(sorter.getBranchExtentKey()).not.toBe(ListSorter.heightExtentKey(LIST_ROW_PADDING));
    expect(sorter.getVerticalPadding()).toBe(LIST_ROW_PADDING);
    expect(sorter.toString()).toBe('List Sorter');
  });

  it('has the line down from a topic half an indent in, or at the middle of a narrow one', () => {
    expect(listSpineOffset(200)).toBe(LIST_INDENT / 2);
    expect(listSpineOffset(LIST_INDENT)).toBe(LIST_INDENT / 2);
    expect(listSpineOffset(18)).toBe(9);
  });
});
