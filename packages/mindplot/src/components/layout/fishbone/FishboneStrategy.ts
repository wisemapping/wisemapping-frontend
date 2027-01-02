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
import { cornerOf, defaultControlPoints } from '@wisemapping/web2d';
import type { Orientation } from '@wisemapping/web2d';
import { LineType } from '../../LineType';
import type PositionType from '../../PositionType';
import type Topic from '../../Topic';
import TopicConfig from '../../TopicConfig';
import { RIB_LENGTH, boneLean } from '../spine/spineGeometry';
import type ConnectedTopic from '../strategy/ConnectedTopic';
import type { BranchLine } from '../spine/SpineDropSearch';
import SpineStrategy from '../spine/SpineStrategy';

/** Whether a main topic is over the spine, which goes through the centre of the central one. */
const isMainOver = (main: ConnectedTopic): boolean =>
  main.getPosition().y < (main.getParent()?.getPosition().y ?? 0);

/** Where the bone of a main topic is, at the height `y`. */
const boneX = (main: ConnectedTopic, y: number): number => {
  const centre = main.getPosition();
  const half = main.getSize().height / 2;
  const fromTopic = isMainOver(main) ? y - (centre.y + half) : centre.y - half - y;
  return centre.x + boneLean(fromTopic);
};

/**
 * The fishbone: the spine goes to the left from the central topic, the head, and a slanted bone
 * leaves it for each main one. The children of a main topic hang from its bone, each by its rib.
 */
class FishboneStrategy extends SpineStrategy {
  protected readonly forward = 'LEFT';

  protected readonly branchLine: BranchLine = {
    lineX: boneX,
    childrenLeft: (main: Topic, y: number) => boneX(main, y) + RIB_LENGTH,
    isLast: (main: Topic) => !isMainOver(main),
  };

  /** The bones are straight whatever the style, or the ribs would not meet them. */
  override lineType(style: LineType, parent: ConnectedTopic): LineType {
    return parent.isCentralTopic() ? LineType.POLYLINE_STRAIGHT : style;
  }

  override lineOrientation(parent: ConnectedTopic): Orientation {
    if (parent.isCentralTopic()) {
      return 'slanted';
    }
    return SpineStrategy.isMain(parent) ? 'horizontal' : 'indented';
  }

  override parentConnectionPoint(parent: ConnectedTopic, childEnd: PositionType): PositionType {
    if (parent.isCentralTopic()) {
      return this.spineStart(parent);
    }
    return SpineStrategy.isMain(parent)
      ? { x: boneX(parent, childEnd.y), y: childEnd.y }
      : super.parentConnectionPoint(parent, childEnd);
  }

  /** The bone ends in the middle of its topic. */
  override childConnectionPoint(child: ConnectedTopic, parentPosition: PositionType): PositionType {
    if (!SpineStrategy.isMain(child)) {
      return super.childConnectionPoint(child, parentPosition);
    }
    const { x, y } = child.getPosition();
    const half = child.getSize().height / 2;
    return { x, y: SpineStrategy.isOver(child, parentPosition.y) ? y + half : y - half };
  }

  override curveControlPoints(
    atParent: PositionType,
    atChild: PositionType,
    organic: boolean,
    parent: ConnectedTopic,
  ): [PositionType, PositionType] {
    return SpineStrategy.isMain(parent)
      ? defaultControlPoints(atParent, atChild)
      : super.curveControlPoints(atParent, atChild, organic, parent);
  }

  /** On the bone, next to the topic. */
  override collapseConnectorPosition(parent: Topic): PositionType {
    if (!SpineStrategy.isMain(parent)) {
      return super.collapseConnectorPosition(parent);
    }
    const { width, height } = parent.getSize();
    return {
      x: width / 2 - TopicConfig.CONNECTOR_WIDTH / 2,
      y: isMainOver(parent) ? height : 0 - TopicConfig.CONNECTOR_WIDTH,
    };
  }

  /** The main topics are centred at the end of their bone. */
  override widthPerStep(topic: Topic): 1 | 2 {
    return SpineStrategy.isMain(topic) ? 2 : super.widthPerStep(topic);
  }

  protected spineCorner(atParent: PositionType, atChild: PositionType): PositionType {
    return cornerOf(atParent, atChild, 'slanted');
  }
}

export default FishboneStrategy;
