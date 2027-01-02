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
import type Topic from '../../Topic';
import { LIST_INDENT } from './listGeometry';
import { listChildren } from './listRows';

/*
 * What the drop searches of the layouts that read as a list share: between two rows there may be
 * several levels to choose from, and the left edge of the dragged topic says which.
 */

export type Box = { left: number; right: number; top: number; bottom: number };

export const boxOf = (topic: Topic): Box => {
  const { x, y } = topic.getPosition();
  const { width, height } = topic.getSize();
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
};

export const union = (a: Box, b: Box): Box => ({
  left: Math.min(a.left, b.left),
  right: Math.max(a.right, b.right),
  top: Math.min(a.top, b.top),
  bottom: Math.max(a.bottom, b.bottom),
});

/** Where the children of a topic start, in a list. */
const listChildrenLeft = (parent: Topic): number => boxOf(parent).left + LIST_INDENT;

/** The topics that can have a child in the row right under `above`, the deepest first. */
const parentsBelow = (
  above: Topic,
  draggedBranch: ReadonlySet<number>,
  listRoot: Topic | undefined,
): Topic[] => {
  const otherChildren = (topic: Topic) =>
    listChildren(topic).filter((child) => !draggedBranch.has(child.getId()));
  const result: Topic[] = [];
  if (!above.areChildrenShrunken()) {
    result.push(above);
    if (otherChildren(above).length > 0) {
      // Its first child is the next row: only another child of its fits before it.
      return result;
    }
  }
  let last = above;
  while (last !== listRoot) {
    const parent = last.getParent();
    if (!parent) {
      break;
    }
    result.push(parent);
    const children = otherChildren(parent);
    if (children[children.length - 1] !== last) {
      break;
    }
    last = parent;
  }
  return result;
};

/**
 * The parents of a topic dropped right under the row of `above`, the best first: those whose
 * children start closest to `left`.
 * @param current the topic the drag is connected to now, which is favoured
 * @param listRoot the topic of the first row, when it has a parent outside the list
 */
export const parentsUnderRow = (
  above: Topic,
  left: number,
  current: Topic | undefined,
  draggedBranch: ReadonlySet<number>,
  listRoot?: Topic,
  childrenLeft: (parent: Topic) => number = listChildrenLeft,
): Topic[] =>
  parentsBelow(above, draggedBranch, listRoot)
    .map((topic) => ({ topic, distance: Math.abs(childrenLeft(topic) - left) }))
    .sort(
      (a, b) =>
        a.distance - b.distance || Number(b.topic === current) - Number(a.topic === current),
    )
    .map(({ topic }) => topic);
