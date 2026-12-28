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
import flatten from 'lodash/flatten';
import { $assert } from '../util/assert';
import Command from '../Command';
import type CommandContext from '../CommandContext';
import type Relationship from '../Relationship';
import type Topic from '../Topic';

class DeleteCommand extends Command {
  private _relIds: number[];

  private _topicIds: number[];

  constructor(topicIds: number[], relIds: number[]) {
    $assert(relIds, 'topicIds can not be null');

    super();
    this._relIds = relIds;
    this._topicIds = topicIds;
  }

  /**
   * Overrides abstract parent method
   */
  execute(commandContext: CommandContext) {
    // If a parent has been selected for deletion, the children must be excluded from the delete ...
    const topics = this._filterChildren(this._topicIds, commandContext);

    if (topics.length > 0) {
      topics.forEach((topic) => {
        // In case that it's editing text node, force close without update ...
        topic.closeEditors();

        // Delete relationships
        this._collectInDepthRelationships(topic).forEach((relationship) => {
          commandContext.deleteRelationship(relationship);
        });

        // Finally, delete the topic from the workspace...
        commandContext.deleteTopic(topic);
      });
    }

    const rels = commandContext.findRelationships(this._relIds);
    if (rels.length > 0) {
      rels.forEach((rel) => {
        commandContext.deleteRelationship(rel);
      });
    }
  }

  private _filterChildren(topicIds: number[], commandContext: CommandContext): Topic[] {
    const topics = commandContext.findTopics(topicIds);

    const result: Topic[] = [];
    topics.forEach((topic: Topic) => {
      let parent = topic.getParent();
      let found = false;
      while (parent !== undefined && !found) {
        found = topicIds.includes(parent.getId());
        if (found) {
          break;
        }
        parent = parent.getParent();
      }

      if (!found) {
        result.push(topic);
      }
    });

    return result;
  }

  private _collectInDepthRelationships(topic: Topic): Relationship[] {
    const result: Relationship[] = [];
    result.push(...topic.getRelationships());

    const children = topic.getChildren();
    const rels: Relationship[][] = children.map((t: Topic) => this._collectInDepthRelationships(t));

    // flatten and concact
    result.push(...flatten(rels));

    // Filter for unique: once sorted, a duplicate follows the relationship it repeats.
    const sorted = result.sort((a, b) => a.getModel().getId() - b.getModel().getId());
    return sorted.filter((rel, i) => sorted[i - 1] !== rel);
  }
}

export default DeleteCommand;
