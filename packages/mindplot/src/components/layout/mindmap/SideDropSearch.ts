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
import type Topic from '../../Topic';
import { sideOf } from '../../util/side';
import BorderDropSearch, { type Border } from '../strategy/BorderDropSearch';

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

export default SideDropSearch;
