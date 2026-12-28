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
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import Mindmap from '../../../src/components/model/Mindmap';
import NodeModel from '../../../src/components/model/NodeModel';
import { randomFrom } from '../designer/random-edits';

// BL5-189: Mindmap.findNodeById walked the branches on every call, so R lookups cost R·N. It now
// keeps an id index of its own, that follows the nodes added and removed.

// A central topic with `count` main topics, each with one child: 1 + 2 * count nodes.
const buildMap = (count: number) => {
  const mindmap = new Mindmap();
  const central = mindmap.createNode('CentralTopic', 1000);
  mindmap.addBranch(central);
  const ids: number[] = [central.getId()];
  for (let i = 0; i < count; i++) {
    const main = mindmap.createNode('MainTopic', 2000 + i);
    const child = mindmap.createNode('MainTopic', 3000 + i);
    main.append(child);
    central.append(main);
    ids.push(main.getId(), child.getId());
  }
  return { mindmap, central, ids };
};

describe('Mindmap.findNodeById index (BL5-189)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads each node once for many lookups, not once per lookup', () => {
    const { mindmap, ids } = buildMap(100);
    const getId = jest.spyOn(NodeModel.prototype, 'getId');

    ids.forEach((id) => expect(mindmap.findNodeById(id)?.getId()).toBe(id));

    // One walk of the 201 nodes builds the index; each lookup then reads the id of the node it
    // found (the two getId calls of the expect included). The walk per lookup read ~20 000.
    expect(getId.mock.calls.length).toBeLessThanOrEqual(ids.length * 4);
  });

  it('finds a node added after a lookup, and not one removed', () => {
    const { mindmap, central } = buildMap(3);
    expect(mindmap.findNodeById(42)).toBeUndefined();

    const added = mindmap.createNode('MainTopic', 42);
    central.append(added);
    expect(mindmap.findNodeById(42)).toBe(added);

    central.removeChild(added);
    expect(mindmap.findNodeById(42)).toBeUndefined();
  });

  it('finds the children of a branch added with them, and of an isolated branch removed', () => {
    const { mindmap } = buildMap(1);
    const isolated = mindmap.createNode('MainTopic', 50);
    const child = mindmap.createNode('MainTopic', 51);
    isolated.append(child);
    expect(mindmap.findNodeById(51)).toBeUndefined();

    mindmap.addBranch(isolated);
    expect(mindmap.findNodeById(51)).toBe(child);

    mindmap.removeBranch(isolated);
    expect(mindmap.findNodeById(51)).toBeUndefined();
  });

  it('follows a node to its new parent, and a node whose id changed', () => {
    const { mindmap, central } = buildMap(2);
    const node = mindmap.findNodeById(3000)!;
    node.getParent()!.removeChild(node);
    central.append(node);
    expect(mindmap.findNodeById(3000)).toBe(node);

    node.setId(77);
    expect(mindmap.findNodeById(3000)).toBeUndefined();
    expect(mindmap.findNodeById(77)).toBe(node);
  });

  it('finds the first of two nodes with the same id, as the walk did, and nothing for NaN', () => {
    const { mindmap, central } = buildMap(1);
    const duplicate = mindmap.createNode('MainTopic', 2000);
    central.append(duplicate);

    expect(mindmap.findNodeById(2000)).toBe(central.getChildren()[0]);
    expect(mindmap.findNodeById(Number.NaN)).toBeUndefined();
  });

  it('does not read the map again after each change', () => {
    const { mindmap, central } = buildMap(500);
    mindmap.findNodeById(1000);
    const getId = jest.spyOn(NodeModel.prototype, 'getId');
    for (let i = 0; i < 100; i += 1) {
      const added = mindmap.createNode('MainTopic', 5000 + i);
      central.append(added);
      expect(mindmap.findNodeById(5000 + i)).toBe(added);
      central.removeChild(added);
      expect(mindmap.findNodeById(5000 + i)).toBeUndefined();
    }
    // Building it again would read the 1001 nodes each time.
    expect(getId.mock.calls.length).toBeLessThan(2000);
  });

  it('is not built again because another map changed', () => {
    const { mindmap } = buildMap(100);
    const other = buildMap(1);
    mindmap.findNodeById(1000);
    const getId = jest.spyOn(NodeModel.prototype, 'getId');
    other.central.append(other.mindmap.createNode('MainTopic', 1));
    mindmap.findNodeById(1000);
    expect(getId.mock.calls.length).toBeLessThan(5);
  });

  it('has the nodes of a branch that comes from another map', () => {
    const { mindmap, central } = buildMap(1);
    const other = buildMap(1).mindmap;
    const branch = other.createNode('MainTopic', 60);
    const child = other.createNode('MainTopic', 61);
    branch.append(child);
    mindmap.findNodeById(1000);
    central.append(branch);
    expect(mindmap.findNodeById(61)).toBe(child);

    // They tell their new map what changes.
    child.append(other.createNode('MainTopic', 62));
    child.setId(63);
    expect(child.getMindmap()).toBe(mindmap);
    expect(mindmap.findNodeById(61)).toBeUndefined();
    expect(mindmap.findNodeById(63)).toBe(child);
    expect(mindmap.findNodeById(62)).toBeDefined();
  });

  it('keeps a floating node that is connected, and one that is disconnected', () => {
    const { mindmap, central } = buildMap(1);
    const floating = mindmap.createNode('MainTopic', 70);
    floating.append(mindmap.createNode('MainTopic', 71));
    mindmap.addBranch(floating);
    expect(mindmap.findNodeById(71)).toBeDefined();
    floating.connectTo(central);
    expect([70, 71].map((id) => mindmap.findNodeById(id)?.getId())).toEqual([70, 71]);
    floating.disconnect();
    expect([70, 71].map((id) => mindmap.findNodeById(id)?.getId())).toEqual([70, 71]);
  });

  it('finds the same as a walk of the map after any changes', () => {
    [1, 2, 3, 4, 5].forEach((seed) => {
      const random = randomFrom(seed);
      const { mindmap, central } = buildMap(5);
      const walk = (id: number) =>
        mindmap
          .getBranches()
          .map((branch) => branch.findNodeById(id))
          .find((node) => node !== undefined);
      // Few ids, so that some are repeated.
      const anyId = () => (random(12) === 0 ? Number.NaN : 1 + random(25));
      for (let i = 0; i < 300; i += 1) {
        const nodes = [...mindmap.getNodeIds()].flatMap((id) => walk(id) ?? []);
        const node = nodes[random(nodes.length)]!;
        const other = nodes[random(nodes.length)]!;
        const what = random(6);
        if (what < 2) {
          const added = mindmap.createNode('MainTopic', anyId());
          added.append(mindmap.createNode('MainTopic', anyId()));
          if (what === 0) {
            node.append(added);
          } else {
            mindmap.addBranch(added);
          }
        } else if (what === 2 && node !== central) {
          node.setId(1 + random(25));
        } else if (what === 3 && node !== central) {
          const parent = node.getParent();
          if (parent) {
            parent.removeChild(node);
          } else {
            mindmap.removeBranch(node);
          }
        } else if (what === 4 && node.getParent()) {
          node.disconnect();
        } else if (what === 5 && node !== central && !node.getParent()) {
          if (other !== node && !node.isChildNode(other)) {
            node.connectTo(other);
          }
        }
        for (let id = 0; id <= 25; id += 1) {
          expect(mindmap.findNodeById(id)).toBe(walk(id));
        }
        expect(mindmap.findNodeById(1000)).toBe(central);
      }
    });
  });
});

describe('NodeModel.arrangeChildren', () => {
  it('puts the same children in another order, and refuses any others', () => {
    const { mindmap, central } = buildMap(3);
    const reversed = [...central.getChildren()].reverse();
    central.arrangeChildren(reversed);
    expect(central.getChildren()).toEqual(reversed);
    expect(central.getChildren().every((child) => child.getParent() === central)).toBe(true);
    expect(mindmap.findNodeById(2000)).toBe(reversed[2]);

    expect(() => central.arrangeChildren(reversed.slice(1))).toThrow();
    const stranger = mindmap.createNode('MainTopic', 1);
    expect(() => central.arrangeChildren([...reversed.slice(1), stranger])).toThrow();
  });
});
