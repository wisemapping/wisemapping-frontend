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
import type NodeModel from '../model/NodeModel';
import type Topic from '../Topic';

class AddTopicCommand extends Command {
  private _models: NodeModel[];

  private _parentsIds: number[] | undefined;

  // Parents that were collapsed and this command expanded, to collapse them again on undo.
  private _expandedParentIds: number[];

  /**
   * @classdesc This command class handles do/undo of adding one or multiple topics to
   * the mindmap.
   */
  constructor(models: NodeModel[], parentTopicsId?: number[]) {
    $assert(
      parentTopicsId === undefined || parentTopicsId.length === models.length,
      'parents and models must have the same size',
    );

    super();
    this._models = models;
    this._parentsIds = parentTopicsId;
    this._expandedParentIds = [];
  }

  execute(commandContext: CommandContext) {
    // Find the parents. One that is not on the canvas any more does not fail the whole command:
    // its topics are added as floating topics ...
    const parents = new Map<number, Topic>();
    if (this._parentsIds) {
      // A JavaScript caller may pass null for a floating topic (BL5-43): only numbers are parents.
      const parentIds = this._parentsIds.filter((id) => typeof id === 'number');
      Array.from(new Set(parentIds)).forEach((parentId) => {
        const parentTopic = commandContext.designer.getModel().findTopicById(parentId);
        if (parentTopic) {
          parents.set(parentId, parentTopic);
        } else {
          console.warn(
            `AddTopicCommand: parent topic ${parentId} not found, adding its topics as floating topics`,
          );
        }
      });
    }

    // A collapsed parent would hide the new topics: expand it as part of this same undo step ...
    this._expandedParentIds = [];
    parents.forEach((parentTopic) => {
      if (parentTopic.areChildrenShrunken()) {
        parentTopic.setChildrenShrunken(false);
        this._expandedParentIds.push(parentTopic.getId());
      }
    });

    this._models.forEach((model, index) => {
      // Add a new topic ...
      const topic = commandContext.createTopic(model);

      // Connect to its parent, or add it as a floating topic when it has none ...
      const parentId = this._parentsIds?.[index];
      const parentTopic = typeof parentId === 'number' ? parents.get(parentId) : undefined;
      if (parentTopic) {
        commandContext.connect(topic, parentTopic);
      } else {
        commandContext.addTopic(topic);
      }

      // Select just created node ...
      const { designer } = commandContext;
      designer.onObjectFocusEvent(topic);
      topic.setOnFocus(true);

      // Render node ...
      topic.setVisibility(true);
    });
  }

  undoExecute(commandContext: CommandContext) {
    // Copy each topic's model as it is on the canvas now, then remove the topic: redo adds the
    // copies. Not this._models: a delete since then detached their children from them, and its
    // undo rebuilt the topics from models of its own, so they would come back without children.
    const clonedModel: NodeModel[] = [];
    this._models.forEach((model: NodeModel) => {
      const topic = commandContext.findTopic(model.getId());
      clonedModel.push(topic.getModel().clone());
      commandContext.deleteTopic(topic);
    });

    // Collapse back the parents that were collapsed before ...
    commandContext.findTopics(this._expandedParentIds).forEach((parentTopic) => {
      parentTopic.setChildrenShrunken(true);
    });
    this._expandedParentIds = [];

    this._models = clonedModel;
  }
}

export default AddTopicCommand;
