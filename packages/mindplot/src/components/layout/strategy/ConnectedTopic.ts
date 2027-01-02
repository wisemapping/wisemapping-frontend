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
import type { TopicShapeType } from '../../model/INodeModel';
import type PositionType from '../../PositionType';
import type SizeType from '../../SizeType';

/** What is read of a topic to work out where a line meets it. */
interface ConnectedTopic {
  isCentralTopic(): boolean;

  /** Undefined for the central topic and the floating ones. */
  getParent(): ConnectedTopic | undefined;

  /** Its centre. */
  getPosition(): PositionType;

  getSize(): SizeType;

  getShapeType(): TopicShapeType;

  /** The shape drawn, whose size is the end of the underline of a topic with the line shape. */
  getInnerShape(): { getSize(): SizeType | undefined };

  /** What is drawn, placed by its top left corner. */
  get2DElement(): { getPosition(): PositionType };
}

export default ConnectedTopic;
