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
import { LIST_ROW_PADDING, listSpineOffset } from '../list/listGeometry';
import type Node from '../Node';
import type RootedTreeSet from '../RootedTreeSet';
import { BRANCH_GAP, JOINT_GAP, SPINE_GAP, isOverSpine } from '../spine/spineGeometry';
import SpineSorter, { listSpan } from '../spine/SpineSorter';

/**
 * Lays the main topics out along an axis that leaves the central topic to the right, over it and
 * under it in turns. The branch of each one is a list, on either side: it reads from top to bottom.
 */
class TimelineSorter extends SpineSorter {
  protected override readonly name: string = 'TimelineSorter';

  protected readonly heading = 1;

  protected jointAt(_central: Node, main: Node, position: PositionType): number {
    const { width } = main.getSize();
    return position.x - width / 2 + listSpineOffset(width);
  }

  protected markAt(
    central: Node,
    index: number,
    before: number | undefined,
    after: number | undefined,
  ): PositionType {
    const { x, y } = central.getPosition();
    const start = before ?? x + central.getSize().width / 2;
    return {
      x: after === undefined ? start + JOINT_GAP : (start + after) / 2,
      y: isOverSpine(index) ? y - SPINE_GAP : y + SPINE_GAP,
    };
  }

  override computeOffsets(
    treeSet: RootedTreeSet,
    central: Node,
    extentById?: Map<number, number>,
  ): Map<number, PositionType> {
    const result = new Map<number, PositionType>();
    const start = central.getSize().width / 2 + BRANCH_GAP;
    // Where the next branch of each side can start, and the next joint be.
    let freeOver = start;
    let freeUnder = start;
    let freeJoint = start;

    this._getShownSortedChildren(treeSet, central).forEach((main, index) => {
      const { width, height } = main.getSize();
      const over = isOverSpine(index);
      const span = listSpan(treeSet, main);
      const toJoint = listSpineOffset(width);
      const left = Math.max((over ? freeOver : freeUnder) - span.left, freeJoint - toJoint);
      const top = over
        ? 0 - SPINE_GAP - this._getBranchHeight(treeSet, main, extentById)
        : SPINE_GAP;

      result.set(main.getId(), {
        x: left + width / 2,
        y: top + main.getBoundaryPadding() + LIST_ROW_PADDING + height / 2,
      });

      const free = left + span.right + BRANCH_GAP;
      if (over) {
        freeOver = free;
      } else {
        freeUnder = free;
      }
      freeJoint = left + toJoint + JOINT_GAP;
    });
    return result;
  }

  override toString(): string {
    return 'Timeline Sorter';
  }
}

export default TimelineSorter;
