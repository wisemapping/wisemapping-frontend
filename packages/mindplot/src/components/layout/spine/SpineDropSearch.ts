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
import { LIST_INDENT } from '../list/listGeometry';
import { BRANCH_GAP, SPINE_GAP } from './spineGeometry';
import { DROP_REACH, type DropSearch } from '../strategy/DropSearch';
import { type Box, boxOf, parentsUnderRow, union } from '../list/dropLevels';
import ListDropSearch from '../list/ListDropSearch';
import { listRows } from '../list/listRows';

/** What the search asks of the layout, about the line that holds the branch of a main topic. */
export type BranchLine = {
  /** Where it is along x, at the height `y`. */
  lineX(main: Topic, y: number): number;

  /** Where the children of the main topic start, at the height `y`. */
  childrenLeft(main: Topic, y: number): number;

  /** Whether the main topic is under its children, and not over them. */
  isLast(main: Topic): boolean;
};

type Branch = { main: Topic; rows: Topic[]; box: Box };

/**
 * Drops on a map with a spine. Next to the spine, or where there is no branch, the topic becomes a
 * main one; over the rows of a branch, it goes between them as in a list.
 */
class SpineDropSearch implements DropSearch {
  private _line: BranchLine;

  private _draggedBranch: ReadonlySet<number>;

  private _draggedWidth: number;

  private _central: Topic | undefined;

  private _branches: Branch[] = [];

  /** All the map but the floating topics. */
  private _box: Box | undefined;

  private _floating: ListDropSearch;

  constructor(
    topics: Topic[],
    dragged: Topic,
    draggedBranch: ReadonlySet<number>,
    line: BranchLine,
  ) {
    this._line = line;
    this._draggedBranch = draggedBranch;
    this._draggedWidth = dragged.getSize().width;
    this._central = topics.find((topic) => topic.isCentralTopic());
    this._floating = new ListDropSearch(
      topics.filter((topic) => !topic.isCentralTopic()),
      dragged,
      draggedBranch,
    );

    if (this._central && !this._central.areChildrenShrunken()) {
      // With the dragged branch, whose room is still there.
      const shown = this._central.getShownChildren().map((main) => {
        const rows = listRows(main);
        return { main, rows, box: rows.map(boxOf).reduce(union) };
      });
      this._branches = shown
        .filter(({ main }) => !draggedBranch.has(main.getId()))
        .map((branch) => ({
          ...branch,
          rows: branch.rows.filter((topic) => !draggedBranch.has(topic.getId())),
        }));
      this._box = shown.map(({ box }) => box).reduce(union, boxOf(this._central));
    }
  }

  parentsAt(position: PositionType, current: Topic | undefined): Topic[] {
    const central = this._central;
    const box = this._box ?? (central && boxOf(central));
    const inReach =
      central !== undefined &&
      box !== undefined &&
      position.x > box.left - DROP_REACH &&
      position.x < box.right + DROP_REACH &&
      position.y > box.top - DROP_REACH &&
      position.y < box.bottom + DROP_REACH;
    if (!inReach) {
      return this._floating.parentsAt(position, current);
    }
    if (Math.abs(position.y - central.getPosition().y) < SPINE_GAP / 2) {
      return [central];
    }

    const left = position.x - this._draggedWidth / 2;
    const branch = this._branchAt(left, position.y, central.getPosition().y);
    const above = branch && this._rowAbove(branch, position);
    if (!above) {
      return [central];
    }
    return parentsUnderRow(above, left, current, this._draggedBranch, branch.main, (parent) =>
      parent === branch.main
        ? this._line.childrenLeft(parent, position.y)
        : boxOf(parent).left + LIST_INDENT,
    );
  }

  /** The branch whose line is the closest one to the left of `left`, on that side of the spine. */
  private _branchAt(left: number, y: number, spine: number): Branch | undefined {
    let result: Branch | undefined;
    let closest = Number.NEGATIVE_INFINITY;
    this._branches.forEach((branch) => {
      if (branch.main.getPosition().y < spine !== y < spine) {
        return;
      }
      const x = this._line.lineX(branch.main, y);
      if (x < left + LIST_INDENT && x > closest) {
        closest = x;
        result = branch;
      }
    });
    return result && left < result.box.right + BRANCH_GAP / 2 ? result : undefined;
  }

  /** The row the topic would go under. None when it is beside the main topic, or past it. */
  private _rowAbove({ main, rows, box }: Branch, { x, y }: PositionType): Topic | undefined {
    const row = boxOf(main);
    const isOver = x > row.left && x < row.right;
    const centre = main.getPosition().y;
    if (this._line.isLast(main)) {
      // The main topic is the last row, and yet its first child goes over all the others.
      if (y > (isOver ? centre : row.top)) {
        return undefined;
      }
    } else if (y < (isOver ? centre : row.bottom) || y > box.bottom + DROP_REACH) {
      return undefined;
    }
    const above = rows.filter((topic) => topic !== main && topic.getPosition().y < y);
    return above[above.length - 1] ?? main;
  }
}

export default SpineDropSearch;
