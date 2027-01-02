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
import { SLANT } from '@wisemapping/web2d';

/*
 * The measures of the layouts with a spine: a line that comes out of the central topic, straight,
 * which the main topics hang from, on both sides in turns. It is the axis of a timeline, and the
 * backbone of a fishbone. Shared by their sorters, which place the topics, and their strategies.
 */

/** Clear space between the spine and the branches over and under it. */
export const SPINE_GAP = 30;

/** Clear space between two branches on the same side of the spine, and from the central topic. */
export const BRANCH_GAP = 30;

/** How far apart, at least, two main topics in a row join the spine. */
export const JOINT_GAP = 40;

/** How long, in height, the bone of a main topic without children is. */
export const MIN_BONE_HEIGHT = 60;

/** Clear space between a bone and the topics that hang from it. */
export const RIB_LENGTH = 24;

/** The main topics go over the spine and under it in turns, the first one over it. */
export const isOverSpine = (index: number): boolean => index % 2 === 0;

/** How far along x a bone is from its joint with the spine, at that height from it. */
export const boneLean = (height: number): number => height * SLANT;
