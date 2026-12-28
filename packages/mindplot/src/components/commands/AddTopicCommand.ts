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
import type NodeModel from '../model/NodeModel';
import { copyBranch } from '../remote/RemoteAction';
import { connectAt, numberBranch } from '../layout/childrenOrder';

class AddTopicCommand extends Command {
  private _models: NodeModel[];

  private _parentsIds: number[] | undefined;

  /**
   * @classdesc This command class adds one or multiple topics to the mindmap.
   */
  constructor(models: NodeModel[], parentTopicsId?: number[]) {
    $assert(
      parentTopicsId === undefined || parentTopicsId.length === models.length,
      'parents and models must have the same size',
    );

    super();
    this._models = models;
    this._parentsIds = parentTopicsId;
  }

  /** A collapsed parent would hide the new topics: it is expanded in the same undo step. */
  override prepare({ designer }: CommandContext): void {
    new Set(this._parentsIds).forEach((id) => {
      const parent = designer.getModel().findTopicById(id);
      if (parent?.areChildrenShrunken()) {
        parent.setChildrenShrunken(false);
      }
    });
  }

  change(mindmap: Mindmap): void {
    const missing = new Set<number>();
    this._models.forEach((model, index) => {
      const branch = copyBranch(model, mindmap);
      numberBranch(branch);
      mindmap.addBranch(branch);

      // A JavaScript caller may pass null for a floating topic (BL5-43): only numbers are parents.
      const parentId = this._parentsIds?.[index];
      const parent = typeof parentId === 'number' ? mindmap.findNodeById(parentId) : undefined;
      if (!parent && !branch.getPosition()) {
        // One that hangs from no other is kept by its place.
        branch.setPosition(0, 0);
      }
      if (parent) {
        parent.setChildrenShrunken(false);
        connectAt(mindmap, parent, branch, branch.getOrder());
      } else if (typeof parentId === 'number') {
        // It does not fail the whole command: its topics are added as floating topics ...
        missing.add(parentId);
      }
    });
    missing.forEach((parentId) =>
      console.warn(
        `AddTopicCommand: parent topic ${parentId} not found, adding its topics as floating topics`,
      ),
    );
  }

  /** The last one is what this person goes on with. */
  override finish({ designer }: CommandContext): void {
    const last = this._models[this._models.length - 1];
    const topic = last && designer.getModel().findTopicById(last.getId());
    if (topic) {
      designer.onObjectFocusEvent(topic);
      topic.setOnFocus(true);
    }
  }
}

export default AddTopicCommand;
