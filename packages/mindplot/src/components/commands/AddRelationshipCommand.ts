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
import type Mindmap from '../model/Mindmap';
import { relationshipKey } from '../model/MindmapDiff';
import type RelationshipModel from '../model/RelationshipModel';

class AddRelationshipCommand extends Command {
  private _model: RelationshipModel;

  /**
   * @classdesc This command class adds a relationship between two topics.
   */
  constructor(model: RelationshipModel) {
    $assert(model, 'Relationship model can not be null');

    super();
    this._model = model;
  }

  change(mindmap: Mindmap): void {
    [this._model.getFromNode(), this._model.getToNode()].forEach((id) =>
      $assert(mindmap.findNodeById(id), `Could not find topic ${id} to relate`),
    );
    mindmap.addRelationship(this._model.clone());
  }

  override finish(canvas: CommandContext): void {
    const key = relationshipKey(this._model);
    canvas.designer
      .getModel()
      .getRelationships()
      .find((relationship) => relationshipKey(relationship.getModel()) === key)
      ?.setOnFocus(true);
  }
}

export default AddRelationshipCommand;
