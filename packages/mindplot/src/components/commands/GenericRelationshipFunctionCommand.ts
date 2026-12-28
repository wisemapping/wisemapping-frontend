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
import type CommandContext from '../CommandContext';
import type Mindmap from '../model/Mindmap';
import type RelationshipModel from '../model/RelationshipModel';
import type Relationship from '../Relationship';

class GenericRelationshipFunctionCommand<T> extends Command {
  private _value: T;

  // Ids, not objects: an undo rebuilds relationships as new objects.
  private _relationshipIds: number[];

  private _commandFunc: (relationship: RelationshipModel, value: T) => void;

  constructor(
    commandFunc: (relationship: RelationshipModel, value: T) => void,
    relationships: Relationship[],
    value: T,
  ) {
    super();
    this._value = value;
    this._relationshipIds = relationships.map((relationship) => relationship.getId());
    this._commandFunc = commandFunc;
  }

  change(mindmap: Mindmap, canvas: CommandContext): void {
    canvas
      .relationshipsOf(mindmap, this._relationshipIds)
      .forEach((relationship) => this._commandFunc(relationship, this._value));
  }
}

export default GenericRelationshipFunctionCommand;
