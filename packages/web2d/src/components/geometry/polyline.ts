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
import { fixed, formatPoint, fullPrecision, pointsData, unsignedFixed, type Vec } from './path';
import type { Orientation } from '../types';

/*
 * The elbow connectors of PolyLine: the straight elbow, the chamfered elbow (`Curved` and
 * `MiddleCurved`) and the rounded-middle elbow (`MiddleStraight`), in every orientation.
 */

/** The corner chamfer of the `Curved` style. */
export const CURVED_CHAMFER = 5;

/** The corner chamfer of the `MiddleCurved` style. */
export const MIDDLE_CURVED_CHAMFER = 10;

/**
 * A connection whose ends are at most this far apart across the layout (in y for a mind map, in x
 * for a tree) is drawn as a straight segment: a tiny jog or S-curve only reads as a wobble. Decided
 * with the user: 5 px. The elbow styles here and mindplot's curved connections share it.
 */
export const STRAIGHT_TOLERANCE_PX = 5;

/** How far along x a slanted line goes for each unit along y: about 63 degrees from the horizontal. */
export const SLANT = 0.5;

/**
 * How far apart the ends of a connection are across the layout: in y for a mind map, in x for a
 * tree. One with a single corner has no such distance: it always turns.
 */
const ACROSS: Record<Orientation, ((dx: number, dy: number) => number) | undefined> = {
  horizontal: (_dx, dy) => dy,
  vertical: (dx) => dx,
  indented: undefined,
  axis: undefined,
  slanted: undefined,
};

/** An orientation whose lines have one corner, and not two. */
type CorneredOrientation = Exclude<Orientation, 'horizontal' | 'vertical'>;

/** Where the only corner of a line is. */
const CORNER: Record<CorneredOrientation, (from: Vec, to: Vec) => Vec> = {
  indented: (from, to) => ({ x: from.x, y: to.y }),
  axis: (from, to) => ({ x: to.x, y: from.y }),
  // Back towards the start, which the slanted leg leans away from.
  slanted: (from, to) => ({
    x: to.x + Math.sign(from.x - to.x) * Math.abs(to.y - from.y) * SLANT,
    y: from.y,
  }),
};

export const cornerOf = (from: Vec, to: Vec, orientation: CorneredOrientation): Vec =>
  CORNER[orientation](from, to);

const corneredElbow =
  (orientation: CorneredOrientation) =>
  (from: Vec, to: Vec): Vec[] => [from, cornerOf(from, to, orientation), to];

/**
 * Whether the ends of an elbow are close enough across `orientation` to draw it straight. One with
 * a single corner never is.
 */
export const isWithinStraightTolerance = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  orientation: Orientation,
): boolean => {
  const across = ACROSS[orientation];
  return across !== undefined && Math.abs(across(x2 - x1, y2 - y1)) <= STRAIGHT_TOLERANCE_PX;
};

/** The 4 points of the elbow of a mind map or a tree: it breaks at 50% along its main axis. */
const middleElbow = (from: Vec, to: Vec, vertical: boolean): Vec[] => {
  if (vertical) {
    const middley = from.y + (to.y - from.y) * 0.5;
    return [from, { x: from.x, y: middley }, { x: to.x, y: middley }, to];
  }
  const middlex = from.x + (to.x - from.x) * 0.5;
  return [from, { x: middlex, y: from.y }, { x: middlex, y: to.y }, to];
};

const ELBOW_POINTS: Record<Orientation, (from: Vec, to: Vec) => Vec[]> = {
  horizontal: (from, to) => middleElbow(from, to, false),
  vertical: (from, to) => middleElbow(from, to, true),
  indented: corneredElbow('indented'),
  axis: corneredElbow('axis'),
  slanted: corneredElbow('slanted'),
};

/**
 * An elbow that breaks at 50% of the distance along the main axis: 4 points, or the 2 ends when
 * they are within STRAIGHT_TOLERANCE_PX across it. One with a single corner has 3 points.
 */
export const elbowPoints = (from: Vec, to: Vec, orientation: Orientation): Vec[] =>
  isWithinStraightTolerance(from.x, from.y, to.x, to.y, orientation)
    ? [from, to]
    : ELBOW_POINTS[orientation](from, to);

/**
 * The 6 points of the chamfered elbow of a mind map or a tree. The chamfer is clamped to half of
 * each leg, so the line never overshoots an end nor turns back (W-HCURVE, W-VCURVE).
 */
const chamferedMiddleElbow = (from: Vec, to: Vec, chamfer: number, vertical: boolean): Vec[] => {
  // Work in (along, across) coordinates: along the main axis, and across it.
  const a1 = vertical ? from.y : from.x;
  const b1 = vertical ? from.x : from.y;
  const a2 = vertical ? to.y : to.x;
  const b2 = vertical ? to.x : to.y;
  const toXY = ([a, b]: [number, number]): Vec => (vertical ? { x: b, y: a } : { x: a, y: b });

  const signA = a2 < a1 ? -1 : 1;
  const signB = b2 < b1 ? -1 : 1;
  const middle = a1 + (a2 - a1) * 0.5;
  const c = Math.min(chamfer, Math.abs(a2 - a1) / 2, Math.abs(b2 - b1) / 2);

  return (
    [
      [a1, b1],
      [middle - c * signA, b1],
      [middle, b1 + c * signB],
      [middle, b2 - c * signB],
      [middle + c * signA, b2],
      [a2, b2],
    ] as [number, number][]
  ).map(toXY);
};

