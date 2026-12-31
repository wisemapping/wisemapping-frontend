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
import type { Box } from './EditedText';
import type PositionType from './PositionType';
import type SizeType from './SizeType';

/** How far apart the places tried are, and what is left free around a new sticky note. */
const STEP = 20;
const MARGIN = 10;

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The steps from the middle to each side that stay within `room`. */
const steps = (room: number): number[] => {
  const count = Math.max(Math.floor(room / 2 / STEP), 0);
  return Array.from({ length: 2 * count + 1 }, (_, index) => (index - count) * STEP);
};

/**
 * Where a new sticky note goes: the free place nearest to the middle of `area`, which is what is
 * seen of the map. When nothing there is free, it goes over the topics in the middle, a step away
 * from each sticky note that is already there.
 */
export const placeForStickyNote = (
  { width, height }: SizeType,
  area: Box,
  topics: Box[],
  notes: Box[],
): PositionType => {
  const middle = {
    x: area.x + (area.width - width) / 2,
    y: area.y + (area.height - height) / 2,
  };
  const taken = [...topics, ...notes];
  const isFree = ({ x, y }: PositionType): boolean => {
    const box = {
      x: x - MARGIN,
      y: y - MARGIN,
      width: width + 2 * MARGIN,
      height: height + 2 * MARGIN,
    };
    return !taken.some((other) => overlap(box, other));
  };
  const places = steps(area.width - width - 2 * MARGIN).flatMap((dx) =>
    steps(area.height - height - 2 * MARGIN).map((dy) => ({ dx, dy })),
  );
  const free = places
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy))
    .map(({ dx, dy }) => ({ x: middle.x + dx, y: middle.y + dy }))
    .find(isFree);
  if (free) {
    return free;
  }

  let result = middle;
  const covers = (note: Box): boolean =>
    Math.hypot(note.x - result.x, note.y - result.y) < STEP / 2;
  while (notes.some(covers)) {
    result = { x: result.x + STEP, y: result.y + STEP };
  }
  return result;
};
