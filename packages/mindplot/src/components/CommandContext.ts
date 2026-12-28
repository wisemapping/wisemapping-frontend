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
import { $assert } from './util/assert';
import type Designer from './Designer';
import type FeatureModel from './model/FeatureModel';
import type Mindmap from './model/Mindmap';
import { relationshipKey } from './model/MindmapDiff';
import type NodeModel from './model/NodeModel';
import type RelationshipModel from './model/RelationshipModel';
import type Relationship from './Relationship';
import type Topic from './Topic';

class CommandContext {
  private _designer: Designer;

  constructor(designer: Designer) {
    $assert(designer, 'designer can not be null');
    this._designer = designer;
  }

  public get designer(): Designer {
    return this._designer;
  }

  public set designer(value: Designer) {
    this._designer = value;
  }

  findTopics(topicIds: number[]): Topic[] {
    const topicsIds = Array.isArray(topicIds) ? topicIds : [topicIds];
    const model = this._designer.getModel();
    const result = model.findTopicsByIds(topicsIds);

    if (result.length !== topicsIds.length) {
      const ids = model.getTopics().map((topic) => topic.getId());
      throw new Error(
        `Could not find topic. Result:${result} Filter Criteria:${topicsIds} Current Topics: [${ids}])`,
      );
    }
    return result;
  }

  /** The topic with the given id. Throws, as findTopics, when there is none. */
  findTopic(topicId: number): Topic {
    const [topic] = this.findTopics([topicId]);
    $assert(topic, `Could not find topic ${topicId}`);
    return topic;
  }

  /** */
  findRelationships(relationshipIds: number[]): Relationship[] {
    $assert(
      Array.isArray(relationshipIds) || typeof relationshipIds === 'number',
      'relId can not be null',
    );
    const relIds = Array.isArray(relationshipIds) ? relationshipIds : [relationshipIds];

    const designerRel = this._designer.getModel().getRelationships();
    return designerRel.filter((rel) => relIds.includes(rel.getId()));
  }

  /** The relationship with the given id. Throws when there is none. */
  findRelationship(relationshipId: number): Relationship {
    const [relationship] = this.findRelationships([relationshipId]);
    $assert(relationship, `Could not find relationship ${relationshipId}`);
    return relationship;
  }

  /** The relationships of the map that is edited which those on the canvas show. */
  relationshipsOf(mindmap: Mindmap, relationshipIds: number[]): RelationshipModel[] {
    const keys = new Set(
      this.findRelationships(relationshipIds).map((shown) => relationshipKey(shown.getModel())),
    );
    return mindmap
      .getRelationships()
      .filter((relationship) => keys.has(relationshipKey(relationship)));
  }

  /** The feature of a topic of the map that is edited which the one with that id on the canvas shows. */
  featureOf(node: NodeModel, featureId: number): FeatureModel {
    const shown = this.findTopic(node.getId()).getModel();
    const index = shown.getFeatures().indexOf(shown.findFeatureById(featureId));
    const result = node.getFeatures()[index];
    $assert(result, `Feature could not be found:${featureId}`);
    return result;
  }
}
export default CommandContext;
