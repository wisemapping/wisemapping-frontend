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
import LayoutManager from '../../../src/components/layout/LayoutManager';
import MindmapCentralSorter from '../../../src/components/layout/mindmap/CentralSorter';
import MindmapTopicSorter from '../../../src/components/layout/mindmap/TopicSorter';
import ListSorter from '../../../src/components/layout/list/Sorter';
import TreeSorter from '../../../src/components/layout/tree/Sorter';

const ROOT_SIZE = { width: 140, height: 90 };
const SIZE = { width: 80, height: 30 };

/** Switching layouts gives every node the sorter of the new layout, children or not (BL5-82). */
describe('layout switch migration (BL5-82)', () => {
  it('gives a childless central topic the mind map sorter', () => {
    const manager = new LayoutManager(0, ROOT_SIZE, 'tree');
    manager.setLayoutType('mindmap');

    expect(manager.find(0).getSorter()).toBeInstanceOf(MindmapCentralSorter);

    // Its first two children go to either side, as in a mind map, not under it.
    manager.addNode(1, SIZE, { x: 0, y: 0 }).connectNode(0, 1, 0);
    manager.addNode(2, SIZE, { x: 0, y: 0 }).connectNode(0, 2, 1);
    manager.layout(true);
    expect(manager.find(1).getPosition().x).toBeGreaterThan(0);
    expect(manager.find(2).getPosition().x).toBeLessThan(0);
  });

  it('gives childless topics the sorter of the new layout, both ways', () => {
    const manager = new LayoutManager(0, ROOT_SIZE, 'tree');
    manager.addNode(1, SIZE, { x: 0, y: 0 }).connectNode(0, 1, 0);
    manager.addNode(2, SIZE, { x: 0, y: 0 }).connectNode(1, 2, 0);

    manager.setLayoutType('mindmap');
    expect(manager.find(1).getSorter()).toBeInstanceOf(MindmapTopicSorter);
    expect(manager.find(2).getSorter()).toBeInstanceOf(MindmapTopicSorter);

    manager.setLayoutType('tree');
    [0, 1, 2].forEach((id) => expect(manager.find(id).getSorter()).toBeInstanceOf(TreeSorter));
  });

  // A floating topic is the root of its own tree, but createNode gives it the sorter of a topic:
  // its children are on one side of it, not spread on both like the central topic's (BL5-130).
  it('gives a floating topic the sorter of a topic, as when it is created', () => {
    const manager = new LayoutManager(0, ROOT_SIZE, 'mindmap');
    manager.addNode(5, SIZE, { x: 400, y: 400 });
    expect(manager.find(5).getSorter()).toBeInstanceOf(MindmapTopicSorter);

    manager.setLayoutType('tree');
    manager.addNode(6, SIZE, { x: 0, y: 0 }).connectNode(5, 6, 0);
    manager.addNode(7, SIZE, { x: 0, y: 0 }).connectNode(5, 7, 1);
    manager.addNode(8, SIZE, { x: 0, y: 0 }).connectNode(5, 8, 2);
    manager.setLayoutType('mindmap');

    expect(manager.find(0).getSorter()).toBeInstanceOf(MindmapCentralSorter);
    expect(manager.find(5).getSorter()).toBeInstanceOf(MindmapTopicSorter);
    expect([6, 7, 8].map((id) => manager.find(id).getOrder())).toEqual([0, 1, 2]);
    // All on one side of the floating topic, one under the other.
    const floating = manager.find(5).getPosition();
    const children = [6, 7, 8].map((id) => manager.find(id).getPosition());
    children.forEach((child) => expect(child.x).toBeGreaterThan(floating.x));
    expect(children[0]!.y).toBeLessThan(children[1]!.y);
    expect(children[1]!.y).toBeLessThan(children[2]!.y);
  });
});

describe('switching to and from the list', () => {
  /** A mind map with `count` main topics, 1..count, added one by one: they alternate the sides. */
  const mindmap = (count: number): LayoutManager => {
    const manager = new LayoutManager(0, ROOT_SIZE, 'mindmap');
    for (let id = 1; id <= count; id++) {
      const { order } = manager.predict(0, undefined, undefined);
      manager.addNode(id, SIZE, { x: 0, y: 0 }).connectNode(0, id, order);
      manager.layout(true);
    }
    return manager;
  };
  const ids = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
  const topToBottom = (manager: LayoutManager, of: number[]) =>
    [...of].sort((a, b) => manager.find(a).getPosition().y - manager.find(b).getPosition().y);
  const isRight = (manager: LayoutManager, id: number) => manager.find(id).getPosition().x > 0;

  it('reads a mind map right side first, then the left one, each from top to bottom', () => {
    const manager = mindmap(5);
    const right = topToBottom(
      manager,
      ids(5).filter((id) => isRight(manager, id)),
    );
    const left = topToBottom(
      manager,
      ids(5).filter((id) => !isRight(manager, id)),
    );
    expect(right).toEqual([1, 3, 5]);

    manager.setLayoutType('list');
    expect(topToBottom(manager, ids(5))).toEqual([...right, ...left]);
    expect([1, 3, 5, 2, 4].map((id) => manager.find(id).getOrder())).toEqual([0, 1, 2, 3, 4]);
  });

  it.each([1, 2, 3, 6, 7])('gives a mind map of %i main topics its two sides back', (count) => {
    const manager = mindmap(count);
    const before = ids(count).map((id) => ({
      order: manager.find(id).getOrder(),
      position: manager.find(id).getPosition(),
    }));
    manager.setLayoutType('list');
    manager.setLayoutType('mindmap');
    expect(
      ids(count).map((id) => ({
        order: manager.find(id).getOrder(),
        position: manager.find(id).getPosition(),
      })),
    ).toEqual(before);
  });

  it('keeps the sequence of a tree, both ways', () => {
    const manager = new LayoutManager(0, ROOT_SIZE, 'tree');
    ids(5).forEach((id) => manager.addNode(id, SIZE, { x: 0, y: 0 }).connectNode(0, id, id - 1));
    manager.layout(true);
    const before = ids(5).map((id) => manager.find(id).getPosition());

    manager.setLayoutType('list');
    expect(topToBottom(manager, ids(5))).toEqual(ids(5));
    manager.setLayoutType('tree');
    expect(ids(5).map((id) => manager.find(id).getPosition())).toEqual(before);
  });

  it('gives every node its sorter, childless, collapsed and floating ones included', () => {
    const manager = mindmap(2);
    manager.addNode(11, SIZE, { x: 0, y: 0 }).connectNode(1, 11, 0);
    manager.updateShrinkState(1, true);
    manager.addNode(5, SIZE, { x: 400, y: 400 });

    manager.setLayoutType('list');
    [0, 1, 2, 5, 11].forEach((id) =>
      expect(manager.find(id).getSorter()).toBeInstanceOf(ListSorter),
    );
    expect(manager.getOrientation()).toBe('indented');
    expect(manager.getLayoutType()).toBe('list');
    expect(manager.find(1).areChildrenShrunken()).toBe(true);
    expect(manager.find(5).getPosition()).toEqual({ x: 400, y: 400 });

    manager.setLayoutType('mindmap');
    expect(manager.find(0).getSorter()).toBeInstanceOf(MindmapCentralSorter);
    [1, 2, 5, 11].forEach((id) =>
      expect(manager.find(id).getSorter()).toBeInstanceOf(MindmapTopicSorter),
    );
  });
});
