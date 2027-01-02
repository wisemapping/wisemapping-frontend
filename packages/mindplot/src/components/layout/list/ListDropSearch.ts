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
import { DROP_REACH, type DropSearch } from '../strategy/DropSearch';
import { type Box, boxOf, parentsUnderRow, union } from './dropLevels';
import { listRows } from './listRows';

/** The rows of the central topic, or of a floating one, that a topic can be dropped under. */
type List = { rows: { topic: Topic; centre: number }[]; box: Box };

/**
 * Drops as an outliner does: the height of the dragged topic says between which two rows it goes,
 * and its left edge how deep. Between two rows there may be several levels to choose from: a child
 * of the row above, or of any topic whose branch ends in that row.
 */
class ListDropSearch implements DropSearch {
  private _lists: List[];

  private _draggedBranch: ReadonlySet<number>;

  private _draggedWidth: number;

  constructor(topics: Topic[], dragged: Topic, draggedBranch: ReadonlySet<number>) {
    this._draggedBranch = draggedBranch;
    this._draggedWidth = dragged.getSize().width;
    this._lists = topics
      .filter((topic) => !topic.getParent() && !draggedBranch.has(topic.getId()))
      .map((root) => {
        const shown = listRows(root);
        return {
          rows: shown
            .filter((topic) => !draggedBranch.has(topic.getId()))
            .map((topic) => ({ topic, centre: topic.getPosition().y })),
          // With the dragged branch, which stays where it was: its room is still in the list.
          box: shown.map(boxOf).reduce(union),
        };
      });
  }

  parentsAt(position: PositionType, current: Topic | undefined): Topic[] {
    const left = position.x - this._draggedWidth / 2;
    const above = this._rowAbove(left, position.y);
    if (!above) {
      return [];
    }
    return parentsUnderRow(above, left, current, this._draggedBranch);
  }

  /** The last row above `y`, in the closest list within reach. */
  private _rowAbove(left: number, y: number): Topic | undefined {
    let result: { topic: Topic; centre: number } | undefined;
    this._lists.forEach(({ rows, box }) => {
      const inReach =
        left > box.left - DROP_REACH &&
        left < box.right + DROP_REACH &&
        y < box.bottom + DROP_REACH;
      if (!inReach) {
        return;
      }
      rows.forEach((row) => {
        if (row.centre < y && (!result || row.centre > result.centre)) {
          result = row;
        }
      });
    });
    return result?.topic;
  }
}

export default ListDropSearch;
