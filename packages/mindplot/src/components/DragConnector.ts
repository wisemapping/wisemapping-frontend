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
import { $assert } from './util/assert';
import type DesignerModel from './DesignerModel';
import type DragTopic from './DragTopic';
import type Topic from './Topic';
import type Canvas from './Canvas';
import { DROP_REACH, type DropSearch } from './layout/strategy/DropSearch';
import layoutStrategyOf from './layout/strategy/layoutStrategyOf';

class DragConnector {
  private _designerModel: DesignerModel;

  private _workspace: Canvas;

  // What each drag reads of the map, once: a drag does not change it.
  private _dropSearches = new WeakMap<DragTopic, DropSearch>();

  constructor(designerModel: DesignerModel, workspace: Canvas) {
    $assert(designerModel, 'designerModel can not be null');
    $assert(workspace, 'workspace can not be null');

    this._designerModel = designerModel;
    this._workspace = workspace;
  }

  checkConnection(dragTopic: DragTopic, forceDisconnected: boolean): void {
    // Is forced disconexion enabled ?
    let candidates: Topic[] = [];
    if (!forceDisconnected) {
      candidates = this._searchConnectionCandidates(dragTopic);
    }

    // Must be disconnected from their current connection ?.
    const currentConnection = dragTopic.getConnectedToTopic();
    const [best] = candidates;
    if (currentConnection && best !== currentConnection) {
      dragTopic.disconnect(this._workspace);
    }

    // Finally, connect nodes ...
    if (!dragTopic.isConnected() && best) {
      dragTopic.connectTo(best);
    }
  }

  /** The topics that may become the parent of the dragged one, the best first. */
  private _searchConnectionCandidates(dragTopic: DragTopic): Topic[] {
    let search = this._dropSearches.get(dragTopic);
    if (!search) {
      const draggedNode = dragTopic.getDraggedTopic();
      // Get orientation from topic - it should be updated when layout changes
      search = layoutStrategyOf(draggedNode.getOrientation()).createDropSearch(
        this._designerModel.getTopics(),
        draggedNode,
        DragConnector._branchIds(draggedNode),
      );
      this._dropSearches.set(dragTopic, search);
    }
    return search.parentsAt(dragTopic.getPosition(), dragTopic.getConnectedToTopic());
  }

  /** Ids of the topic and of every topic of its branch, as Topic.isChildTopic tells them. */
  private static _branchIds(root: Topic): Set<number> {
    const ids = new Set<number>();
    const pending: Topic[] = [root];
    for (let topic = pending.pop(); topic !== undefined; topic = pending.pop()) {
      ids.add(topic.getId());
      pending.push(...topic.getChildren());
    }
    return ids;
  }

  static MAX_VERTICAL_CONNECTION_TOLERANCE = DROP_REACH;
}

export default DragConnector;
