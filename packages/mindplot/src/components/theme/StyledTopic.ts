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
import type { TopicShapeType } from '../model/INodeModel';
import type NodeModel from '../model/NodeModel';
import type { ThemeVariant } from './Theme';

/**
 * What a theme reads of a topic to give its style. A topic of the canvas is one, and so is one of
 * the preview of a map, which has no canvas.
 */
interface StyledTopic {
  getModel(): NodeModel;

  getParent(): StyledTopic | undefined;

  /** The topic its line goes to: its parent, once it is connected. */
  getOutgoingConnectedTopic(): StyledTopic | undefined;

  isCentralTopic(): boolean;

  getOrder(): number | undefined;

  /** The height of a line of its text. */
  getTextFontHeight(): number;

  getShapeType(): TopicShapeType;

  getBorderColor(variant: ThemeVariant): string;

  getConnectionColor(variant: ThemeVariant): string;
}

export default StyledTopic;
