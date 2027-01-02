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
import BorderDropSearch, { type Border } from '../strategy/BorderDropSearch';
import childrenByOrder from '../strategy/childrenByOrder';
import type ConnectedTopic from '../strategy/ConnectedTopic';
import type { DropSearch } from '../strategy/DropSearch';
import type { AddButtons, ArrowDirection, LayoutStrategy } from '../strategy/LayoutStrategy';
import organicVariation from '../strategy/organicVariation';
import type TopicNavigator from '../strategy/TopicNavigator';

/** The parents above the mouse. */
class TopDropSearch extends BorderDropSearch {
  protected borderFacing(): Border {
    return 'top';
  }

  protected distance(position: PositionType, topic: Topic): number {
    return position.y - (topic.getPosition().y - topic.getSize().height / 2);
  }

  protected isAligned(position: PositionType, topic: Topic): boolean {
    return Math.abs(position.x - topic.getPosition().x) < topic.getSize().width / 2;
  }
}

/** The tree: every topic is over its children, which sit side by side. */
class TreeStrategy implements LayoutStrategy {
  readonly addButtons: AddButtons = { child: 'bottom', childOnParents: false, twoSided: true };

  lineType(style: LineType): LineType {
    return style;
  }

  lineOrientation(): Orientation {
    return 'vertical';
  }

  /** The centre of the bottom of the parent. */
  parentConnectionPoint(parent: ConnectedTopic): PositionType {
    const { x, y } = parent.getPosition();
    return { x, y: y + parent.getSize().height / 2 };
  }

  /** The centre of the top of the child. */
  childConnectionPoint(child: ConnectedTopic): PositionType {
    const { x, y } = child.getPosition();
    return { x, y: y - child.getSize().height / 2 };
  }

  curveControlPoints(
    atParent: PositionType,
    atChild: PositionType,
    organic: boolean,
  ): [PositionType, PositionType] {
    // Ends (almost) one over the other: control points on the chord, so the line is straight.
    if (isWithinStraightTolerance(atParent.x, atParent.y, atChild.x, atChild.y, 'vertical')) {
      return defaultControlPoints(atParent, atChild);
    }
    const deltaY = (atChild.y - atParent.y) / 3;
    if (organic) {
      const deltaX = (atChild.x - atParent.x) / 2;
      const { intensity, asymmetry } = organicVariation(atParent, atChild);
      return [
        { x: -deltaX * 1.3 + asymmetry * 0.3, y: deltaY * intensity + asymmetry * 0.5 },
        { x: deltaX * 0.8 - asymmetry * 0.3, y: deltaY * 0.4 * intensity - asymmetry * 0.5 },
      ];
    }
    return [
      { x: 0, y: deltaY },
      { x: 0, y: -deltaY },
    ];
  }

  curveWidth(styleWidth: number): number {
    return styleWidth;
  }

  arcStart(point: PositionType, parent: ConnectedTopic, child: ConnectedTopic): PositionType {
    return parent.isCentralTopic()
      ? { x: point.x, y: Math.sign(child.getPosition().y) * 10 }
      : { x: point.x, y: point.y + 3 * Math.sign(point.y) };
  }

  /** Under the parent, at its centre. */
  collapseConnectorPosition(parent: Topic): PositionType {
    const { width, height } = parent.getSize();
    return { x: width / 2 - TopicConfig.CONNECTOR_WIDTH / 2, y: height };
  }

  dropPosition(mouse: PositionType): PositionType {
    return mouse;
  }

  /** The shadow is centred on the mouse. */
  dragShadowPosition(position: PositionType, size: SizeType): PositionType {
    return { x: position.x - size.width / 2, y: position.y - size.height / 2 };
  }

  pivotConnectionPoint(pivot: PositionType, pivotSize: SizeType): PositionType {
    return { x: pivot.x, y: pivot.y - pivotSize.height / 2 };
  }

  createDropSearch(
    topics: Topic[],
    _dragged: Topic,
    draggedBranch: ReadonlySet<number>,
  ): DropSearch {
    return new TopDropSearch(topics, draggedBranch);
  }

  /** All on the same side. */
  childrenBySide(parent: Topic): Topic[][] {
    return [childrenByOrder(parent)];
  }

  /** Every topic is centred under its parent. */
  widthPerStep(): 1 | 2 {
    return 2;
  }

  moveSelection(navigator: TopicNavigator, node: Topic, direction: ArrowDirection): boolean {
    switch (direction) {
      case 'UP':
        return navigator.goToParent(node) || navigator.goToAlignedTopic(node, 'y', 'UP', 'x');
      case 'DOWN':
        return node.getChildren().length > 0
          ? navigator.expandChildren(node) && navigator.goToChild(node, 'x')
          : navigator.goToAlignedTopic(node, 'y', 'DOWN', 'x');
      default:
        return (
          navigator.goToSibling(node, 'x', direction, false) ||
          navigator.goToAlignedTopic(node, 'x', direction, 'y')
        );
    }
  }
}

export default TreeStrategy;
