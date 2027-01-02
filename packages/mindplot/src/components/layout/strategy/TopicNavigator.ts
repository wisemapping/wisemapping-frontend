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
import type Designer from '../../Designer';
import type Topic from '../../Topic';
import { sideOf } from '../../util/side';
import getCollapsedAncestorIds from '../../util/topicVisibility';
import type { ArrowDirection } from './LayoutStrategy';
import { listChildren, listRows } from '../list/listRows';

type Axis = 'x' | 'y';

/** How far apart two topics are, at most, across an arrow for it to go from one to the other. */
const ALIGNMENT_TOLERANCE = 30;

/** The arrows do not go to a topic in a collapsed or hidden branch: it is not on the canvas. */
const isOnCanvas = (topic: Topic): boolean =>
  getCollapsedAncestorIds(topic).length === 0 && !topic.isInHiddenBranch();

const rootOf = (topic: Topic): Topic => {
  let root = topic;
  for (let parent = root.getParent(); parent; parent = root.getParent()) {
    root = parent;
  }
  return root;
};

/**
 * The moves of the selection a layout builds its arrow keys from (LayoutStrategy.moveSelection).
 * Each one selects a topic and answers true, or false when there is none to go to.
 */
class TopicNavigator {
  private _designer: Designer;

  constructor(designer: Designer) {
    this._designer = designer;
  }

  /**
   * Selects the closest sibling of `node` in that direction, by its position along `axis`.
   * @param enforceSameSide skips the siblings on the other half of the map
   */
  goToSibling(
    node: Topic,
    axis: Axis,
    direction: ArrowDirection,
    enforceSameSide: boolean,
  ): boolean {
    const parent = node.getParent();
    if (!parent) {
      return false;
    }
    const siblings = parent.getShownChildren();
    let target = node;
    let dist: number | undefined;
    const nodeValue = axis === 'x' ? node.getPosition().x : node.getPosition().y;

    siblings.forEach((brother) => {
      if (brother === node) {
        return;
      }
      if (enforceSameSide) {
        // Compared as a product `>= 0`, a sibling at x === 0 read as same-side as
        // both halves, so a left-hand node's Up/Down could land on it. Compare
        // the halves instead, with zero on the right as above.
        const sameSide = node.getPosition().x >= 0 === brother.getPosition().x >= 0;
        if (!sameSide) {
          return;
        }
      }

      const value = axis === 'x' ? brother.getPosition().x : brother.getPosition().y;
      const delta = value - nodeValue;
      if ((direction === 'UP' || direction === 'LEFT') && delta >= 0) {
        return;
      }
      if ((direction === 'DOWN' || direction === 'RIGHT') && delta <= 0) {
        return;
      }

      const distance = Math.abs(delta);
      if (dist === undefined || distance < dist) {
        dist = distance;
        target = brother;
      }
    });

    if (target !== node) {
      this._designer.revealNode(target);
      return true;
    }
    return false;
  }

  /** Selects the closest topic of any branch in that direction, in line with `node`. */
  goToAlignedTopic(
    node: Topic,
    directionAxis: Axis,
    direction: ArrowDirection,
    alignmentAxis: Axis,
  ): boolean {
    const target = this._findClosestAlignedTopic(node, directionAxis, direction, alignmentAxis);
    if (target) {
      this._designer.revealNode(target);
      return true;
    }
    return false;
  }

  /** Selects the child of the central topic on that side closest to its height, else any child. */
  goToSideChild(node: Topic, side: 'LEFT' | 'RIGHT'): boolean {
    const children = node.getShownChildren();
    const [firstChild] = children;
    if (!firstChild) {
      return false;
    }

    let target: Topic | undefined;
    const parentY = node.getPosition().y;
    let minDistance: number | undefined;
    // A child at the root's x is on the right, the side the layout fills first. Tested as
    // `x >= 0` for LEFT and `x <= 0` for RIGHT, it was on neither side.
    const wanted = side === 'RIGHT' ? 1 : -1;
    children.forEach((child) => {
      if (sideOf(child.getPosition().x, node.getPosition().x) !== wanted) {
        return;
      }
      const distance = Math.abs(child.getPosition().y - parentY);
      if (minDistance === undefined || distance < minDistance) {
        minDistance = distance;
        target = child;
      }
    });

    this._designer.goToNode(target ?? firstChild);
    return true;
  }

  goToParent(node: Topic): boolean {
    const parent = node.getParent();
    if (parent) {
      this._designer.revealNode(parent);
      return true;
    }
    return false;
  }

  /**
   * Selects the child of `node` closest to it along `axis`, the one its siblings follow each other
   * on, among those on `preferredSide` of the map if it has any there.
   */
  goToChild(node: Topic, axis: Axis, preferredSide?: 'LEFT' | 'RIGHT'): boolean {
    let candidates = node.getShownChildren();
    if (preferredSide) {
      // x === 0 is the right half, as in MindmapStrategy.moveSelection; it used to count on both.
      const wanted = preferredSide === 'RIGHT' ? 1 : -1;
      const onSide = candidates.filter((child) => sideOf(child.getPosition().x) === wanted);
      candidates = onSide.length > 0 ? onSide : candidates;
    }

    const origin = node.getPosition()[axis];
    let target: Topic | undefined;
    let minDistance = Number.POSITIVE_INFINITY;
    candidates.forEach((child) => {
      const distance = Math.abs(child.getPosition()[axis] - origin);
      if (target === undefined || distance < minDistance) {
        minDistance = distance;
        target = child;
      }
    });
    if (!target) {
      return false;
    }
    this._designer.revealNode(target);
    return true;
  }

