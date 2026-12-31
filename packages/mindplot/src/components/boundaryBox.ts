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
import ColorUtil from './theme/ColorUtil';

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

/** The label with the text, on the top line of the boundary: half of it is outside. */
export const BOUNDARY_LABEL_HEIGHT = 20;
export const BOUNDARY_LABEL_PADDING = 8;
export const BOUNDARY_LABEL_RADIUS = 6;
const LABEL_OUTSIDE = BOUNDARY_LABEL_HEIGHT / 2;

/** In the points of the topics. */
export const BOUNDARY_FONT = { size: 8, bold: true };

type BoundedModel = Pick<NodeModel, 'getBoundaryStyle' | 'getBoundaryText' | 'getType'>;

/** How much a topic grows its branch at each side. The central one never has a boundary. */
export const boundaryPaddingOf = (node: BoundedModel): number => {
  if (node.getBoundaryStyle() === undefined || node.getType() === 'CentralTopic') {
    return 0;
  }
  return BOUNDARY_PADDING + (node.getBoundaryText() ? LABEL_OUTSIDE : 0);
};

export type Box = PositionType & SizeType;

/** All that a boundary takes, its label included. */
export const boundaryExtent = (node: BoundedModel, box: Box): Box =>
  node.getBoundaryText()
    ? { ...box, y: box.y - LABEL_OUTSIDE, height: box.height + LABEL_OUTSIDE }
    : box;

/** Where the label goes, for the width of its text. */
export const boundaryLabelBox = (box: Box, textWidth: number): Box => ({
  x: box.x + BOUNDARY_RADIUS,
  y: box.y - LABEL_OUTSIDE,
  width: textWidth + BOUNDARY_LABEL_PADDING * 2,
  height: BOUNDARY_LABEL_HEIGHT,
});

/** The text, cut if the boundary is narrower: its width does not depend on what it says. */
export const fitBoundaryText = (
  text: string,
  box: Box,
  widthOf: (text: string) => number,
): string => {
  const room = box.width - (BOUNDARY_RADIUS + BOUNDARY_LABEL_PADDING) * 2;
  if (widthOf(text) <= room) {
    return text;
  }
  const chars = Array.from(text);
  const cut = (length: number) => `${chars.slice(0, length).join('').trimEnd()}\u2026`;
  let [fits, tooLong] = [0, chars.length];
  while (tooLong - fits > 1) {
    const middle = Math.floor((fits + tooLong) / 2);
    if (widthOf(cut(middle)) <= room) {
      fits = middle;
    } else {
      tooLong = middle;
    }
  }
  return cut(fits);
};

/** White, or black on a light colour. */
export const boundaryTextColor = (color: string): string =>
  (ColorUtil.contrastRatio(color, '#ffffff') ?? 0) >= 3 ? '#ffffff' : '#000000';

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
    if (boundaryPaddingOf(topic.getModel()) === 0) {
      return inside;
    }
    const box: Box = {
      x: inside.x - BOUNDARY_PADDING,
      y: inside.y - BOUNDARY_PADDING,
      width: inside.width + BOUNDARY_PADDING * 2,
      height: inside.height + BOUNDARY_PADDING * 2,
    };
    result.push({ topic, box });
    return boundaryExtent(topic.getModel(), box);
  };
  visit(root);
  return result;
};