/** The 4 points of an elbow with a single corner, whose chamfer may take a whole leg. */
const chamferedCorner =
  (orientation: CorneredOrientation) =>
  (from: Vec, to: Vec, chamfer: number): Vec[] => {
    const corner = cornerOf(from, to, orientation);
    const lengthTo = (end: Vec) => Math.hypot(end.x - corner.x, end.y - corner.y);
    const cut = Math.min(chamfer, lengthTo(from), lengthTo(to));
    const towards = (end: Vec): Vec => {
      const length = lengthTo(end);
      return length === 0
        ? corner
        : {
            x: corner.x + ((end.x - corner.x) * cut) / length,
            y: corner.y + ((end.y - corner.y) * cut) / length,
          };
    };
    return [from, towards(from), towards(to), to];
  };

const CHAMFERED_ELBOW_POINTS: Record<Orientation, (from: Vec, to: Vec, chamfer: number) => Vec[]> =
  {
    horizontal: (from, to, chamfer) => chamferedMiddleElbow(from, to, chamfer, false),
    vertical: (from, to, chamfer) => chamferedMiddleElbow(from, to, chamfer, true),
    indented: chamferedCorner('indented'),
    axis: chamferedCorner('axis'),
    slanted: chamferedCorner('slanted'),
  };

/**
 * An elbow that breaks at 50% of the distance along the main axis (x when horizontal, y when
 * vertical), with both corners chamfered by the same amount: 6 points. When the ends are at most
 * STRAIGHT_TOLERANCE_PX apart across the main axis, it is the 2 ends. One with a single corner has
 * 4 points.
 */
export const chamferedElbowPoints = (
  from: Vec,
  to: Vec,
  chamfer: number,
  orientation: Orientation,
): Vec[] =>
  isWithinStraightTolerance(from.x, from.y, to.x, to.y, orientation)
    ? [from, to]
    : CHAMFERED_ELBOW_POINTS[orientation](from, to, chamfer);

/** The elbow (see elbowPoints) as a `points` list, at full precision. */
export const buildElbowPath = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  orientation: Orientation,
): string =>
  pointsData(elbowPoints({ x: x1, y: y1 }, { x: x2, y: y2 }, orientation), fullPrecision);

/** The chamfered elbow (see chamferedElbowPoints) as a `points` list, with 1 decimal. */
export const buildChamferedElbowPath = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  chamfer: number,
  orientation: Orientation,
): string =>
  pointsData(
    chamferedElbowPoints({ x: x1, y: y1 }, { x: x2, y: y2 }, chamfer, orientation),
    unsignedFixed(1),
  );

/**
 * The ends and the middle of the `MiddleStraight` elbow of a mind map or a tree, the middle rounded
 * to whole units as the legacy peer wrote it (so `-0` can appear for the middle).
 */
const middleStraightPath = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  vertical: boolean,
): string => {
  const end1 = formatPoint({ x: x1, y: y1 }, fullPrecision, ', ');
  const end2 = formatPoint({ x: x2, y: y2 }, fullPrecision, ', ');
  if (vertical) {
    // For vertical tree layout: go down, then horizontal, then down
    const middley = fixed(0)((y2 - y1) * 0.5 + y1);
    return `${end1} ${x1}, ${middley} ${x2}, ${middley} ${end2}`;
  }
  // For horizontal mindmap layout: go horizontal, then vertical, then horizontal
  const middlex = fixed(0)((x2 - x1) * 0.5 + x1);
  return `${end1} ${middlex}, ${y1} ${middlex}, ${y2} ${end2}`;
};

const MIDDLE_STRAIGHT_PATH: Record<
  Orientation,
  (x1: number, y1: number, x2: number, y2: number) => string
> = {
  horizontal: (x1, y1, x2, y2) => middleStraightPath(x1, y1, x2, y2, false),
  vertical: (x1, y1, x2, y2) => middleStraightPath(x1, y1, x2, y2, true),
  // Those with a single corner have no middle to round.
  indented: (x1, y1, x2, y2) => buildElbowPath(x1, y1, x2, y2, 'indented'),
  axis: (x1, y1, x2, y2) => buildElbowPath(x1, y1, x2, y2, 'axis'),
  slanted: (x1, y1, x2, y2) => buildElbowPath(x1, y1, x2, y2, 'slanted'),
};

/**
 * The `MiddleStraight` elbow as a `points` list: the ends at full precision and the middle
 * rounded to whole units, or the 2 ends when they are within STRAIGHT_TOLERANCE_PX across it.
 */
export const buildMiddleStraightPath = (
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  orientation: Orientation,
): string =>
  isWithinStraightTolerance(x1, y1, x2, y2, orientation)
    ? pointsData(
        [
          { x: x1, y: y1 },
          { x: x2, y: y2 },
        ],
        fullPrecision,
      )
    : MIDDLE_STRAIGHT_PATH[orientation](x1, y1, x2, y2);

export const buildCurvedPath = (
  _dist: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string => buildChamferedElbowPath(x1, y1, x2, y2, CURVED_CHAMFER, 'horizontal');

/** The horizontal elbow (see elbowPoints) as a `points` list, at full precision. */
export const buildStraightPath = (
  _dist: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string => buildElbowPath(x1, y1, x2, y2, 'horizontal');
