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
import type Node from '../Node';
import type RootedTreeSet from '../RootedTreeSet';
import { BRANCH_GAP, JOINT_GAP, SPINE_GAP, boneLean, isOverSpine } from '../spine/spineGeometry';
import SpineSorter from '../spine/SpineSorter';

/**
 * Lays the main topics out at the end of the bones of a fish: its head is the central topic, on the
 * right, and the bones leave its spine over and under in turns, the first one next to the head.
 */
class FishboneSorter extends SpineSorter {
  protected override readonly name: string = 'FishboneSorter';

  protected readonly heading = -1;

  protected jointAt(central: Node, main: Node, { x, y }: PositionType): number {
    const toEdge = Math.abs(y - central.getPosition().y) - main.getSize().height / 2;
    return x + boneLean(Math.max(0, toEdge));
  }

  protected markAt(
    central: Node,
    index: number,
    before: number | undefined,
    after: number | undefined,
  ): PositionType {
    const { x, y } = central.getPosition();
    const start = before ?? x - central.getSize().width / 2;
    return {
      x: (after === undefined ? start - JOINT_GAP : (start + after) / 2) - boneLean(SPINE_GAP),
      y: isOverSpine(index) ? y - SPINE_GAP : y + SPINE_GAP,
    };
  }

  override computeOffsets(
    treeSet: RootedTreeSet,
    central: Node,
    extentById?: Map<number, number>,
  ): Map<number, PositionType> {
    const result = new Map<number, PositionType>();
    const head = 0 - central.getSize().width / 2 - BRANCH_GAP;
    const heightOf = (child: Node) => this._getBranchHeight(treeSet, child, extentById);
    // How far to the right the next branch of each side, and the next joint, can reach.
    let freeOver = Number.POSITIVE_INFINITY;
    let freeUnder = Number.POSITIVE_INFINITY;
    let freeJoint = head;

    this._getShownSortedChildren(treeSet, central).forEach((main, index) => {
      const over = isOverSpine(index);
      const bone = boneLayout(treeSet, main, over, heightOf);
      const joint = Math.min(
        freeJoint,
        head - bone.right,
        (over ? freeOver : freeUnder) - bone.leaning.right,
      );
      const { height } = main.getSize();
      const y = bone.height + height / 2;
      result.set(main.getId(), { x: joint - boneLean(bone.height), y: over ? 0 - y : y });

      const free = joint + bone.leaning.left - BRANCH_GAP;
      if (over) {
        freeOver = free;
      } else {
        freeUnder = free;
      }
      freeJoint = joint - JOINT_GAP;
    });
    return result;
  }

  override toString(): string {
    return 'Fishbone Sorter';
  }
}

export default FishboneSorter;
