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

/** How far from a topic, in map units, a drag still connects to it. */
export const DROP_REACH = 80;

/** Where a drag may drop its topic. Holds what it reads of the map once per drag. */
export interface DropSearch {
  /**
   * The topics that may become the parent of the topic dropped at `position`, the best first.
   * @param current the topic the drag is connected to now, which is favoured
   */
  parentsAt(position: PositionType, current: Topic | undefined): Topic[];
}
