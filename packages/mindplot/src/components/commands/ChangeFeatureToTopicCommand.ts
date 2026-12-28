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
import { $assert } from '../util/assert';
import Command from '../Command';
import type CommandContext from '../CommandContext';
import type { FeatureAttributes } from '../model/FeatureModel';
import type Mindmap from '../model/Mindmap';
import { copyFeature } from '../remote/RemoteAction';

class ChangeFeatureToTopicCommand extends Command {
  private _featureId: number;

  private _topicId: number;

  private _attributes: FeatureAttributes;

  constructor(topicId: number, featureId: number, attributes: FeatureAttributes) {
    $assert(typeof topicId === 'number', 'topicId can not be null');
    $assert(typeof featureId === 'number', 'featureId can not be null');
    $assert(attributes, 'attributes can not be null');

    super();
    this._topicId = topicId;
    this._featureId = featureId;
    this._attributes = attributes;
  }

  change(mindmap: Mindmap, canvas: CommandContext): void {
    const node = mindmap.getNodeById(this._topicId);
    const current = canvas.featureOf(node, this._featureId);
    const next = copyFeature(current);
    next.setAttributes(this._attributes);
    node.replaceFeature(current, next);
  }
}

export default ChangeFeatureToTopicCommand;
