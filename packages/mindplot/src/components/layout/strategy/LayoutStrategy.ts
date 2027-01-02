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
import type { Orientation } from '@wisemapping/web2d';
import type { LineType } from '../../LineType';
import type PositionType from '../../PositionType';
import type SizeType from '../../SizeType';
import type Topic from '../../Topic';
import type ConnectedTopic from './ConnectedTopic';
import type { DropSearch } from './DropSearch';
import type TopicNavigator from './TopicNavigator';

export type ArrowDirection = 'LEFT' | 'RIGHT' | 'UP' | 'DOWN';

/** How the selection's plus buttons and key hints are laid out around a topic. */
export type AddButtons = {
  /** The button that adds a child: the one beside the topic, or the one below. The other one adds a sibling. */
  readonly child: 'side' | 'bottom';
  /** Whether a topic that has children already still shows the button that adds one. */
  readonly childOnParents: boolean;
  /** Whether the button beside a topic goes on its left on the left half of the map. */
  readonly twoSided: boolean;
};

/**
 * All that a layout decides outside the layout manager: where its lines start, end and bend, where
 * a dragged topic may be dropped, how its topics read, what the arrow keys do and where a topic is
 * added from. The position of the topics themselves is the sorter's (see ChildrenSorterStrategy).
 *
 * There is one per orientation, found with layoutStrategyOf(topic.getOrientation()). The canvas
 * code asks it, and never tests the orientation itself: a new layout is a new strategy, not a new
 * branch in the connections, the drag, the keyboard and the selection.
 */
export interface LayoutStrategy {
  // --- Lines from a parent to its children ---

  /** The line drawn from `parent` to its children, when `style` is the one they have. */
  lineType(style: LineType, parent: ConnectedTopic): LineType;

  /** How the elbows and the arcs from `parent` to its children bend. */
  lineOrientation(parent: ConnectedTopic): Orientation;

  /** Where the line that reaches a child at `childEnd` leaves `parent`. */
  parentConnectionPoint(parent: ConnectedTopic, childEnd: PositionType): PositionType;

  /** Where the line from the parent at `parentPosition` reaches `child`. */
  childConnectionPoint(child: ConnectedTopic, parentPosition: PositionType): PositionType;

  /**
   * The control points of a curved line, each relative to its end: the parent's, the child's.
   * @param organic the hand-drawn look: each line a bit different, always the same for its ends
   */
  curveControlPoints(
    atParent: PositionType,
    atChild: PositionType,
    organic: boolean,
    parent: ConnectedTopic,
  ): [PositionType, PositionType];

  /** The width a curved line leaves its parent with, from the one its style has: it tapers off. */
  curveWidth(styleWidth: number): number;

  /** Where an arc that leaves `parent` at `point` starts, clear of the collapse connector. */
  arcStart(point: PositionType, parent: ConnectedTopic, child: ConnectedTopic): PositionType;

  /** Top left corner of the collapse connector of `parent`, relative to the topic's own. */
  collapseConnectorPosition(parent: Topic): PositionType;

  // --- Drag and drop ---

  /**
   * The position a drag asks to drop the topic at, from the mouse's.
   * @param grab where the mouse took the topic, when the drag started
   */
  dropPosition(mouse: PositionType, grab: PositionType | undefined, dragged: Topic): PositionType;

  /** Top left corner of the shadow of a dragged topic of the given size, dropped at `position`. */
  dragShadowPosition(position: PositionType, size: SizeType): PositionType;

  /** Where the line from the parent reaches the pivot that shows where the topic would go. */
  pivotConnectionPoint(
    pivot: PositionType,
    pivotSize: SizeType,
    parent: ConnectedTopic,
  ): PositionType;

  /**
   * Finds the parents a drag may drop on. Built once per drag, which does not change the map.
   * @param draggedBranch ids of the dragged topic and of all its branch
   */
  createDropSearch(topics: Topic[], dragged: Topic, draggedBranch: ReadonlySet<number>): DropSearch;

  // --- Reading the map ---

  /**
   * The children of `parent` as someone reads them: one list per side they sit on, each in order.
   * A topic moves up and down within its own list, and the outline reads one after the other.
   */
  childrenBySide(parent: Topic): Topic[][];

  // --- Keyboard and selection ---

  /** Moves the selection from `node` as an arrow key asks. False when it has nowhere to go. */
  moveSelection(navigator: TopicNavigator, node: Topic, direction: ArrowDirection): boolean;

  readonly addButtons: AddButtons;

  /**
   * How much wider a topic gets for each step its outer edge moves: twice as much when it is placed
   * by its centre, as the other edge moves too.
   */
  widthPerStep(topic: Topic): 1 | 2;
}

export default LayoutStrategy;
