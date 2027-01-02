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
import ToolbarNotifier from '../../../src/components/model/ToolbarNotifier';
import DragPivot from '../../../src/components/DragPivot';
import { LIST_INDENT, LIST_ROW_PADDING } from '../../../src/components/layout/list/listGeometry';
import type { Harness } from '../commands/designer-harness';
import { buildDesigner } from '../commands/designer-harness';
import { LIST_MAP, LIST_ROWS } from '../layout/list-map';

jest.mock('../../../src/components/export/PDFExporter', () => ({
  __esModule: true,
  default: class MockPDFExporter {},
}));

/*
 * The list layout on a live designer, driven as a user does: real mouse and key events. Each
 * edit is checked in the map it leaves, in the rows on the canvas, and undone.
 */

const harnesses: Harness[] = [];
const open = async (xml = LIST_MAP): Promise<Harness> => {
  const harness = await buildDesigner(xml);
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

const parentOf = (harness: Harness, id: number) => harness.topic(id).getParent()?.getId();
const byOrder = (harness: Harness, id: number): number[] =>
  [...harness.topic(id).getChildren()]
    .sort((a, b) => a.getOrder()! - b.getOrder()!)
    .map((child) => child.getId());

/** The branch of the central topic as nested lists of ids: [id, ...children]. */
type Shape = [number, ...Shape[]];
const shapeOf = (harness: Harness, id = 0): Shape => [
  id,
  ...byOrder(harness, id).map((child) => shapeOf(harness, child)),
];

/** The visible rows from the top: every one on its own line, a step deeper than its parent. */
const expectTidy = (harness: Harness) => {
  const visit = (id: number): number[] => {
    byOrder(harness, id).forEach((child) =>
      expect(box(harness, child).left).toBeCloseTo(box(harness, id).left + LIST_INDENT),
    );
    return harness.topic(id).areChildrenShrunken()
      ? [id]
      : [id, ...byOrder(harness, id).flatMap(visit)];
  };
  const rows = visit(0);
  rows
    .slice(1)
    .forEach((id, index) =>
      expect(box(harness, id).top).toBeCloseTo(
        box(harness, rows[index]!).bottom + 2 * LIST_ROW_PADDING,
      ),
    );
  return rows;
};

/** Checks the shape an edit left, and that undo and redo go back and forth. */
const expectUndoable = (harness: Harness, before: string, expected: Shape) => {
  expect(shapeOf(harness)).toEqual(expected);
  expectTidy(harness);
  const after = harness.save();
  harness.designer.undo();
  expect(harness.save()).toEqual(before);
  expectTidy(harness);
  harness.designer.redo();
  expect(harness.save()).toEqual(after);
};

const INITIAL: Shape = [0, [1, [11], [12, [121]]], [2], [3, [31]]];

describe('A map in the list layout', () => {
  it('is drawn a topic per row, each branch indented', async () => {
    const harness = await open();
    expect(harness.designer.getLayout()).toBe('list');
    expect(shapeOf(harness)).toEqual(INITIAL);
    expect(expectTidy(harness)).toEqual(LIST_ROWS);
  });

  it('is saved as a list, and loads back in the same place', async () => {
    const harness = await open();
    const saved = harness.save();
    expect(saved).toContain('layout="list"');

    const again = await open(saved);
    expect(again.save()).toEqual(saved);
    LIST_ROWS.forEach((id) =>
      expect(again.topic(id).getPosition()).toEqual(harness.topic(id).getPosition()),
    );
  });

  it('collapses a branch into its row, and opens it again', async () => {
    const harness = await open();
    const before = harness.save();
    harness.designer.getActionDispatcher().shrinkBranch([1], true);
    expect(expectTidy(harness)).toEqual([0, 1, 2, 3]);
    harness.designer.getActionDispatcher().shrinkBranch([3], false);
    expect(expectTidy(harness)).toEqual([0, 1, 2, 3, 31]);
    harness.designer.undo();
    harness.designer.undo();
    expect(harness.save()).toEqual(before);
    expect(expectTidy(harness)).toEqual(LIST_ROWS);
  });

  it('closes the gap when a branch is deleted', async () => {
    const harness = await open();
    const before = harness.save();
    harness.designer.getActionDispatcher().deleteEntities([1], []);
    expect(shapeOf(harness)).toEqual([0, [2], [3, [31]]]);
    expect(expectTidy(harness)).toEqual([0, 2, 3]);
    harness.designer.undo();
    expect(harness.save()).toEqual(before);
    expect(expectTidy(harness)).toEqual(LIST_ROWS);
  });
});

describe('Lines of a list', () => {
  it('come down from under the parent, near its left end, into the side of the child', async () => {
    const harness = await open();
    LIST_ROWS.slice(1).forEach((id) => {
      const parent = parentOf(harness, id)!;
      const line = harness.topic(id).getOutgoingLine()!.getLine();
      const from = line.getFrom();
      const to = line.getTo();
      expect(from.y).toBeCloseTo(box(harness, parent).bottom);
      expect(from.x).toBeGreaterThan(box(harness, parent).left);
      expect(from.x).toBeLessThan(box(harness, id).left);
      expect(to.x).toBeCloseTo(box(harness, id).left, -1);
      expect(to.y).toBeLessThanOrEqual(box(harness, id).bottom);
      expect(to.y).toBeGreaterThanOrEqual(harness.topic(id).getPosition().y);
    });
  });

  it('share one spine: the lines of siblings start at the same point', async () => {
    const harness = await open();
    const starts = [1, 2, 3].map((id) => harness.topic(id).getOutgoingLine()!.getLine().getFrom());
    expect(starts[1]).toEqual(starts[0]);
    expect(starts[2]).toEqual(starts[0]);
  });
});

const KEYS = { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' } as const;
const press = (key: string, modifiers: KeyboardEventInit = {}) =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...modifiers }));
const select = (harness: Harness, id: number) => {
  harness.designer.deselectAll();
  harness.topic(id).setOnFocus(true);
};
const selected = (harness: Harness) => harness.designer.getModel().selectedTopic()?.getId();

