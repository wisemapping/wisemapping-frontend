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
import { $assert } from '../util/assert';
import type PositionType from '../PositionType';
import type SizeType from '../SizeType';
import type ChildrenSorterStrategy from './ChildrenSorterStrategy';
import type LayoutSorters from './LayoutSorters';
import Node from './Node';
import type RootedTreeSet from './RootedTreeSet';
import type LayoutStrategy from './strategy/LayoutStrategy';

/**
 * What a layout is made of. A new layout extends it, and does not compile until it has all of its
 * layers:
 *
 * 1. `sorters`: where each topic goes, those around the central one and the rest.
 * 2. `strategy`: what the canvas asks of it: the lines, the drag, the arrow keys, the buttons.
 * 3. `renumber`: the orders of the topics of a map that comes from another layout.
 * 4. `layout`: the pass that puts the topics where the sorters say (ContiguousLayout has it, and the
 *    orders, for a layout with a single sequence of main topics).
 *
 * It is then registered in LAYOUTS, which is keyed by LayoutType. It has no state: there is one of
 * each, for all the maps.
 */
abstract class AbstractLayout {
  protected abstract readonly sorters: LayoutSorters;

  abstract readonly strategy: LayoutStrategy;

  /** Puts every topic in its place. */
  abstract layout(treeSet: RootedTreeSet): void;

  /**
   * Gives the children of a node that comes from another layout the orders of this one.
   * @param previousSorter the one that laid them out
   */
  protected abstract renumber(
    children: Node[],
    previousSorter: ChildrenSorterStrategy,
    isCentral: boolean,
  ): void;

  createNode(id: number, size: SizeType, position: PositionType, type: string): Node {
    $assert(typeof id === 'number', 'id can not be null');
    return new Node(id, size, position, this._sorterFor(type === 'root'));
  }

  /**
   * Takes over the topics of another layout: gives them its sorters, and orders these accept.
   * The other tree roots, floating topics, get the sorter of a topic, as createNode gives them.
   */
  migrateFromLayout(treeSet: RootedTreeSet, centralId: number): void {
    treeSet
      .getTreeRoots()
      .forEach((root) => this._migrateBranch(treeSet, root, root.getId() === centralId));
  }

  private _migrateBranch(treeSet: RootedTreeSet, node: Node, isCentral: boolean): void {
    // Also a node without children yet: it would otherwise keep the sorter of the other layout for
    // the children it gets.
    const previousSorter = node.getSorter();
    node.setSorter(this._sorterFor(isCentral));

    const children = treeSet.getChildren(node);
    this.renumber(children, previousSorter, isCentral);
    children.forEach((child) => this._migrateBranch(treeSet, child, false));
  }

  private _sorterFor(isCentral: boolean): ChildrenSorterStrategy {
    return isCentral ? this.sorters.central : this.sorters.topic;
  }

  /** By the order they have, whatever the layout that gave it. */
  protected static byOrder(children: Node[]): Node[] {
    return [...children].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));
  }

  connectNode(treeSet: RootedTreeSet, parentId: number, childId: number, order: number): void {
    const parent = treeSet.find(parentId);
    const child = treeSet.find(childId);

    // Insert the new node ...
    const sorter = parent.getSorter();
    sorter.insert(treeSet, parent, child, order);

    // Connect the new node ...
    treeSet.connect(parentId, childId);

    // Fire a basic validation ...
    sorter.verify(treeSet, parent);
  }

  disconnectNode(treeSet: RootedTreeSet, nodeId: number): void {
    const node = treeSet.find(nodeId);
    const parent = treeSet.getParent(node);
    if (!parent) {
      throw new Error('Node already disconnected');
    }

    // Remove from children list ...
    const sorter = parent.getSorter();
    sorter.detach(treeSet, node);

    // Disconnect the node ...
    treeSet.disconnect(nodeId);

    // Fire a basic validation ...
    parent.getSorter().verify(treeSet, parent);
  }
}

export default AbstractLayout;
