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

import type { LineType } from '../LineType';
import type { FontStyleType } from '../FontStyleType';
import type { FontWeightType } from '../FontWeightType';
import type { TopicShapeType } from '../model/INodeModel';
import type StyledTopic from './StyledTopic';

export type TopicType = 'CentralTopic' | 'MainTopic' | 'SubTopic' | 'IsolatedTopic';
export type ThemeVariant = 'light' | 'dark';

interface Theme {
  getText(topic: StyledTopic): string;

  getFontFamily(topic: StyledTopic): string;

  getFontSize(topic: StyledTopic): number;

  getFontStyle(topic: StyledTopic): FontStyleType;

  getFontWeight(topic: StyledTopic): FontWeightType;

  getInnerPadding(topic: StyledTopic): number;

  getShapeType(topic: StyledTopic): TopicShapeType;

  getConnectionType(topic: StyledTopic): LineType;

  getEmojiSpacing(topic: StyledTopic): number;

  // Individual canvas style properties for Designer integration
  getCanvasBackgroundColor(): string;
  getCanvasGridColor(): string | undefined;
  getCanvasOpacity(): number;
  getCanvasShowGrid(): boolean;
  getCanvasGridPattern(): 'solid' | 'grid' | 'dots';

  getFontColor(topic: StyledTopic): string;

  getBackgroundColor(topic: StyledTopic): string;

  getBorderColor(topic: StyledTopic): string;

  getOuterBackgroundColor(topic: StyledTopic, onFocus: boolean): string;

  getOuterBorderColor(topic: StyledTopic): string;

  getConnectionColor(topic: StyledTopic): string;
}
export default Theme;
