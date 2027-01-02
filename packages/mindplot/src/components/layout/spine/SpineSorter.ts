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
import type PositionType from '../../PositionType';
import type { SorterPrediction } from '../ChildrenSorterStrategy';
import { LIST_INDENT } from '../list/listGeometry';
import ListSorter from '../list/ListSorter';
import type Node from '../Node';
import type RootedTreeSet from '../RootedTreeSet';

/** How far a branch goes to the left and to the right of the left edge of its topic. */
export type BranchSpan = { left: number; right: number };

/** What a list of rows under a topic takes along x, with the boundaries in it. */
export const listSpan = (treeSet: RootedTreeSet, node: Node): BranchSpan => {
  let left = 0;
  let right = node.getSize().width;
  if (!node.areChildrenShrunken()) {
    treeSet.getShownChildren(node).forEach((child) => {
      const span = listSpan(treeSet, child);
      left = Math.min(left, LIST_INDENT + span.left);
      right = Math.max(right, LIST_INDENT + span.right);
    });
  }
  const padding = node.getBoundaryPadding();
  return { left: left - padding, right: right + padding };
};

/**
 * Places the main topics along the spine that comes out of the central topic. Their branches are
 * measured as those of a list, which is how they are laid out.
 */
abstract class SpineSorter extends ListSorter {
  /** Where a main topic at `position` joins the spine, along x. */
  protected abstract jointAt(central: Node, main: Node, position: PositionType): number;

  /** 1 when the main topics follow each other to the right, -1 when they do it to the left. */
  protected abstract readonly heading: 1 | -1;

  /** The centre of the mark of a topic dropped between two others, or at an end of the spine. */
  protected abstract markAt(
    central: Node,
    index: number,
    before: number | undefined,
    after: number | undefined,
  ): PositionType;

  override predict(
    treeSet: RootedTreeSet,
    central: Node,
    node: Node | undefined,
    position: PositionType | undefined,
  ): SorterPrediction {
    const siblings = this._getSortedChildren(treeSet, central).filter((child) => child !== node);
    const shown = siblings.filter((child) => !child.isHidden());
    const joints = shown.map((child) => this.jointAt(central, child, child.getPosition()));

    // A topic being added goes last.
    if (!node) {
      const mark = this.markAt(central, shown.length, joints[joints.length - 1], undefined);
      return { order: siblings.length, position: mark };
    }

    // If position not provided, keep current position
    if (!position) {
      return { order: node.getOrder() ?? 0, position: node.getPosition() };
    }

    // It goes after those that join the spine before it does. Once it is detached its siblings are
    // renumbered 0..n-1, so the index among them is the order to insert it at.
    const dropped = this.jointAt(central, node, position);
    const index = joints.filter((joint) => (dropped - joint) * this.heading > 0).length;
    const previous = shown[index - 1];
    return {
      order: previous ? siblings.indexOf(previous) + 1 : 0,
      position: this.markAt(central, index, joints[index - 1], joints[index]),
    };
  }
}

export default SpineSorter;
