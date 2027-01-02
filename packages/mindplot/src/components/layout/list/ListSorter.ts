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
import type { SorterPrediction } from '../ChildrenSorterStrategy';
import ContiguousSorter from '../ContiguousSorter';
import { LIST_DROP_MARK_WIDTH, LIST_INDENT, LIST_ROW_PADDING } from './listGeometry';
import type Node from '../Node';
import type PositionType from '../../PositionType';
import type RootedTreeSet from '../RootedTreeSet';

/**
 * Lays the children of a topic out as the rows of an indented list: one under the other, below
 * their parent, all starting LIST_INDENT right of where it starts. A branch takes the rows of all
 * its open topics, so no two topics of a map ever share one.
 */
class ListSorter extends ContiguousSorter {
  protected readonly name: string = 'ListSorter';

  predict(
    treeSet: RootedTreeSet,
    parent: Node,
    node: Node | undefined,
    position: PositionType | undefined,
  ): SorterPrediction {
    const siblings = this._getSortedChildren(treeSet, parent).filter((child) => child !== node);
    const shown = siblings.filter((child) => !child.isHidden());

    // A topic being added goes last.
    if (!node) {
      return {
        order: siblings.length,
        position: this._dropMark(treeSet, parent, shown[shown.length - 1]),
      };
    }

    // If position not provided, keep current position
    if (!position) {
      return { order: node.getOrder() ?? 0, position: node.getPosition() };
    }

    // A topic being dragged goes after the siblings whose centre is above it. Once it is detached
    // they are renumbered 0..n-1, so the index among them is the order to insert it at.
    const above = shown.filter((child) => child.getPosition().y < position.y);
    const previous = above[above.length - 1];
    const order = previous ? siblings.indexOf(previous) + 1 : 0;
    return { order, position: this._dropMark(treeSet, parent, previous) };
  }

  /**
   * The centre of the mark of a child of `parent` that would go right after `previous` and its
   * branch, or first without one: in the gap between the two rows, where the child would start.
   */
  protected _dropMark(
    treeSet: RootedTreeSet,
    parent: Node,
    previous: Node | undefined,
  ): PositionType {
    const x = parent.getPosition().x - parent.getSize().width / 2 + LIST_INDENT;
    const above = previous ?? parent;
    const rowTop = above.getPosition().y - above.getSize().height / 2 - LIST_ROW_PADDING;
    const height = previous
      ? this._computeChildrenHeight(treeSet, previous)
      : parent.getSize().height + LIST_ROW_PADDING * 2;
    // The branch before it starts higher with a boundary.
    return {
      x: x + LIST_DROP_MARK_WIDTH / 2,
      y: rowTop - (previous?.getBoundaryPadding() ?? 0) + height,
    };
  }

  computeOffsets(
    treeSet: RootedTreeSet,
    node: Node,
    extentById?: Map<number, number>,
  ): Map<number, PositionType> {
    const { width, height } = node.getSize();
    const left = -width / 2 + LIST_INDENT;
    let rowTop = height / 2 + LIST_ROW_PADDING;

    const result = new Map<number, PositionType>();
    this._getShownSortedChildren(treeSet, node).forEach((child) => {
      const size = child.getSize();
      result.set(child.getId(), {
        x: left + size.width / 2,
        y: rowTop + child.getBoundaryPadding() + LIST_ROW_PADDING + size.height / 2,
      });
      rowTop += this._getBranchHeight(treeSet, child, extentById);
    });
    return result;
  }

  /** Height of a branch: its own row, and then the rows of its children, unless collapsed. */
  override _computeChildrenHeight(
    treeSet: RootedTreeSet,
    node: Node,
    heightCache?: Map<number, number>,
  ): number {
    let result = node.getSize().height + (LIST_ROW_PADDING + node.getBoundaryPadding()) * 2;
    if (!node.areChildrenShrunken()) {
      treeSet.getShownChildren(node).forEach((child) => {
        result += this._computeChildrenHeight(treeSet, child, heightCache);
      });
    }
    heightCache?.set(node.getId(), result);
    return result;
  }

  // Not the heights of the other sorters, where a topic sits beside its children.
  override getBranchExtentKey(): string {
    return `list:${LIST_ROW_PADDING}`;
  }

  override getVerticalPadding(): number {
    return LIST_ROW_PADDING;
  }

  toString(): string {
    return 'List Sorter';
  }
}

export default ListSorter;
