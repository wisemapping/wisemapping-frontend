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
import type PositionType from '../PositionType';

/** Moves a topic that hangs from no other. Where the rest go is for the layout to say. */
class MoveTopicCommand extends Command {
  private _topicId: number;

  private _position: PositionType;

  constructor(topicId: number, position: PositionType) {
    super();
    this._topicId = topicId;
    this._position = position;
  }

  change(mindmap: Mindmap): void {
    mindmap.getNodeById(this._topicId).setPosition(this._position.x, this._position.y);
  }

  /** The place is saved in whole pixels, which on this canvas may be the same as before. */
  override finish(canvas: CommandContext): void {
    const topic = canvas.findTopic(this._topicId);
    topic.redraw(topic.getThemeVariant(), false);
  }
}

export default MoveTopicCommand;
