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
import TopicConfig from '../../TopicConfig';
import Shape from '../../util/Shape';
import { LIST_LINE_WIDTH, listSpineOffset } from '../listGeometry';
import childrenByOrder from './childrenByOrder';
import type ConnectedTopic from './ConnectedTopic';
import type { DropSearch } from './DropSearch';
import type { AddButtons, ArrowDirection, LayoutStrategy } from './LayoutStrategy';
import ListDropSearch from './ListDropSearch';
import type TopicNavigator from './TopicNavigator';

/**
 * The list: a topic per row, each branch indented under its parent. The lines come down from near
 * the left end of the parent and turn right into the side of each child.
 */
class ListStrategy implements LayoutStrategy {
  // Nothing is ever beside a topic, so its child button has room there with children too.
  readonly addButtons: AddButtons = { child: 'side', childOnParents: true, twoSided: false };

  parentConnectionPoint(parent: ConnectedTopic): PositionType {
    const { x, y } = parent.getPosition();
    const { width, height } = parent.getSize();
    return { x: x - width / 2 + listSpineOffset(width), y: y + height / 2 };
  }

  childConnectionPoint(child: ConnectedTopic): PositionType {
    return Shape.sideConnectionPoint(child, true);
  }

  /** Both control points at the corner of the elbow, which the curve rounds. */
  curveControlPoints(
    atParent: PositionType,
    atChild: PositionType,
    organic: boolean,
  ): [PositionType, PositionType] {
    const down = atChild.y - atParent.y;
    const right = atChild.x - atParent.x;
    // The hand-drawn line cuts the corner instead of hugging it.
    const reach = organic ? 0.7 : 1;
    return [
      { x: 0, y: down * reach },
      { x: 0 - right * reach, y: 0 },
    ];
  }

  /**
   * Thin whatever the style. The lines of all the children come down together, some the whole
   * height of the list: tapered as in a mind map they add up to a bar.
   */
  curveWidth(styleWidth: number): number {
    return Math.min(styleWidth, LIST_LINE_WIDTH);
  }

  arcStart(point: PositionType): PositionType {
    return point;
  }

  /** Under the parent, where the line to its children comes out. */
  collapseConnectorPosition(parent: Topic): PositionType {
    const { width, height } = parent.getSize();
    return { x: listSpineOffset(width) - TopicConfig.CONNECTOR_WIDTH / 2, y: height };
  }

  /**
   * The topic moves with the mouse from where it was taken, as its left edge tells the level. The
   * press may have scrolled the topic into view from under the mouse: it is then taken by its
   * nearest edge, for the mouse to stay on it.
   */
  dropPosition(mouse: PositionType, grab: PositionType | undefined, dragged: Topic): PositionType {
    if (!grab) {
      return mouse;
    }
    const { x, y } = dragged.getPosition();
    const { width, height } = dragged.getSize();
    const within = (offset: number, size: number) =>
      Math.max(0 - size / 2, Math.min(size / 2, offset));
    return { x: mouse.x - within(grab.x - x, width), y: mouse.y - within(grab.y - y, height) };
  }

  dragShadowPosition(position: PositionType, size: SizeType): PositionType {
    return { x: position.x - size.width / 2, y: position.y - size.height / 2 };
  }

  pivotConnectionPoint(pivot: PositionType, pivotSize: SizeType): PositionType {
    return Shape.calculateRectConnectionPoint(pivot, pivotSize, true);
  }

  createDropSearch(
    topics: Topic[],
    dragged: Topic,
    draggedBranch: ReadonlySet<number>,
  ): DropSearch {
    return new ListDropSearch(topics, dragged, draggedBranch);
  }

  /** All on the same side. */
  childrenBySide(parent: Topic): Topic[][] {
    return [childrenByOrder(parent)];
  }

  /** The topics start next to their parent. The central one and the floating ones have none. */
  widthPerStep(topic: Topic): 1 | 2 {
    return topic.getParent() ? 1 : 2;
  }

  moveSelection(navigator: TopicNavigator, node: Topic, direction: ArrowDirection): boolean {
    switch (direction) {
      case 'LEFT':
        return navigator.goToParent(node);
      case 'RIGHT':
        return navigator.expandChildren(node) && navigator.goToRow(node, 'DOWN');
      default:
        return navigator.goToRow(node, direction);
    }
  }
}

export default ListStrategy;
