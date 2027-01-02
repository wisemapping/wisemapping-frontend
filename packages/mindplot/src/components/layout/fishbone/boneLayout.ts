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
import { LIST_ROW_PADDING } from '../list/listGeometry';
import type Node from '../Node';
import type RootedTreeSet from '../RootedTreeSet';
import { MIN_BONE_HEIGHT, RIB_LENGTH, SPINE_GAP, boneLean } from '../spine/spineGeometry';
import { type BranchSpan, listSpan } from '../spine/SpineSorter';

/** A box of a branch: along x, from the joint of its bone, and how near and far from the spine. */
type Part = BranchSpan & { near: number; far: number };

/** The branch of a main topic of a fishbone, measured from where its bone joins the spine. */
type Bone = {
  /** From the spine to the main topic. */
  height: number;
  /** The centre of each child of the main topic. */
  children: Map<number, PositionType>;
  /** How far right it goes. */
  right: number;
  /**
   * What it takes along x once the lean of the bones is taken away from it. All the bones of a side
   * are parallel, so two branches that do not meet there do not touch each other.
   */
  leaning: BranchSpan;
};

/**
 * Hangs the children of a main topic from its bone, by a rib each, one under the other, on the side
 * of the head. Each one is a list, and starts where the bone does not go through it.
 */
const boneLayout = (
  treeSet: RootedTreeSet,
  main: Node,
  over: boolean,
  heightOf: (child: Node) => number,
): Bone => {
  // Those of a collapsed topic have their place too, but take no room.
  const isOpen = !main.areChildrenShrunken();
  const children = [...treeSet.getShownChildren(main)].sort(
    (a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0),
  );
  const padding = main.getBoundaryPadding();
  const nearest = SPINE_GAP + padding;
  const rows = isOpen ? children.reduce((sum, child) => sum + heightOf(child), 0) : 0;
  const height = Math.max(nearest + rows + LIST_ROW_PADDING, MIN_BONE_HEIGHT + padding);

  const { width } = main.getSize();
  const end = 0 - boneLean(height);
  const parts: Part[] = [
    {
      left: end - width / 2,
      right: end + width / 2,
      near: height,
      far: height + main.getSize().height,
    },
  ];

  const positions = new Map<number, PositionType>();
  // Over the spine the rows start under the topic, and under it, next to the spine.
  let rowTop = over ? LIST_ROW_PADDING - height : nearest;
  children.forEach((child) => {
    const size = child.getSize();
    const rowHeight = heightOf(child);
    const near = over ? 0 - (rowTop + rowHeight) : rowTop;
    const span = listSpan(treeSet, child);
    const left = RIB_LENGTH - boneLean(near) - span.left;
    positions.set(child.getId(), {
      x: left + size.width / 2,
      y: rowTop + child.getBoundaryPadding() + LIST_ROW_PADDING + size.height / 2,
    });
    if (isOpen) {
      parts.push({
        left: left + span.left,
        right: left + span.right,
        near,
        far: near + rowHeight,
      });
    }
    rowTop += rowHeight;
  });

  // A boundary is a box around all of it, and not around each part.
  const around: Part = {
    left: Math.min(...parts.map((part) => part.left)) - padding,
    right: Math.max(...parts.map((part) => part.right)) + padding,
    near: SPINE_GAP,
    far: Math.max(...parts.map((part) => part.far)) + padding,
  };
  const boxes = padding === 0 ? parts : [around];
  return {
    height,
    children: positions,
    right: Math.max(0, ...boxes.map((box) => box.right)),
    leaning: {
      left: Math.min(0, ...boxes.map((box) => box.left + boneLean(box.near))),
      right: Math.max(0, ...boxes.map((box) => box.right + boneLean(box.far))),
    },
  };
};

export default boneLayout;
