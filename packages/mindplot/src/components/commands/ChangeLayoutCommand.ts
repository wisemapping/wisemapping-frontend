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
import { changeLayoutOf } from '../layout/childrenOrder';
import type { LayoutType } from '../layout/LayoutType';
import type Mindmap from '../model/Mindmap';

class ChangeLayoutCommand extends Command {
  private _newLayout: LayoutType;

  constructor(newLayout: LayoutType) {
    super();
    this._newLayout = newLayout;
  }

  change(mindmap: Mindmap): void {
    changeLayoutOf(mindmap, this._newLayout);
  }

  /** The topics have moved away from what was in view: start from the central one, as a load does. */
  override finish({ designer }: CommandContext): void {
    designer.centerNode(designer.getModel().getCentralTopic());
  }
}

export default ChangeLayoutCommand;
