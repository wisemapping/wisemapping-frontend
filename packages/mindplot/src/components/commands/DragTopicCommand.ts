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
import { closeGap, connectAt } from '../layout/childrenOrder';
import type Mindmap from '../model/Mindmap';
import type PositionType from '../PositionType';
import type Topic from '../Topic';

class DragTopicCommand extends Command {
  private _topicsId: number;

  private _parentId: number | undefined;

  private _position: PositionType;

  private _order: number | undefined;

  constructor(
    topicId: number,
    position: PositionType,
    order: number | undefined,
    parentTopic: Topic | undefined,
  ) {
    super();
    this._topicsId = topicId;
    this._parentId = parentTopic?.getId();

    this._position = position;
    this._order = order;
  }

  change(mindmap: Mindmap): void {
    const node = mindmap.getNodeById(this._topicsId);
    const parent = this._parentId === undefined ? undefined : mindmap.getNodeById(this._parentId);
    if (node.getParent()) {
      closeGap(mindmap, node);
      node.disconnect();
    }

    if (this._order === undefined) {
      if (!this._position) {
        throw new Error('Illegal command state exception.');
      }
      node.setPosition(this._position.x, this._position.y);
    }
    if (parent) {
      connectAt(mindmap, parent, node, this._order);
    }
  }
}

export default DragTopicCommand;
