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
import { defaultControlPoints, isWithinStraightTolerance } from '@wisemapping/web2d';
import type { Orientation } from '@wisemapping/web2d';
import type { LineType } from '../../LineType';
import type PositionType from '../../PositionType';
import type SizeType from '../../SizeType';
import type Topic from '../../Topic';
import TopicConfig from '../../TopicConfig';
import Shape from '../../util/Shape';
import { sideOf } from '../../util/side';
import { splitBySide } from './mindmapSides';
import BorderDropSearch, { type Border } from '../strategy/BorderDropSearch';
import childrenByOrder from '../strategy/childrenByOrder';
import type ConnectedTopic from '../strategy/ConnectedTopic';
import type { DropSearch } from '../strategy/DropSearch';
import type { AddButtons, ArrowDirection, LayoutStrategy } from '../strategy/LayoutStrategy';
import organicVariation from '../strategy/organicVariation';
import type TopicNavigator from '../strategy/TopicNavigator';

/** The parents beside the mouse, on the side that faces the centre of the map. */
class SideDropSearch extends BorderDropSearch {
  // sideOf, not Math.sign: at x === 0 it zeroed the distance and left no candidates.
  protected borderFacing(position: PositionType): Border {
    return sideOf(position.x) > 0 ? 'right' : 'left';
  }

  protected distance(position: PositionType, topic: Topic): number {
    const side = sideOf(position.x);
    const border = topic.getPosition().x + (topic.getSize().width / 2) * side;
    return (position.x - border) * side;
  }

  protected isAligned(position: PositionType, topic: Topic): boolean {
    return Math.abs(position.y - topic.getPosition().y) < topic.getSize().height / 2;
  }
}

/** The mind map: the branches grow sideways, on both sides of the central topic. */
class MindmapStrategy implements LayoutStrategy {
  readonly addButtons: AddButtons = { child: 'side', childOnParents: false, twoSided: true };

  lineType(style: LineType): LineType {
    return style;
  }

  lineOrientation(): Orientation {
    return 'horizontal';
  }

  parentConnectionPoint(parent: ConnectedTopic, childEnd: PositionType): PositionType {
    // The lines of the central topic come out of its centre, whatever side the child is on.
    return parent.isCentralTopic()
      ? parent.getPosition()
      : Shape.workoutIncomingConnectionPoint(parent, childEnd);
  }

  childConnectionPoint(child: ConnectedTopic, parentPosition: PositionType): PositionType {
    return Shape.sideConnectionPoint(child, Shape.isAtRight(parentPosition, child.getPosition()));
  }

  curveControlPoints(
    atParent: PositionType,
    atChild: PositionType,
    organic: boolean,
  ): [PositionType, PositionType] {
    // Ends at (almost) the same height: control points on the chord, so the line is straight,
    // although it may be slightly inclined.
    if (isWithinStraightTolerance(atParent.x, atParent.y, atChild.x, atChild.y, 'horizontal')) {
      return defaultControlPoints(atParent, atChild);
    }
    const deltaX = (atChild.x - atParent.x) / 3;
    if (organic) {
      const deltaY = (atChild.y - atParent.y) / 2;
      const { intensity, asymmetry } = organicVariation(atParent, atChild);
      return [
        { x: deltaX * intensity + asymmetry * 0.5, y: -deltaY * 1.3 + asymmetry * 0.3 },
        { x: deltaX * 0.4 * intensity - asymmetry * 0.5, y: deltaY * 0.8 - asymmetry * 0.3 },
      ];
    }
    return [
      { x: deltaX, y: 0 },
      { x: -deltaX, y: 0 },
    ];
  }

  curveWidth(styleWidth: number): number {
    return styleWidth;
  }

  arcStart(point: PositionType, parent: ConnectedTopic, child: ConnectedTopic): PositionType {
    return parent.isCentralTopic()
      ? { x: Math.sign(child.getPosition().x) * 10, y: point.y }
      : { x: point.x + 3 * Math.sign(point.x), y: point.y };
  }

  /** On the side of the children, at half the height of the parent, or on its underline. */
  collapseConnectorPosition(parent: Topic): PositionType {
    const { width, height } = parent.getSize();
    const y = parent.getShapeType() === 'line' ? height : height / 2;
    return {
      // A parent at x === 0 lays its children out on the right, so the connector goes there too.
      x: sideOf(parent.getPosition().x) > 0 ? width : -TopicConfig.CONNECTOR_WIDTH,
      y: y - TopicConfig.CONNECTOR_WIDTH / 2,
    };
  }

  dropPosition(mouse: PositionType): PositionType {
    return mouse;
  }

  /** The shadow grows from the mouse away from the centre, and is centred on it vertically. */
  dragShadowPosition(position: PositionType, size: SizeType): PositionType {
    return {
      x: position.x - (sideOf(position.x) === 1 ? 0 : size.width),
      y: Math.ceil(position.y - size.height / 2),
    };
  }

  pivotConnectionPoint(
    pivot: PositionType,
    pivotSize: SizeType,
    parent: ConnectedTopic,
  ): PositionType {
    return Shape.calculateRectConnectionPoint(
      pivot,
      pivotSize,
      Shape.isAtRight(parent.getPosition(), pivot),
    );
  }

  createDropSearch(
    topics: Topic[],
    _dragged: Topic,
    draggedBranch: ReadonlySet<number>,
  ): DropSearch {
    return new SideDropSearch(topics, draggedBranch);
  }

  /** The main topics, on the right of the central one and then on its left; elsewhere, a side. */
  childrenBySide(parent: Topic): Topic[][] {
    const children = childrenByOrder(parent);
    return parent.isCentralTopic() ? splitBySide(children) : [children];
  }

  /** The topics start next to their parent. The central one and the floating ones have none. */
  widthPerStep(topic: Topic): 1 | 2 {
    return topic.getParent() ? 1 : 2;
  }

  moveSelection(navigator: TopicNavigator, node: Topic, direction: ArrowDirection): boolean {
    if (direction === 'UP' || direction === 'DOWN') {
      return (
        navigator.goToSibling(node, 'y', direction, true) ||
        navigator.goToAlignedTopic(node, 'y', direction, 'x')
      );
    }
    if (node.isCentralTopic()) {
      return navigator.goToSideChild(node, direction);
    }

    // Which arrow points back towards the root depends on the half of the map the node sits on.
    // x === 0 counts as the right half rather than as neither: tested as `x > 0` and `x < 0`, a
    // node at exactly zero left its parent unreachable by either arrow.
    const isOnRightHalf = sideOf(node.getPosition().x) > 0;
    if (isOnRightHalf === (direction === 'LEFT')) {
      return navigator.goToParent(node);
    }
    return navigator.expandChildren(node) && navigator.goToChild(node, 'y', direction);
  }
}

export default MindmapStrategy;
