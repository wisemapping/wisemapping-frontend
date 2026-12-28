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
import type { CanvasStyleType } from '../model/CanvasStyleType';

class ChangeCanvasStyleCommand extends Command {
  private _newStyle: CanvasStyleType | undefined;

  constructor(newStyle: CanvasStyleType | undefined) {
    super();
    this._newStyle = newStyle;
  }

  execute(commandContext: CommandContext): void {
    const { designer } = commandContext;
    const mindmap = designer.getMindmap();

    // Save the new style to the model (persistence)
    mindmap.setCanvasStyle(this._newStyle);

    // Re-render (reads from model + merges with theme defaults)
    designer.applyCanvasStyle();
    // The topic text colour contrasts with the canvas colour (BL5-58)
    designer.redrawAllTopics();
  }
}

export default ChangeCanvasStyleCommand;
