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
import type Topic from '../../Topic';
import { DROP_REACH, type DropSearch } from './DropSearch';

export type Border = 'left' | 'right' | 'top';

/** A topic a drag may connect to, with its place in the topic list and its borders. */
type Candidate = { topic: Topic; index: number; borders: Record<Border, number> };

/** Index of the first candidate whose border is at least `value` (the list is sorted by it). */
const lowerBound = (list: Candidate[], border: Border, value: number): number => {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    // middle < high <= list.length
    const candidate = list[middle];
    if (candidate !== undefined && candidate.borders[border] < value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low;
};

/**
 * The parents within DROP_REACH of the mouse along the axis a layout grows on, the closest first,
 * and the ones in line with it before the others.
 *
 * A drag does not change the map, so the topics and their borders are read once: a topic that
 * moves or collapses during the drag is not seen. The ones of the dragged branch, collapsed or in
 * a collapsed branch are left out.
 */
abstract class BorderDropSearch implements DropSearch {
  private _candidates: Candidate[];

  // The candidates sorted by a border, for the ones a position asked for.
  private _byBorder: Partial<Record<Border, Candidate[]>> = {};

  constructor(topics: Topic[], draggedBranch: ReadonlySet<number>) {
    const candidates: Candidate[] = [];
    topics.forEach((topic, index) => {
      if (
        draggedBranch.has(topic.getId()) ||
        topic.areChildrenShrunken() ||
        topic.isCollapsed() ||
        topic.isInHiddenBranch()
      ) {
        return;
      }
      const { x, y } = topic.getPosition();
      const { width, height } = topic.getSize();
      candidates.push({
        topic,
        index,
        borders: { left: x - width / 2, right: x + width / 2, top: y - height / 2 },
      });
    });
    this._candidates = candidates;
  }

  /** The border of a parent that faces a topic at `position`. */
  protected abstract borderFacing(position: PositionType): Border;

  /** How far `position` is from that border of `topic`, towards its children. */
  protected abstract distance(position: PositionType, topic: Topic): number;

  /** Whether `position` is in line with `topic`, across the axis of the layout. */
  protected abstract isAligned(position: PositionType, topic: Topic): boolean;

  parentsAt(position: PositionType, current: Topic | undefined): Topic[] {
    const border = this.borderFacing(position);
    const list = this._sortedBy(border);
    const mouse = border === 'top' ? position.y : position.x;
    const [from, to] =
      border === 'left' ? [mouse, mouse + DROP_REACH] : [mouse - DROP_REACH, mouse];

    // A pixel more on each side: the distance, on the topics as they are, has the last word.
    const inRange: Candidate[] = [];
    let i = lowerBound(list, border, from - 1);
    let candidate = list[i];
    while (candidate && candidate.borders[border] <= to + 1) {
      const distance = this.distance(position, candidate.topic);
      if (distance > 0 && distance < DROP_REACH) {
        inRange.push(candidate);
      }
      i += 1;
      candidate = list[i];
    }

    // Back in the order of the topic list, which the sort by weight keeps for equal ones. Weighed
    // once per topic, not on each comparison.
    return inRange
      .sort((a, b) => a.index - b.index)
      .map(({ topic }) => ({ topic, weight: this._weight(position, topic, current) }))
      .sort((a, b) => a.weight - b.weight)
      .map(({ topic }) => topic);
  }

  private _sortedBy(border: Border): Candidate[] {
    let result = this._byBorder[border];
    if (!result) {
      result = [...this._candidates].sort((a, b) => a.borders[border] - b.borders[border]);
      this._byBorder[border] = result;
    }
    return result;
  }

  /** The lower, the better: in line with the mouse, near it, and connected already. */
  private _weight(position: PositionType, topic: Topic, current: Topic | undefined): number {
    const { x, y } = topic.getPosition();
    return (
      (this.isAligned(position, topic) ? 0 : 200) +
      Math.abs(x - position.x) +
      Math.abs(y - position.y) +
      (current === topic ? 0 : 100)
    );
  }
}

export default BorderDropSearch;
