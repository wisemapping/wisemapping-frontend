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

import { ArcLine as ArcLine2d } from '@wisemapping/web2d';
import layoutStrategyOf from '../layout/strategy/layoutStrategyOf';
import type Topic from '../Topic';

class ArcLine extends ArcLine2d {
  private _targetTopic: Topic;

  private _sourceTopic: Topic;

  constructor(sourceTopic: Topic, targetTopic: Topic) {
    super({ strokeWidth: 2 });
    this._targetTopic = targetTopic;
    this._sourceTopic = sourceTopic;
  }

  // Adjust the x/y position so there is not overlap with the connector.
  override setFrom(x: number, y: number): void {
    const strategy = layoutStrategyOf(this._targetTopic.getOrientation());
    const start = strategy.arcStart({ x, y }, this._targetTopic, this._sourceTopic);
    super.setFrom(start.x, start.y);
  }
}
export default ArcLine;
