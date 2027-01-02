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
import { getOrThrow } from '../util/getOrThrow';
import type Node from './Node';
import type ChildrenSorterStrategy from './ChildrenSorterStrategy';
import type ContiguousSorter from './ContiguousSorter';
import LayoutPass from './LayoutPass';
import type LayoutSorters from './LayoutSorters';
import AbstractLayout from './AbstractLayout';
import type RootedTreeSet from './RootedTreeSet';

/**
 * A layout whose topics have contiguous orders, the main ones included. What tells one from another
 * is where its sorters put the children.
 */
abstract class ContiguousLayout extends AbstractLayout {
  protected abstract override readonly sorters: LayoutSorters<ContiguousSorter>;

  layout(treeSet: RootedTreeSet): void {
    const roots = treeSet.getTreeRoots();
    roots.forEach((node) => {
      // The branch widths are measured once, the first time a parent needs them.
      this.layoutChildren(treeSet, node, new LayoutPass(treeSet, node));
    });
  }

  protected renumber(children: Node[], previousSorter: ChildrenSorterStrategy): void {
    this.orderFrom(previousSorter, children).forEach((child, index) => child.setOrder(index));
  }

  /** The order the children that `previousSorter` laid out take in this layout. */
  protected orderFrom(previousSorter: ChildrenSorterStrategy, children: Node[]): Node[] {
    // A mind map alternates the sides as topics are added, so by order they would come out
    // shuffled: one side goes after the other. Back in it, the first half is the right side.
    return previousSorter.inReadingOrder(children);
  }

  /**
   * Places the children of `node`, then their own children, down the tree. Every
   * parent is laid out on every pass, as in MindmapLayout.layoutChildren: with the branches
   * measured once per pass it costs a walk of its children, and a child already in place is not
   * moved.
   */
  private layoutChildren(treeSet: RootedTreeSet, node: Node, pass: LayoutPass): void {
    const children = treeSet.getShownChildren(node);
    if (children.length === 0) {
      return;
    }

    const sorter = node.getSorter();
    const offsetById = sorter.computeOffsets(treeSet, node, pass.extentsFor(sorter));
    const parentPosition = node.getPosition();

    children.forEach((child) => {
      const offset = getOrThrow(offsetById, child.getId(), 'offset of the child');
      pass.moveBranch(child, { x: parentPosition.x + offset.x, y: parentPosition.y + offset.y });
    });

    // Continue reordering the children nodes
    children.forEach((child) => {
      this.layoutChildren(treeSet, child, pass);
    });
  }
}

export default ContiguousLayout;
