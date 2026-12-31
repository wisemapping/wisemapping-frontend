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
import { Group } from '@wisemapping/web2d';
import { $assert } from './util/assert';

import Topic from './Topic';
import layoutStrategyOf from './layout/strategy/layoutStrategyOf';
import type Canvas from './Canvas';
import type PositionType from './PositionType';
import TopicShapeFactory from './shape/TopicShapeFactory';

class MainTopic extends Topic {
  buildDragShape(): Group {
    const shapeType = this.getShapeType();
    const innerShape = TopicShapeFactory.create(shapeType, this);
    const size = this.getSize();
    innerShape.setSize(size.width, size.height);
    innerShape.setPosition(0, 0);
    innerShape.setOpacity(0.5);
    innerShape.setCursor('default');
    innerShape.setVisibility(true);

    const brColor = this.getBorderColor(this.getThemeVariant());
    innerShape.setStroke(undefined, undefined, brColor);

    const bgColor = this.getBackgroundColor(this.getThemeVariant());
    innerShape.setFill(bgColor);

    //  Create group ...
    const groupAttributes = {
      width: 100,
      height: 100,
      coordSizeWidth: 100,
      coordSizeHeight: 100,
    };
    const group = new Group(groupAttributes);
    innerShape.appendTo(group);

    const textShape = this.buildTextShape(true);
    const text = this.getText();
    textShape.setWrapWidth(this.getModel().getTextWidth());
    textShape.setText(text);
    textShape.setOpacity(0.5);

    // Copy text position of the topic element ...
    const textPosition = this.getOrBuildTextShape().getPosition();
    textShape.setPosition(textPosition.x, textPosition.y);

    group.append(textShape);
    return group;
  }

  override disconnect(canvas: Canvas) {
    super.disconnect(canvas);

    const innerShape = this.getInnerShape();
    innerShape.setVisibility(true);
  }

  updatePositionOnChangeSize(): void {
    // Re-centre the topic on its model position. The layout manager, which owns
    // positions, moves it if the new size needs it.
    // getPosition() falls back to an ancestor position: only a positioned model is re-centred.
    if (this.getModel().hasPosition()) {
      this.setPosition(this.getPosition());
    }
  }

  workoutIncomingConnectionPoint(sourcePosition: PositionType): PositionType {
    // This is called on the parent to get connection point FROM child
    return layoutStrategyOf(this.getOrientation()).parentConnectionPoint(this, sourcePosition);
  }

  workoutOutgoingConnectionPoint(targetPosition: PositionType): PositionType {
    $assert(targetPosition, 'targetPoint can not be null');

    // This is called on the child to get connection point TO parent
    return layoutStrategyOf(this.getOrientation()).childConnectionPoint(this, targetPosition);
  }
}

export default MainTopic;
