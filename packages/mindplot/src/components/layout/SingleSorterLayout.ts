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
import { getOrThrow } from '../util/getOrThrow';
import Node from './Node';
import type ChildrenSorterStrategy from './ChildrenSorterStrategy';
import type ContiguousSorter from './ContiguousSorter';
import LayoutPass from './LayoutPass';
import type RootedTreeSet from './RootedTreeSet';
import type SizeType from '../SizeType';
import type PositionType from '../PositionType';
import type { OrientationType } from './LayoutType';
import type NodeLayout from './NodeLayout';

/**
 * A layout with the same sorter for every topic, the central one included, and contiguous orders.
 * What tells one from another is where its sorter puts the children.
 */
abstract class SingleSorterLayout implements NodeLayout {
  private _treeSet: RootedTreeSet;

  // One for all the nodes, so that LayoutPass measures the branches once.
  private _sorter: ContiguousSorter;

  constructor(treeSet: RootedTreeSet, sorter: ContiguousSorter) {
    this._treeSet = treeSet;
    this._sorter = sorter;
  }

  abstract getOrientation(): OrientationType;

  createNode(id: number, size: SizeType, position: PositionType, _type: string): Node {
    $assert(typeof id === 'number', 'id can not be null');
    return new Node(id, size, position, this._sorter);
  }

  connectNode(parentId: number, childId: number, order: number): void {
    const parent = this._treeSet.find(parentId);
    const child = this._treeSet.find(childId);

    // Insert the new node
    const sorter = parent.getSorter();
    sorter.insert(this._treeSet, parent, child, order);

    // Connect the new node
    this._treeSet.connect(parentId, childId);

    // Fire a basic validation
    sorter.verify(this._treeSet, parent);
  }

  disconnectNode(nodeId: number): void {
    const node = this._treeSet.find(nodeId);
    const parent = this._treeSet.getParent(node);
    if (!parent) {
      throw new Error('Node already disconnected');
    }

    // Remove from children list
    const sorter = parent.getSorter();
    sorter.detach(this._treeSet, node);

    // Disconnect the node
    this._treeSet.disconnect(nodeId);

    // Fire a basic validation
    parent.getSorter().verify(this._treeSet, parent);
  }

  layout(): void {
    const roots = this._treeSet.getTreeRoots();
    roots.forEach((node) => {
      // The branch widths are measured once, the first time a parent needs them.
      this.layoutChildren(node, new LayoutPass(this._treeSet, node));
    });
  }

  /**
   * Migrates node ordering from another layout (e.g., BalancedSorter with gaps)
   * to the contiguous orders of this one
   */
  migrateFromLayout(): void {
    const roots = this._treeSet.getTreeRoots();
    roots.forEach((node) => {
      this._migrateNodeOrdering(node);
    });
  }

  /** The order the children that `_previousSorter` laid out take in this layout: the same one. */
  protected orderFrom(_previousSorter: ChildrenSorterStrategy, children: Node[]): Node[] {
    return [...children].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));
  }

  private _migrateNodeOrdering(node: Node): void {
    // Update sorter strategy for all nodes, also the ones without children yet
    const previousSorter = node.getSorter();
    node.setSorter(this._sorter);

    const children = this._treeSet.getChildren(node);
    if (children.length === 0) {
      return;
    }

    const sortedChildren = this.orderFrom(previousSorter, children);

    // Renumber sequentially
    sortedChildren.forEach((child, index) => {
      child.setOrder(index);
    });

    // Recursively fix all descendants
    children.forEach((child) => {
      this._migrateNodeOrdering(child);
    });
  }

  /**
   * Places the children of `node`, then their own children, down the tree. Every
   * parent is laid out on every pass, as in OriginalLayout.layoutChildren: with the branches
   * measured once per pass it costs a walk of its children, and a child already in place is not
   * moved.
   */
  private layoutChildren(node: Node, pass: LayoutPass): void {
    const children = this._treeSet.getChildren(node);
    if (children.length === 0) {
      return;
    }

    const sorter = node.getSorter();
    const offsetById = sorter.computeOffsets(this._treeSet, node, pass.extentsFor(sorter));
    const parentPosition = node.getPosition();

    children.forEach((child) => {
      const offset = getOrThrow(offsetById, child.getId(), 'offset of the child');
      pass.moveBranch(child, { x: parentPosition.x + offset.x, y: parentPosition.y + offset.y });
    });

    // Continue reordering the children nodes
    children.forEach((child) => {
      this.layoutChildren(child, pass);
    });
  }
}

export default SingleSorterLayout;