describe('Arrow keys in a list', () => {
  const arrow = (harness: Harness, from: number, key: keyof typeof KEYS) => {
    select(harness, from);
    press(KEYS[key]);
    return selected(harness);
  };

  it('go down row by row, through every level, and back up', async () => {
    const harness = await open();
    select(harness, 0);
    const down = LIST_ROWS.slice(1).map(() => {
      press(KEYS.down);
      return selected(harness);
    });
    expect(down).toEqual(LIST_ROWS.slice(1));
    const up = LIST_ROWS.slice(1).map(() => {
      press(KEYS.up);
      return selected(harness);
    });
    expect(up).toEqual([...LIST_ROWS].reverse().slice(1));
  });

  it('stop at the first row and at the last one', async () => {
    const harness = await open();
    expect(arrow(harness, 0, 'up')).toBe(0);
    expect(arrow(harness, 3, 'down')).toBe(3);
  });

  it('left goes to the parent, right to the first child', async () => {
    const harness = await open();
    expect(arrow(harness, 121, 'left')).toBe(12);
    expect(arrow(harness, 12, 'left')).toBe(1);
    expect(arrow(harness, 1, 'left')).toBe(0);
    expect(arrow(harness, 0, 'right')).toBe(1);
    expect(arrow(harness, 1, 'right')).toBe(11);
    expect(arrow(harness, 12, 'right')).toBe(121);
  });

  it('right stays on a topic with no children, and left on the central one', async () => {
    const harness = await open();
    expect(arrow(harness, 2, 'right')).toBe(2);
    expect(arrow(harness, 0, 'left')).toBe(0);
  });

  it('right opens a collapsed branch; down goes past it', async () => {
    const harness = await open();
    harness.designer.getActionDispatcher().shrinkBranch([1], true);
    expect(arrow(harness, 1, 'down')).toBe(2);
    expect(harness.topic(1).areChildrenShrunken()).toBe(true);
    expect(arrow(harness, 1, 'right')).toBe(11);
    expect(harness.topic(1).areChildrenShrunken()).toBe(false);
  });

  it('move within a floating list', async () => {
    const harness = await open();
    expect(arrow(harness, 5, 'down')).toBe(51);
    expect(arrow(harness, 51, 'up')).toBe(5);
    expect(arrow(harness, 51, 'left')).toBe(5);
  });
});

