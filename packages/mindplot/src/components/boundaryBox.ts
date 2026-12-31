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
import type NodeModel from './model/NodeModel';
import type PositionType from './PositionType';
import type SizeType from './SizeType';

/*
 * Where the boundary around a branch goes. Its own module, without the canvas, so that the canvas
 * (Boundaries), the layout and the preview of a map agree.
 */

/** Clear space between a boundary and what it encloses, another boundary included. */
export const BOUNDARY_PADDING = 12;

/** The radius of its corners. */
export const BOUNDARY_RADIUS = 12;

export const BOUNDARY_STROKE_WIDTH = 2;

/** Its background is its colour, only a shade of it. */
export const BOUNDARY_FILL_OPACITY = 0.08;

/** How much a topic grows its branch at each side. The central one never has a boundary. */
export const boundaryPaddingOf = (node: Pick<NodeModel, 'getBoundaryStyle' | 'getType'>): number =>
  node.getBoundaryStyle() !== undefined && node.getType() !== 'CentralTopic' ? BOUNDARY_PADDING : 0;

export type Box = PositionType & SizeType;

/** What it asks of a topic, whether it is on the canvas or in a preview. */
export type BoundedTopic = {
  getModel(): NodeModel;
  /** Its centre. */
  getPosition(): PositionType;
  getSize(): SizeType;
};

const union = (a: Box, b: Box): Box => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
};

/**
 * The boundaries of a branch, each one after those inside it.
 * @param shownChildren the children of a topic that are seen: none when it is collapsed
 */
export const boundariesOf = <T extends BoundedTopic>(
  root: T,
  shownChildren: (topic: T) => readonly T[],
): { topic: T; box: Box }[] => {
  const result: { topic: T; box: Box }[] = [];
  const visit = (topic: T): Box => {
    const { x, y } = topic.getPosition();
    const { width, height } = topic.getSize();
    const own: Box = { x: x - width / 2, y: y - height / 2, width, height };
    const inside = shownChildren(topic).map(visit).reduce(union, own);
    const padding = boundaryPaddingOf(topic.getModel());
    if (padding === 0) {
      return inside;
    }
    const box: Box = {
      x: inside.x - padding,
      y: inside.y - padding,
      width: inside.width + padding * 2,
      height: inside.height + padding * 2,
    };
    result.push({ topic, box });
    return box;
  };
  visit(root);
  return result;
};
