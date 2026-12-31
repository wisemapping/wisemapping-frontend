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
import { closeGap } from '../layout/childrenOrder';
import type Mindmap from '../model/Mindmap';
import type NodeModel from '../model/NodeModel';
import { idsOf } from '../remote/RemoteAction';

class DeleteCommand extends Command {
  private _relIds: number[];

  private _topicIds: number[];

  private _stickyNoteIds: number[];

  // The topic that the last one deleted hung from.
  private _parentId: number | undefined;

  constructor(topicIds: number[], relIds: number[], stickyNoteIds: number[] = []) {
    $assert(relIds, 'topicIds can not be null');

    super();
    this._relIds = relIds;
    this._topicIds = topicIds;
    this._stickyNoteIds = stickyNoteIds;
  }

  change(mindmap: Mindmap, canvas: CommandContext): void {
    const relationships = canvas.relationshipsOf(mindmap, this._relIds);
    const isInDeleted = (node: NodeModel): boolean => {
      const parent = node.getParent();
      return (
        parent !== undefined && (this._topicIds.includes(parent.getId()) || isInDeleted(parent))
      );
    };
    // The branch of each one goes with it.
    const topics = this._topicIds
      .map((id) => mindmap.getNodeById(id))
      .filter((node) => node.getType() !== 'CentralTopic' && !isInDeleted(node));
    const deleted = new Set(topics.flatMap(idsOf));

    topics.forEach((node) => {
      this._parentId = node.getParent()?.getId() ?? this._parentId;
      closeGap(mindmap, node);
      node.deleteNode();
    });
    mindmap
      .getRelationships()
      .filter(
        (relationship) =>
          relationships.includes(relationship) ||
          deleted.has(relationship.getFromNode()) ||
          deleted.has(relationship.getToNode()),
      )
      .forEach((relationship) => mindmap.deleteRelationship(relationship));
    this._stickyNoteIds.forEach((id) => mindmap.deleteStickyNote(id));
  }

  override finish({ designer }: CommandContext): void {
    const parent =
      this._parentId === undefined ? undefined : designer.getModel().findTopicById(this._parentId);
    if (parent) {
      designer.goToNode(parent);
    }
  }
}

export default DeleteCommand;
