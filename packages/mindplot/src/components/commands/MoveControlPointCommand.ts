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
import type PositionType from '../PositionType';
import { PivotType } from '../RelationshipControlPoints';
import type RelationshipModel from '../model/RelationshipModel';

class MoveControlPointCommand extends Command {
  private _ctrIndex: PivotType;

  private _controlPoint: PositionType;

  private _modelId: number;

  constructor(model: RelationshipModel, controlPoint: PositionType, ctrIndex: PivotType) {
    super();
    // New control points ...
    this._ctrIndex = ctrIndex;
    this._controlPoint = controlPoint;
    this._modelId = model.getId();
  }

  change(mindmap: Mindmap, canvas: CommandContext): void {
    const [relationship] = canvas.relationshipsOf(mindmap, [this._modelId]);
    $assert(relationship, `Could not find relationship ${this._modelId}`);
    if (this._ctrIndex === PivotType.Start) {
      relationship.setSrcCtrlPoint(this._controlPoint);
    } else {
      relationship.setDestCtrlPoint(this._controlPoint);
    }
  }

  /** The line followed the pointer: it goes where the map has it, also when that is the same. */
  override finish(canvas: CommandContext): void {
    const relationship = canvas.findRelationship(this._modelId);
    relationship.applyModelControlPoint(this._ctrIndex);
    relationship.redraw();
    relationship.setOnFocus(true);
  }
}

export default MoveControlPointCommand;
