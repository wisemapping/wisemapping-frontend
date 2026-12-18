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
import type FeatureModel from '../model/FeatureModel';

class RemoveFeatureFromTopicCommand extends Command {
  private _topicId: number;

  private _featureId: number;

  private _oldFeature: FeatureModel | undefined;

  /**
   * @classdesc This command handles do/undo of removing a feature from a topic, e.g. an icon or
   * a note. For a reference of existing features, refer to {@link mindplot.TopicFeature}.
   */
  constructor(topicId: number, featureId: number) {
    $assert(typeof topicId === 'number', 'topicId can not be null');
    $assert(typeof featureId === 'number', 'featureId can not be null');

    super();
    this._topicId = topicId;
    this._featureId = featureId;
    this._oldFeature = undefined;
  }

  /**
   * Overrides abstract parent method
   */
  execute(commandContext: CommandContext): void {
    const topic = commandContext.findTopic(this._topicId);
    const feature = topic.findFeatureById(this._featureId);
    this._oldFeature = feature;
    topic.removeFeature(feature);
  }

  /**
   * Overrides abstract parent method
   * @see {@link mindplot.Command.undoExecute}
   */
  undoExecute(commandContext: CommandContext) {
    const topic = commandContext.findTopic(this._topicId);
    // execute() keeps the feature it removed, before it can be undone.
    if (this._oldFeature) {
      topic.addFeature(this._oldFeature);
    }
  }
}

export default RemoveFeatureFromTopicCommand;
