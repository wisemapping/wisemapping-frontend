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
import Command from '../Command';
import type { FeatureAttributes } from '../model/FeatureModel';
import FeatureModelFactory from '../model/FeatureModelFactory';
import type FeatureType from '../model/FeatureType';
import type Mindmap from '../model/Mindmap';

/** Adds a feature to topics, e.g. an icon or a note. */
class AddFeatureToTopicCommand extends Command {
  private _topicIds: number[];

  private _featureType: FeatureType;

  private _attributes: FeatureAttributes;

  constructor(topicIds: number[], featureType: FeatureType, attributes: FeatureAttributes) {
    super();
    this._topicIds = topicIds;
    this._featureType = featureType;
    this._attributes = attributes;
  }

  change(mindmap: Mindmap): void {
    this._topicIds.forEach((id) =>
      mindmap
        .getNodeById(id)
        .addFeature(FeatureModelFactory.createModel(this._featureType, this._attributes)),
    );
  }
}

export default AddFeatureToTopicCommand;
