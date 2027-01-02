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
import type PositionType from '../../PositionType';
import boneLayout from './boneLayout';
import type FishboneSorter from './FishboneSorter';
import { LIST_DROP_MARK_WIDTH } from '../list/listGeometry';
import ListSorter from '../list/ListSorter';
import type Node from '../Node';
import type RootedTreeSet from '../RootedTreeSet';
import { RIB_LENGTH, SPINE_GAP, boneLean } from '../spine/spineGeometry';

/**
 * The sorter of every topic of a fishbone but the central one: it hangs the children of a main
 * topic from its bone, and lays those of any other out as a list.
 */
class RibSorter extends ListSorter {
  protected override readonly name: string = 'RibSorter';

  private _fishbone: FishboneSorter;

  /** @param fishbone the sorter of the central topic, which places the bones these ribs hang from */
  constructor(fishbone: FishboneSorter) {
    super();
    this._fishbone = fishbone;
  }

  override computeOffsets(
    treeSet: RootedTreeSet,
    node: Node,
    extentById?: Map<number, number>,
  ): Map<number, PositionType> {
    const central = this._centralOver(treeSet, node);
    if (!central) {
      return super.computeOffsets(treeSet, node, extentById);
    }
    const over = node.getPosition().y < central.getPosition().y;
    const bone = boneLayout(treeSet, node, over, (child) =>
      this._getBranchHeight(treeSet, child, extentById),
    );
    const toCentre = bone.height + node.getSize().height / 2;
    const joint = { x: boneLean(bone.height), y: over ? toCentre : 0 - toCentre };
    return new Map(
      Array.from(bone.children, ([id, { x, y }]) => [id, { x: joint.x + x, y: joint.y + y }]),
    );
  }

  protected override _dropMark(
    treeSet: RootedTreeSet,
    parent: Node,
    previous: Node | undefined,
  ): PositionType {
    const central = this._centralOver(treeSet, parent);
    if (!central) {
      return super._dropMark(treeSet, parent, previous);
    }
    const { x, y } = parent.getPosition();
    const half = parent.getSize().height / 2;
    const spine = central.getPosition().y;
    const over = y < spine;
    // The first one goes under the topic over the spine, and next to the spine under it.
    const first = over ? y + half : spine + SPINE_GAP + parent.getBoundaryPadding();
    const markY = previous ? super._dropMark(treeSet, parent, previous).y : first;
    const fromTopic = over ? markY - (y + half) : y - half - markY;
    return { x: x + boneLean(fromTopic) + RIB_LENGTH + LIST_DROP_MARK_WIDTH / 2, y: markY };
  }

  /** The central topic, when `node` is a main one: a floating topic has no bone. */
  private _centralOver(treeSet: RootedTreeSet, node: Node): Node | undefined {
    const parent = treeSet.getParent(node);
    return parent?.getSorter() === this._fishbone ? parent : undefined;
  }

  override toString(): string {
    return 'Rib Sorter';
  }
}

export default RibSorter;
