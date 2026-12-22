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
import type { Group } from '@wisemapping/web2d';
import { Ellipse } from '@wisemapping/web2d';

import TopicConfig from './TopicConfig';
import type Topic from './Topic';
import ColorUtil from './theme/ColorUtil';

/** The width of the button's outline, and under the pointer. */
const STROKE_WIDTH = 2;
const HOVER_STROKE_WIDTH = 3;

class ShirinkConnector {
  private _ellipse: Ellipse;

  constructor(topic: Topic) {
    const ellipse = new Ellipse({
      width: TopicConfig.CONNECTOR_WIDTH,
      height: TopicConfig.CONNECTOR_WIDTH,
    });
    this._ellipse = ellipse;

    ellipse.addEvent('click', (event: Event) => {
      const model = topic.getModel();
      const collapse = !model.areChildrenShrunken();

      const topicId = topic.getId();
      const actionDispatcher = topic.getActionDispatcher();
      actionDispatcher.shrinkBranch([topicId], collapse);

      event.stopPropagation();
    });

    ellipse.addEvent('mousedown', (event: Event) => {
      // Avoid node creation ...
      event.stopPropagation();
    });

    ellipse.addEvent('dblclick', (event: Event) => {
      // Avoid node creation ...
      event.stopPropagation();
    });

    ellipse.addEvent('mouseover', () => {
      ellipse.setStroke(HOVER_STROKE_WIDTH, 'solid');
    });

    ellipse.addEvent('mouseout', () => {
      ellipse.setStroke(STROKE_WIDTH, 'solid');
    });

    ellipse.setCursor('default');
    const model = topic.getModel();
    this.changeRender(model.areChildrenShrunken());
  }

  /**
   * Shows that the branch is collapsed or open. The button is drawn the same either way, at the
   * width a map loads with, so a branch looks the same however it got collapsed: on load, by a
   * click, by a command or by a presentation.
   */
  changeRender(_isShrink: boolean) {
    this._ellipse.setStroke(STROKE_WIDTH, 'solid');
  }

  /** The button's outline, as drawn. */
  getStroke(): ReturnType<Ellipse['getStroke']> {
    return this._ellipse.getStroke();
  }

  setColor(color: string) {
    this._ellipse.setStroke(STROKE_WIDTH, 'solid', color);
    this._ellipse.setFill(ColorUtil.lightenColor(color, 100));
  }

  setVisibility(value: boolean, fade = 0): void {
    this._ellipse.setVisibility(value, fade);
  }

  setOpacity(opacity: number): void {
    this._ellipse.setOpacity(opacity);
  }

  addToWorkspace(group: Group): void {
    group.append(this._ellipse);
  }

  setPosition(x: number, y: number): void {
    this._ellipse.setPosition(x + 3, y + 3);
  }

  moveToFront(): void {
    this._ellipse.moveToFront();
  }
}

export default ShirinkConnector;
