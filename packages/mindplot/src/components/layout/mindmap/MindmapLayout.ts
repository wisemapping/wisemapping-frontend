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
import { getOrThrow } from '../../util/getOrThrow';
import type Node from '../Node';
import SymmetricSorter from './SymmetricSorter';
import BalancedSorter from './BalancedSorter';
import type ChildrenSorterStrategy from '../ChildrenSorterStrategy';
import AbstractBasicSorter from '../AbstractBasicSorter';
import LayoutPass from '../LayoutPass';
import AbstractLayout from '../AbstractLayout';
import type RootedTreeSet from '../RootedTreeSet';
import MindmapStrategy from './MindmapStrategy';

/** The mind map: the central topic's children on both sides of it, the branches growing sideways. */
class MindmapLayout extends AbstractLayout {
  protected readonly sorters = { central: new BalancedSorter(), topic: new SymmetricSorter() };

  readonly strategy = new MindmapStrategy();

  layout(treeSet: RootedTreeSet): void {
    const roots = treeSet.getTreeRoots();
    roots.forEach((node) => {
      // Calculate all node heights ...
      const sorter = node.getSorter();
      const heightById = sorter.computeChildrenIdByHeights(treeSet, node);

      // The mind map sorters lay the branches out by these same heights: measure them only once.
      const pass = new LayoutPass(treeSet, node);
      pass.seedExtents(
        AbstractBasicSorter.heightExtentKey(sorter.getVerticalPadding()),
        heightById,
      );

      this.layoutChildren(
        treeSet,
        node,
        heightById,
        pass,
        this.boundedBranches(treeSet, node),
        false,
      );
    });
  }

  /** The nodes with a boundary in their branch, their own included. */
  private boundedBranches(treeSet: RootedTreeSet, root: Node): Set<Node> {
    const result = new Set<Node>();
    const visit = (node: Node): boolean => {
      const inChildren = treeSet.getShownChildren(node).map(visit).includes(true);
      const isBounded = inChildren || node.getBoundaryPadding() > 0;
      if (isBounded) {
        result.add(node);
      }
      return isBounded;
    };
    visit(root);
    return result;
  }

  /** The main topics take a side each: even orders on the right, odd ones on the left. */
  protected renumber(
    children: Node[],
    _previousSorter: ChildrenSorterStrategy,
    isCentral: boolean,
  ): void {
    const sorted = AbstractLayout.byOrder(children);
    // The first half goes on the right.
    const half = Math.ceil(sorted.length / 2);
    sorted.forEach((child, index) => {
      if (isCentral) {
        child.setOrder(index < half ? index * 2 : (index - half) * 2 + 1);
      } else {
        child.setOrder(index);
      }
    });
  }

  /**
   * Places the children of `node` around it, then their own children, down the tree. Every
   * parent is laid out on every pass: where its children go depends on their sizes, orders and
   * branches, on its own size, position and side, and on the shape of the tree, which is more
   * than a change flag can tell. With the branches measured once per pass, laying a parent out
   * costs a walk of its children, and a child already in place is not moved, so a pass that
   * changes nothing moves nothing.
   */
  private layoutChildren(
    treeSet: RootedTreeSet,
    node: Node,
    heightById: Map<number, number>,
    pass: LayoutPass,
    bounded: ReadonlySet<Node>,
    isInside: boolean,
  ): void {
    const children = treeSet.getShownChildren(node);
    if (children.length === 0) {
      return;
    }

    const sorter = node.getSorter();
    const offsetById = sorter.computeOffsets(treeSet, node, pass.extentsFor(sorter));
    const parentPosition = node.getPosition();
    const hasSiblings = children.length > 1;

    const isInsideHere = isInside || node.getBoundaryPadding() > 0;

    children.forEach((child) => {
      const offset = getOrThrow(offsetById, child.getId(), 'offset of the child');

      const newPos = {
        x: parentPosition.x + offset.x,
        y:
          parentPosition.y +
          offset.y +
          (isInsideHere || bounded.has(child)
            ? MindmapLayout.boundedAlignOffset(node, child, heightById, hasSiblings)
            : this.calculateAlignOffset(treeSet, node, child, heightById, hasSiblings)),
      };
      pass.moveBranch(child, newPos);
    });

    // Continue reordering the children nodes ...
    children.forEach((child) => {
      this.layoutChildren(treeSet, child, heightById, pass, bounded, isInsideHere);
    });
  }

  /**
   * As calculateAlignOffset, for a branch with a boundary in it or around it: an only child lines
   * up with its parent only as far as its branch stays in the room it was given, for the boundary
   * not to reach what is next to it.
   */
  private static boundedAlignOffset(
    node: Node,
    child: Node,
    heightById: Map<number, number>,
    hasSiblings: boolean,
  ): number {
    if (hasSiblings) {
      return 0;
    }
    const room = (heightById.get(node.getId()) ?? 0) - node.getBoundaryPadding() * 2;
    const spare = Math.max(0, (room - (heightById.get(child.getId()) ?? 0)) / 2);
    const offset = (node.getSize().height - child.getSize().height) / 2;
    return Math.max(-spare, Math.min(spare, offset));
  }

  /**
   * @param hasSiblings whether `node` has other children than `child`, as getSiblings(child)
   * would tell, without filtering the children of `node` for each of them.
   */
  private calculateAlignOffset(
    treeSet: RootedTreeSet,
    node: Node,
    child: Node,
    heightById: Map<number, number>,
    hasSiblings: boolean,
  ): number {
    let offset = 0;

    const nodeHeight = node.getSize().height;
    const childHeight = child.getSize().height;

    // The start of a sub-branch: a child with siblings and a single child of its own.
    const isStartOfSubBranch = hasSiblings && treeSet.getShownChildren(child).length === 1;
    if (isStartOfSubBranch && MindmapLayout._branchIsTaller(child, heightById)) {
      if (treeSet.hasSinglePathToSingleLeaf(child)) {
        offset =
          (heightById.get(child.getId()) ?? 0) / 2 -
          (childHeight + child.getSorter().getVerticalPadding() * 2) / 2;
      } else {
        offset = treeSet.isLeaf(child) ? 0 : -(childHeight - nodeHeight) / 2;
      }
    } else if (nodeHeight > childHeight) {
      if (hasSiblings) {
        offset = 0;
      } else {
        offset = nodeHeight / 2 - childHeight / 2;
      }
    } else if (childHeight > nodeHeight) {
      if (hasSiblings) {
        offset = 0;
      } else {
        offset = -(childHeight / 2 - nodeHeight / 2);
      }
    }

    return offset;
  }

  static _branchIsTaller(node: Node, heightById: Map<number, number>): boolean {
    return (
      // A node the map has no height for (it holds the children of one node) is not taller.
      (heightById.get(node.getId()) ?? 0) >
      node.getSize().height + node.getSorter().getVerticalPadding() * 2
    );
  }
}
export default MindmapLayout;
