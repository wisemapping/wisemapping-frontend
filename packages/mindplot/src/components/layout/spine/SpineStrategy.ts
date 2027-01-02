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
import type SizeType from '../../SizeType';
import type Topic from '../../Topic';
import type ConnectedTopic from '../strategy/ConnectedTopic';
import type { DropSearch } from '../strategy/DropSearch';
import type { ArrowDirection } from '../strategy/LayoutStrategy';
import { listRows } from '../list/listRows';
import ListStrategy from '../list/ListStrategy';
import SpineDropSearch, { type BranchLine } from './SpineDropSearch';
import type TopicNavigator from '../strategy/TopicNavigator';

/**
 * What a timeline and a fishbone share: main topics in turns over and under a spine that comes out
 * of the central one. All under them, and the floating topics, is a list.
 */
abstract class SpineStrategy extends ListStrategy {
  /** The arrow key that follows the spine away from the central topic. */
  protected abstract readonly forward: 'LEFT' | 'RIGHT';

  protected abstract readonly branchLine: BranchLine;

  /** Where the corner of the line from the central topic to a main one is. */
  protected abstract spineCorner(atParent: PositionType, atChild: PositionType): PositionType;

  protected static isMain(topic: ConnectedTopic): boolean {
    return topic.getParent()?.isCentralTopic() ?? false;
  }

  protected static isOver(topic: ConnectedTopic, spine: number): boolean {
    return topic.getPosition().y < spine;
  }

  /** In the middle of the height of the central topic, on the side of the spine. */
  protected spineStart(central: ConnectedTopic): PositionType {
    const { x, y } = central.getPosition();
    const half = central.getSize().width / 2;
    return { x: this.forward === 'RIGHT' ? x + half : x - half, y };
  }

  override curveControlPoints(
    atParent: PositionType,
    atChild: PositionType,
    organic: boolean,
    parent: ConnectedTopic,
  ): [PositionType, PositionType] {
    if (!parent.isCentralTopic()) {
      return super.curveControlPoints(atParent, atChild, organic, parent);
    }
    const corner = this.spineCorner(atParent, atChild);
    return [
      { x: corner.x - atParent.x, y: corner.y - atParent.y },
      { x: corner.x - atChild.x, y: corner.y - atChild.y },
    ];
  }

  override pivotConnectionPoint(
    pivot: PositionType,
    pivotSize: SizeType,
    parent: ConnectedTopic,
  ): PositionType {
    if (!parent.isCentralTopic()) {
      return super.pivotConnectionPoint(pivot, pivotSize, parent);
    }
    const half = pivotSize.height / 2;
    return { x: pivot.x, y: pivot.y < parent.getPosition().y ? pivot.y + half : pivot.y - half };
  }

  override createDropSearch(
    topics: Topic[],
    dragged: Topic,
    draggedBranch: ReadonlySet<number>,
  ): DropSearch {
    return new SpineDropSearch(topics, dragged, draggedBranch, this.branchLine);
  }

  /**
   * Left and right go along the spine, from a main topic to the next one on either side of it, and
   * up and down through the rows of a branch.
   */
  override moveSelection(
    navigator: TopicNavigator,
    node: Topic,
    direction: ArrowDirection,
  ): boolean {
    if (node.isCentralTopic()) {
      return (
        direction === this.forward &&
        navigator.expandChildren(node) &&
        navigator.goToFirstChild(node)
      );
    }
    const main = SpineStrategy._mainOf(node);
    if (!main) {
      return super.moveSelection(navigator, node, direction);
    }

    if (direction === 'LEFT' || direction === 'RIGHT') {
      if (node !== main) {
        return direction === 'LEFT'
          ? navigator.goToParent(node)
          : navigator.expandChildren(node) && navigator.goToFirstChild(node);
      }
      return direction === this.forward
        ? navigator.goToNextSibling(node, 1)
        : navigator.goToNextSibling(node, -1) || navigator.goToParent(node);
    }

    const isLast = this.branchLine.isLast(main);
    if (node === main && direction === (isLast ? 'UP' : 'DOWN')) {
      navigator.expandChildren(node);
    }
    const [first, ...others] = listRows(main);
    return navigator.goToRow(
      node,
      direction,
      first && isLast ? [...others, first] : listRows(main),
    );
  }

  /** The main topic whose branch `node` is in. None for a floating one. */
  private static _mainOf(node: Topic): Topic | undefined {
    let topic: Topic | undefined = node;
    while (topic && !SpineStrategy.isMain(topic)) {
      topic = topic.getParent();
    }
    return topic;
  }
}

export default SpineStrategy;
