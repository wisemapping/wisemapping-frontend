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
import type PositionType from '../PositionType';
import type SizeType from '../SizeType';
import type { OrientationType } from './LayoutType';
import type Node from './Node';
import type NodeLayout from './NodeLayout';
import type RootedTreeSet from './RootedTreeSet';

/**
 * What every layout does the same way: it connects and disconnects a node through the sorter of
 * its parent, which gives the children their orders. Where the nodes go is each layout's own.
 */
abstract class AbstractLayout implements NodeLayout {
  protected readonly _treeSet: RootedTreeSet;

  constructor(treeSet: RootedTreeSet) {
    this._treeSet = treeSet;
  }

  abstract getOrientation(): OrientationType;

  abstract createNode(id: number, size: SizeType, position: PositionType, type: string): Node;

  abstract layout(): void;

  abstract migrateFromLayout(centralId: number): void;

  connectNode(parentId: number, childId: number, order: number): void {
    const parent = this._treeSet.find(parentId);
    const child = this._treeSet.find(childId);

    // Insert the new node ...
    const sorter = parent.getSorter();
    sorter.insert(this._treeSet, parent, child, order);

    // Connect the new node ...
    this._treeSet.connect(parentId, childId);

    // Fire a basic validation ...
    sorter.verify(this._treeSet, parent);
  }

  disconnectNode(nodeId: number): void {
    const node = this._treeSet.find(nodeId);
    const parent = this._treeSet.getParent(node);
    if (!parent) {
      throw new Error('Node already disconnected');
    }

    // Remove from children list ...
    const sorter = parent.getSorter();
    sorter.detach(this._treeSet, node);

    // Disconnect the node ...
    this._treeSet.disconnect(nodeId);

    // Fire a basic validation ...
    parent.getSorter().verify(this._treeSet, parent);
  }
}

export default AbstractLayout;