  /** Selects the sibling before (-1) or after (1) `node`, in order. */
  goToNextSibling(node: Topic, step: 1 | -1): boolean {
    const parent = node.getParent();
    const siblings = parent ? listChildren(parent) : [];
    return this._reveal(siblings[siblings.indexOf(node) + step]);
  }

  /** Selects the first child of `node`, in order. */
  goToFirstChild(node: Topic): boolean {
    return this._reveal(listChildren(node)[0]);
  }

  /**
   * Selects the topic in the row above or below `node`, in a list.
   * @param rows the topics of the list from top to bottom: all those of its tree, by default
   */
  goToRow(node: Topic, direction: 'UP' | 'DOWN', rows: Topic[] = listRows(rootOf(node))): boolean {
    return this._reveal(rows[rows.indexOf(node) + (direction === 'UP' ? -1 : 1)]);
  }

  private _reveal(target: Topic | undefined): boolean {
    if (!target) {
      return false;
    }
    this._designer.revealNode(target);
    return true;
  }

  /** Opens the branch of `node` if it is collapsed. False when it has no children to show. */
  expandChildren(node: Topic): boolean {
    if (node.getShownChildren().length === 0) {
      return false;
    }
    if (node.areChildrenShrunken()) {
      this._designer.getActionDispatcher().shrinkBranch([node.getId()], false);
    }
    return true;
  }

  /**
   * Selects the closest topic in that direction, whatever its branch, as long as it is about in
   * line with `node`: the last resort of an arrow with nowhere to go in the layout.
   */
  goToClosestTopic(node: Topic, direction: ArrowDirection): void {
    const alignmentAxis = direction === 'LEFT' || direction === 'RIGHT' ? 'y' : 'x';
    const target = this._findClosestTopicByDirection(node, direction, alignmentAxis);
    if (target) {
      this._designer.revealNode(target);
    }
  }

  private _findClosestAlignedTopic(
    node: Topic,
    directionAxis: Axis,
    direction: ArrowDirection,
    alignmentAxis: Axis,
  ): Topic | undefined {
    const topics = this._designer.getModel().getTopics();
    const origin = node.getPosition();
    let closest: Topic | undefined;
    let minDirectionDistance: number | undefined;
    let minAlignmentDistance: number | undefined;

    topics.forEach((candidate) => {
      if (candidate === node || !isOnCanvas(candidate)) {
        return;
      }
      const targetPos = candidate.getPosition();
      const directionDelta =
        directionAxis === 'x' ? targetPos.x - origin.x : targetPos.y - origin.y;
      if ((direction === 'UP' || direction === 'LEFT') && directionDelta >= 0) {
        return;
      }
      if ((direction === 'DOWN' || direction === 'RIGHT') && directionDelta <= 0) {
        return;
      }

      const alignmentDelta =
        alignmentAxis === 'x' ? targetPos.x - origin.x : targetPos.y - origin.y;
      const alignmentDistance = Math.abs(alignmentDelta);
      if (alignmentDistance > ALIGNMENT_TOLERANCE) {
        return;
      }

      const directionDistance = Math.abs(directionDelta);
      if (
        minDirectionDistance === undefined ||
        directionDistance < minDirectionDistance ||
        (directionDistance === minDirectionDistance &&
          (minAlignmentDistance === undefined || alignmentDistance < minAlignmentDistance))
      ) {
        minDirectionDistance = directionDistance;
        minAlignmentDistance = alignmentDistance;
        closest = candidate;
      }
    });

    return closest;
  }

  private _findClosestTopicByDirection(
    node: Topic,
    direction: ArrowDirection,
    alignmentAxis: Axis,
  ): Topic | undefined {
    const topics = this._designer.getModel().getTopics();
    const origin = node.getPosition();
    let closest: Topic | undefined;
    let minPrimary = Number.POSITIVE_INFINITY;
    let minSecondary = Number.POSITIVE_INFINITY;
    let minDistance = Number.POSITIVE_INFINITY;

    topics.forEach((candidate) => {
      if (candidate === node || !isOnCanvas(candidate)) {
        return;
      }

      const targetPos = candidate.getPosition();
      const deltaX = targetPos.x - origin.x;
      const deltaY = targetPos.y - origin.y;

      let primary = 0;
      let secondary = 0;
      let isValid = false;

      switch (direction) {
        case 'LEFT':
          if (deltaX < 0) {
            primary = Math.abs(deltaX);
            secondary = Math.abs(deltaY);
            isValid = true;
          }
          break;
        case 'RIGHT':
          if (deltaX > 0) {
            primary = Math.abs(deltaX);
            secondary = Math.abs(deltaY);
            isValid = true;
          }
          break;
        case 'UP':
          if (deltaY < 0) {
            primary = Math.abs(deltaY);
            secondary = Math.abs(deltaX);
            isValid = true;
          }
          break;
        case 'DOWN':
          if (deltaY > 0) {
            primary = Math.abs(deltaY);
            secondary = Math.abs(deltaX);
            isValid = true;
          }
          break;
        default:
          break;
      }

      if (!isValid) {
        return;
      }

      const alignmentDelta = alignmentAxis === 'x' ? Math.abs(deltaX) : Math.abs(deltaY);
      if (alignmentDelta > ALIGNMENT_TOLERANCE) {
        return;
      }

      const distance = Math.hypot(deltaX, deltaY);
      const isCloser =
        primary < minPrimary ||
        (primary === minPrimary && secondary < minSecondary) ||
        (primary === minPrimary && secondary === minSecondary && distance < minDistance);

      if (isCloser) {
        closest = candidate;
        minPrimary = primary;
        minSecondary = secondary;
        minDistance = distance;
      }
    });

    return closest;
  }
}

export default TopicNavigator;
