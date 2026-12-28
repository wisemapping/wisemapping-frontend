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

/** Collapses topics, or expands them. */
class ShrinkBranchCommand extends Command {
  private _topicIds: number[];

  private _isShrunken: boolean;

  constructor(topicIds: number[], isShrunken: boolean) {
    super();
    this._topicIds = topicIds;
    this._isShrunken = isShrunken;
  }

  /**
   * What is collapsed on a canvas is for each person to say: somebody who only views the map does
   * it for themselves, and the branch where somebody works stays open when others collapse it.
   */
  override prepare(canvas: CommandContext): void {
    canvas.findTopics(this._topicIds).forEach((topic) => {
      topic.setChildrenShrunken(this._isShrunken);
    });
  }

  change(mindmap: Mindmap): void {
    this._topicIds.forEach((id) => mindmap.getNodeById(id).setChildrenShrunken(this._isShrunken));
  }
}

export default ShrinkBranchCommand;