describe('Adding topics to a list', () => {
  const idsOf = (harness: Harness) =>
    harness.designer
      .getModel()
      .getTopics()
      .map((topic) => topic.getId());
  /** Runs `add` and answers the id of the topic it created. */
  const added = (harness: Harness, add: () => void): number => {
    const before = new Set(idsOf(harness));
    add();
    const created = idsOf(harness).filter((id) => !before.has(id));
    expect(created).toHaveLength(1);
    return created[0]!;
  };

  it('Enter adds the next row at the same level, after the branch of the topic', async () => {
    const harness = await open();
    const before = harness.save();
    select(harness, 1);
    const id = added(harness, () => press('Enter'));
    expectUndoable(harness, before, [0, [1, [11], [12, [121]]], [id], [2], [3, [31]]]);
  });

  it('Tab adds a child after the ones it has', async () => {
    const harness = await open();
    const before = harness.save();
    select(harness, 1);
    const id = added(harness, () => press('Tab'));
    expectUndoable(harness, before, [0, [1, [11], [12, [121]], [id]], [2], [3, [31]]]);
  });

  it('Tab on a collapsed topic opens it', async () => {
    const harness = await open();
    select(harness, 3);
    const id = added(harness, () => press('Tab'));
    expect(byOrder(harness, 3)).toEqual([31, id]);
    expect(harness.topic(3).areChildrenShrunken()).toBe(false);
    expectTidy(harness);
  });

  describe('with the buttons of the selection', () => {
    type Buttons = { _rightPlus: HTMLDivElement; _bottomPlus: HTMLDivElement };
    const buttonsOf = (harness: Harness, id: number): Buttons => {
      select(harness, id);
      return harness.designer.getSelectionShadows().get(harness.topic(id)) as unknown as Buttons;
    };
    const click = (button: HTMLElement) =>
      button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    // jsdom runs animation frames on a ~16 ms timer; the overlay updates two frames later.
    const nextFrames = () =>
      new Promise((resolve) => {
        setTimeout(resolve, 100);
      });

    it('the one beside adds a child, the one below a sibling', async () => {
      const harness = await open();
      const { _rightPlus: side, _bottomPlus: below } = buttonsOf(harness, 2);
      expect(side.title).toBe('Create child topic');
      expect(below.title).toBe('Create sibling topic');
      const child = added(harness, () => click(side));
      expect(byOrder(harness, 2)).toEqual([child]);

      const sibling = added(harness, () => click(buttonsOf(harness, 2)._bottomPlus));
      expect(byOrder(harness, 0)).toEqual([1, 2, sibling, 3]);
      expectTidy(harness);
    });

    // F is on the left half of the map, where the mind map has the button on the left.
    const LEFT_HALF = LIST_MAP.replace('position="900,900"', 'position="-900,900"');

    it('the one beside is on the right on both halves of the map, with children too', async () => {
      const harness = await open(LEFT_HALF);
      // jsdom lays nothing out: give the topics the boxes they have on the map.
      const place = (id: number) => {
        const { left, right, top, bottom } = box(harness, id);
        jest
          .spyOn(harness.topic(id).get2DElement().getNode(), 'getBoundingClientRect')
          .mockReturnValue({
            left,
            right,
            top,
            bottom,
            x: left,
            y: top,
            width: right - left,
            height: bottom - top,
            toJSON: () => ({}),
          });
      };
      [...LIST_ROWS, 5, 51].forEach(place);
      // A has children, which a mind map or a tree puts where the button is. Here they go below.
      const { _rightPlus: side, _bottomPlus: below } = buttonsOf(harness, 1);
      await nextFrames();
      expect(side.style.display).toBe('flex');
      expect(Number.parseFloat(side.style.left)).toBeGreaterThan(box(harness, 1).right);
      // The next row is right under A: the button there would cover it.
      expect(below.style.display).toBe('none');

      // Under the last row there is room.
      const last = buttonsOf(harness, 3);
      await nextFrames();
      expect(last._bottomPlus.style.display).toBe('flex');

      const left = buttonsOf(harness, 51);
      await nextFrames();
      expect(harness.topic(51).getPosition().x).toBeLessThan(0);
      expect(left._rightPlus.style.display).toBe('flex');
      expect(Number.parseFloat(left._rightPlus.style.left)).toBeGreaterThan(box(harness, 51).right);
    });
  });
});

