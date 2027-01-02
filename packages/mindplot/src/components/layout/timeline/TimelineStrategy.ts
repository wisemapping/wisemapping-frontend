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
import type { Orientation } from '@wisemapping/web2d';
import { LineType } from '../../LineType';
import type PositionType from '../../PositionType';
import type Topic from '../../Topic';
import { LIST_INDENT, listSpineOffset } from '../list/listGeometry';
import type ConnectedTopic from '../strategy/ConnectedTopic';
import type { BranchLine } from '../spine/SpineDropSearch';
import SpineStrategy from '../spine/SpineStrategy';

/** Where the line to a main topic, and the one to its children, go up and down. */
const stemX = (main: ConnectedTopic): number => {
  const { width } = main.getSize();
  return main.getPosition().x - width / 2 + listSpineOffset(width);
};

/**
 * The timeline: an axis goes to the right from the central topic, and a stem leaves it, up or down,
 * for each main one. Those over the axis have their branch between them and it.
 */
class TimelineStrategy extends SpineStrategy {
  protected readonly forward = 'RIGHT';

  protected readonly branchLine: BranchLine = {
    lineX: stemX,
    childrenLeft: (main: Topic) => main.getPosition().x - main.getSize().width / 2 + LIST_INDENT,
    isLast: () => false,
  };

  /** The axis is one line for all the main topics: only an elbow can share it. */
  override lineType(style: LineType, parent: ConnectedTopic): LineType {
    const isAxis = parent.isCentralTopic();
    const isSharp = style === LineType.POLYLINE_STRAIGHT || style === LineType.POLYLINE_MIDDLE;
    if (!isAxis) {
      return style;
    }
    return isSharp ? LineType.POLYLINE_STRAIGHT : LineType.POLYLINE_CURVED;
  }

  override lineOrientation(parent: ConnectedTopic): Orientation {
    return parent.isCentralTopic() ? 'axis' : 'indented';
  }

  override parentConnectionPoint(parent: ConnectedTopic, childEnd: PositionType): PositionType {
    return parent.isCentralTopic()
      ? this.spineStart(parent)
      : super.parentConnectionPoint(parent, childEnd);
  }

  override childConnectionPoint(child: ConnectedTopic, parentPosition: PositionType): PositionType {
    if (!SpineStrategy.isMain(child)) {
      return super.childConnectionPoint(child, parentPosition);
    }
    const { y } = child.getPosition();
    const half = child.getSize().height / 2;
    return {
      x: stemX(child),
      y: SpineStrategy.isOver(child, parentPosition.y) ? y + half : y - half,
    };
  }

  protected spineCorner(atParent: PositionType, atChild: PositionType): PositionType {
    return { x: atChild.x, y: atParent.y };
  }
}

export default TimelineStrategy;
