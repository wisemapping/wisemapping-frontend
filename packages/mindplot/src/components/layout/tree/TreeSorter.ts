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
import ContiguousSorter from '../ContiguousSorter';
import type { SorterPrediction } from '../ChildrenSorterStrategy';
import type RootedTreeSet from '../RootedTreeSet';
import type Node from '../Node';
import type PositionType from '../../PositionType';

class TreeSorter extends ContiguousSorter {
  protected readonly name = 'TreeSorter';

  private static INTERNODE_VERTICAL_PADDING = 70; // Increased spacing between parent and child (5x the original 14)

  private static INTERNODE_HORIZONTAL_PADDING = 5; // Very compact horizontal spacing (75% reduction)

  predict(
    graph: RootedTreeSet,
    parent: Node,
    node: Node | undefined,
    position: PositionType | undefined,
  ): SorterPrediction {
    // If node is being added (not dragged)
    if (!node) {
      const parentChildren = graph.getChildren(parent);
      const order = parentChildren.length;

      const result = {
        x: parent.getPosition().x,
        y: parent.getPosition().y + parent.getSize().height + TreeSorter.INTERNODE_VERTICAL_PADDING,
      };
      return { order, position: result };
    }

    // If position not provided, keep current position
    if (!position) {
      return { order: node.getOrder() ?? 0, position: node.getPosition() };
    }

    // Node is being dragged - determine order based on horizontal position.
    // Once the node is detached its remaining siblings are renumbered 0..n-1 in this
    // sorted order, so an index into this array is also the order to insert at.
    const siblings = graph
      .getChildren(parent)
      .filter((child) => child !== node)
      .sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));
    const parentChildren = siblings.filter((child) => !child.isHidden());

    const firstChild = parentChildren[0];
    if (!firstChild) {
      const result = {
        x: parent.getPosition().x,
        y: parent.getPosition().y + parent.getSize().height + TreeSorter.INTERNODE_VERTICAL_PADDING,
      };
      return { order: 0, position: result };
    }

    // Find position in order based on X coordinate
    let index = 0;
    parentChildren.forEach((child, i) => {
      if (position.x > child.getPosition().x) {
        index = i + 1;
      }
    });

    // Calculate Y position (all children at same level)
    const yPos =
      parent.getPosition().y + parent.getSize().height + TreeSorter.INTERNODE_VERTICAL_PADDING;

    // Calculate X position - between siblings or at edges
    // index is in [0, parentChildren.length]: no child before it, no child after it, or both.
    const prevChild = parentChildren[index - 1];
    const nextChild = parentChildren[index];
    let xPos: number;
    if (!prevChild) {
      // Before first child: half a gap left of it, as between two children
      xPos = firstChild.getPosition().x - this._halfSiblingGapX(parentChildren, 0);
    } else if (!nextChild) {
      // After last child: half a gap right of it
      xPos = prevChild.getPosition().x + this._halfSiblingGapX(parentChildren, index - 1);
    } else {
      // Between two children
      xPos = (prevChild.getPosition().x + nextChild.getPosition().x) / 2;
    }

    const order = prevChild ? siblings.indexOf(prevChild) + 1 : 0;
    return { order, position: { x: xPos, y: yPos } };
  }

  /**
   * Half the gap, in x, between the centre of children[index] and the next child in the list (the
   * one before it, for the last), as AbstractBasicSorter._halfSiblingGap in y. A lone child counts
   * the gap the layout leaves between two leaves of its width.
   */
  private _halfSiblingGapX(children: Node[], index: number): number {
    const child = children[index];
    if (!child) {
      // Every caller passes the index of a child it already holds.
      throw new Error(`No child at index ${index}.`);
    }
    const neighbour = children[index === 0 ? 1 : index - 1];
    const gap = neighbour
      ? Math.abs(neighbour.getPosition().x - child.getPosition().x)
      : child.getSize().width + TreeSorter.INTERNODE_HORIZONTAL_PADDING * 2;
    return gap / 2;
  }

  computeOffsets(
    treeSet: RootedTreeSet,
    node: Node,
    extentById?: Map<number, number>,
  ): Map<number, PositionType> {
    const children = this._getShownSortedChildren(treeSet, node);

    // Calculate total width needed for all children
    const childrenWidths = children.map((child) => ({
      id: child.getId(),
      order: child.getOrder(),
      width: extentById?.get(child.getId()) ?? this._computeChildrenWidth(treeSet, child),
      height: child.getSize().height,
    }));

    const totalWidth = childrenWidths.map((c) => c.width).reduce((acc, width) => acc + width, 0);

    // Start from the left, centering all children under parent
    let xOffset = -totalWidth / 2;

    const result = new Map<number, PositionType>();
    childrenWidths.forEach((childData) => {
      // X offset: position horizontally
      xOffset += childData.width / 2;

      // Y offset: fixed distance below parent
      const yOffset =
        node.getSize().height / 2 + TreeSorter.INTERNODE_VERTICAL_PADDING + childData.height / 2;

      result.set(childData.id, { x: xOffset, y: yOffset });

      // Move to next position
      xOffset += childData.width / 2;
    });

    return result;
  }

  /**
   * Siblings sit side by side in the tree, so a branch is measured by its width: the sum of the
   * widths of its children, or its own if wider. Its height does not move its siblings.
   */
  override computeBranchExtents(treeSet: RootedTreeSet, node: Node): Map<number, number> {
    const result = new Map<number, number>();
    this._computeChildrenWidth(treeSet, node, result);
    return result;
  }

  override getBranchExtentKey(): string {
    return `width:${TreeSorter.INTERNODE_HORIZONTAL_PADDING}`;
  }

  private _computeChildrenWidth(
    treeSet: RootedTreeSet,
    node: Node,
    widthCache?: Map<number, number>,
  ): number {
    // Include horizontal padding
    const nodeWidth = node.getSize().width + TreeSorter.INTERNODE_HORIZONTAL_PADDING * 2;

    let result: number;
    const children = treeSet.getShownChildren(node);

    if (children.length === 0 || node.areChildrenShrunken()) {
      result = nodeWidth;
    } else {
      // Sum of all children widths
      const childrenWidth = children
        .map((child) => this._computeChildrenWidth(treeSet, child, widthCache))
        .reduce((acc, width) => acc + width, 0);

      // Use the larger of node width or children width
      result = Math.max(nodeWidth, childrenWidth);
    }
    result += node.getBoundaryPadding() * 2;

    if (widthCache) {
      widthCache.set(node.getId(), result);
    }

    return result;
  }

  toString(): string {
    return 'Tree Sorter';
  }

  override getVerticalPadding(): number {
    return TreeSorter.INTERNODE_VERTICAL_PADDING;
  }
}

export default TreeSorter;