describe('Moving a topic of a list with the keyboard', () => {
  const alt = { altKey: true, shiftKey: true };

  it.each([
    [2, KEYS.up, [0, [2], [1, [11], [12, [121]]], [3, [31]]]],
    [1, KEYS.down, [0, [2], [1, [11], [12, [121]]], [3, [31]]]],
    [12, KEYS.up, [0, [1, [12, [121]], [11]], [2], [3, [31]]]],
    [12, KEYS.left, [0, [1, [11]], [12, [121]], [2], [3, [31]]]],
    [2, KEYS.right, [0, [1, [11], [12, [121]], [2]], [3, [31]]]],
  ] as [number, string, Shape][])('%i with %s leaves %j', async (id, key, expected) => {
    const harness = await open();
    const before = harness.save();
    select(harness, id);
    press(key, alt);
    expectUndoable(harness, before, expected);
  });

  it.each([
    ['the first one does not go up', 1, KEYS.up],
    ['the last one does not go down', 3, KEYS.down],
    ['a main topic has no level to rise to', 1, KEYS.left],
    ['the first one has no topic above to go under', 1, KEYS.right],
  ])('%s', async (_name, id, key) => {
    const harness = await open();
    const before = harness.save();
    select(harness, id);
    press(key, alt);
    expect(harness.save()).toEqual(before);
  });
});

/*
 * Drops. The height of the topic dragged says between which rows it goes and its left edge how
 * deep, so a drop is given as `under` a row, `level` steps from its left edge: 0 for the same
 * level, 1 for a child, -1 for the level of its parent.
 */
describe('Dragging a topic in a list', () => {
  const mouse = (type: string, [clientX, clientY]: [number, number]) =>
    new MouseEvent(type, { clientX, clientY, bubbles: true, cancelable: true });

  const toClient = (harness: Harness, x: number, y: number): [number, number] => {
    const screen = harness.designer.getWorkSpace().getScreenManager();
    const origin = screen.getWorkspaceMousePosition(mouse('mousemove', [0, 0]));
    const unit = screen.getWorkspaceMousePosition(mouse('mousemove', [100, 0]));
    const scale = (unit.x - origin.x) / 100;
    return [(x - origin.x) / scale, (y - origin.y) / scale];
  };

  type Grab = { dx: number; dy: number };

  /** Takes the topic, `grab` off its centre, and moves its left edge and centre to `at`. */
  const dragTo = (
    harness: Harness,
    id: number,
    at: { left: number; y: number },
    grab: Grab = { dx: 0, dy: 0 },
  ) => {
    // Selecting a topic may scroll it into view: done before, the press leaves it where it is.
    select(harness, id);
    const start = harness.topic(id).getPosition();
    const { width } = harness.topic(id).getSize();
    const node = harness.topic(id).get2DElement() as unknown as { peer: { _native: SVGElement } };
    const container = harness.designer.getContainer();
    const move = (type: string, x: number, y: number) =>
      mouse(type, toClient(harness, x + grab.dx, y + grab.dy));
    const end = { x: at.left + width / 2, y: at.y };

    node.peer._native.dispatchEvent(move('mousedown', start.x, start.y));
    container.dispatchEvent(move('mousemove', start.x + 8, start.y + 8));
    container.dispatchEvent(move('mousemove', end.x, end.y));
    return { release: () => container.dispatchEvent(move('mouseup', end.x, end.y)) };
  };

  const under = (harness: Harness, row: number, level: number) => ({
    left: box(harness, row).left + level * LIST_INDENT,
    y: box(harness, row).bottom + LIST_ROW_PADDING,
  });

  const pivotOf = (harness: Harness): DragPivot =>
    (
      harness.designer as unknown as { _dragManager: { getDragPivot(): DragPivot } }
    )._dragManager.getDragPivot();

  it.each([
    // Under a topic with no children: its sibling, its child, or a level of the ones above.
    ['B under A1, same level', 2, 11, 0, [0, [1, [11], [2], [12, [121]]], [3, [31]]]],
    ['B under A1, a level in', 2, 11, 1, [0, [1, [11, [2]], [12, [121]]], [3, [31]]]],
    // Between A1 and A2, both of A: there is no level left of theirs to go to.
    ['B under A1, a level out', 2, 11, -1, [0, [1, [11], [2], [12, [121]]], [3, [31]]]],
    // A2a ends three branches at once: every level is open.
    ['D under A2a, a level in', 3, 121, 1, [0, [1, [11], [12, [121, [3, [31]]]]], [2]]],
    ['D under A2a, same level', 3, 121, 0, [0, [1, [11], [12, [121], [3, [31]]]], [2]]],
    ['D under A2a, a level out', 3, 121, -1, [0, [1, [11], [12, [121]], [3, [31]]], [2]]],
    ['D under A2a, two levels out', 3, 121, -2, [0, [1, [11], [12, [121]]], [3, [31]], [2]]],
    ['D under A2a, far too far out', 3, 121, -4, [0, [1, [11], [12, [121]]], [3, [31]], [2]]],
    // Under a topic with open children, only its first child fits.
    ['B under A, a level in', 2, 1, 1, [0, [1, [2], [11], [12, [121]]], [3, [31]]]],
    ['B under A, same level', 2, 1, 0, [0, [1, [2], [11], [12, [121]]], [3, [31]]]],
    ['B under the central topic', 2, 0, 1, [0, [2], [1, [11], [12, [121]]], [3, [31]]]],
    // A collapsed topic takes no children: what is dropped would vanish into it.
    ['B under D, a level in', 2, 3, 1, [0, [1, [11], [12, [121]]], [3, [31]], [2]]],
    ['B under D, same level', 2, 3, 0, [0, [1, [11], [12, [121]]], [3, [31]], [2]]],
    // A whole branch, and out of its own parent.
    ['A2 under B, same level', 12, 2, 0, [0, [1, [11]], [2], [12, [121]], [3, [31]]]],
    ['A under B, a level in', 1, 2, 1, [0, [2, [1, [11], [12, [121]]]], [3, [31]]]],
  ] as [string, number, number, number, Shape][])('%s', async (_name, id, row, level, expected) => {
    const harness = await open();
    const before = harness.save();
    dragTo(harness, id, under(harness, row, level)).release();
    expectUndoable(harness, before, expected);
  });

  it('puts a topic back when it is dropped where it was', async () => {
    const harness = await open();
    for (const id of [1, 11, 12, 121, 2, 3]) {
      const { left } = box(harness, id);
      const { y } = harness.topic(id).getPosition();
      dragTo(harness, id, { left, y }).release();
      expect(shapeOf(harness)).toEqual(INITIAL);
    }
    expect(expectTidy(harness)).toEqual(LIST_ROWS);
  });

  it('drops in the same place wherever the mouse took the topic', async () => {
    const shapes = [];
    for (const grab of [
      { dx: 0, dy: 0 },
      { dx: -25, dy: -6 },
      { dx: 25, dy: 6 },
    ]) {
      const harness = await open();
      dragTo(harness, 2, under(harness, 11, 0), grab).release();
      shapes.push(shapeOf(harness));
    }
    expect(shapes[0]).toEqual([0, [1, [11], [2], [12, [121]]], [3, [31]]]);
    expect(shapes[1]).toEqual(shapes[0]);
    expect(shapes[2]).toEqual(shapes[0]);
  });

  it('never drops a topic in its own branch', async () => {
    const harness = await open();
    const before = harness.save();
    dragTo(harness, 1, under(harness, 121, 1)).release();
    // A is above its own rows: under the central topic, where it was.
    expect(shapeOf(harness)).toEqual(INITIAL);
    harness.designer.undo();
    expect(harness.save()).toEqual(before);
  });

  it('moves a topic to a floating list, and out of it', async () => {
    const harness = await open();
    dragTo(harness, 2, under(harness, 5, 1)).release();
    expect(byOrder(harness, 5)).toEqual([2, 51]);
    dragTo(harness, 51, under(harness, 1, 1)).release();
    expect(byOrder(harness, 1)).toEqual([51, 11, 12]);
    expectTidy(harness);
  });

  it('leaves the topic floating, where it is dropped, away from every row', async () => {
    const harness = await open();
    const before = harness.save();
    const { width } = harness.topic(2).getSize();
    dragTo(harness, 2, { left: 500, y: -300 }).release();
    expect(parentOf(harness, 2)).toBeUndefined();
    const { x, y } = harness.topic(2).getPosition();
    // In whole pixels, as it is saved.
    expect(x).toBe(Math.ceil(500 + width / 2));
    expect(y).toBe(-300);
    expect(shapeOf(harness)).toEqual([0, [1, [11], [12, [121]]], [3, [31]]]);
    expectTidy(harness);
    harness.designer.undo();
    expect(harness.save()).toEqual(before);
  });

  it.each([
    ['above the central topic', { left: 0, y: -200 }],
    ['far to the right', { left: 700, y: 100 }],
    ['far to the left', { left: -700, y: 100 }],
    ['far below the last row', { left: 0, y: 700 }],
  ])('connects to nothing %s', async (_name, at) => {
    const harness = await open();
    const drag = dragTo(harness, 2, at);
    expect(pivotOf(harness).getTargetTopic()).toBeUndefined();
    drag.release();
    expect(parentOf(harness, 2)).toBeUndefined();
  });

  it('shows where the topic would go while it is dragged', async () => {
    const harness = await open();
    const drag = dragTo(harness, 2, under(harness, 11, 1));
    const pivot = pivotOf(harness);
    expect(pivot.isVisible()).toBe(true);
    expect(pivot.getTargetTopic()).toBe(harness.topic(11));
    const { x, y } = pivot.getPosition();
    expect(x - DragPivot.DEFAULT_PIVOT_SIZE.width / 2).toBeCloseTo(
      box(harness, 11).left + LIST_INDENT,
    );
    expect(y).toBeCloseTo(box(harness, 11).bottom + LIST_ROW_PADDING);
    drag.release();
    expect(pivot.isVisible()).toBe(false);
  });

  it('lands where the mark was, whatever is dragged under whatever row', async () => {
    const harness = await open();
    const before = harness.save();
    let drops = 0;
    for (const id of [1, 11, 12, 121, 2, 3]) {
      for (const row of LIST_ROWS) {
        for (const level of [-2, -1, 0, 1, 2]) {
          const drag = dragTo(harness, id, under(harness, row, level));
          const pivot = pivotOf(harness);
          const target = pivot.getTargetTopic()?.getId();
          const mark = pivot.getPosition().x - DragPivot.DEFAULT_PIVOT_SIZE.width / 2;
          drag.release();
          if (target !== undefined) {
            drops += 1;
            expect(parentOf(harness, id)).toBe(target);
            // A topic put back in its place shows its own box instead of the mark.
            if (harness.save() !== before) {
              expect(box(harness, id).left).toBeCloseTo(mark);
            }
            expectTidy(harness);
          }
          harness.designer.undo();
          expect(harness.save()).toBe(before);
        }
      }
    }
    expect(drops).toBeGreaterThan(150);
  });

  it('leaves everything in place when Escape cancels the drag', async () => {
    const harness = await open();
    const before = harness.save();
    dragTo(harness, 2, under(harness, 11, 1));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(harness.save()).toEqual(before);
    expect(expectTidy(harness)).toEqual(LIST_ROWS);
  });
});
