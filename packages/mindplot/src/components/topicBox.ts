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
import type { StrokeStyle } from '@wisemapping/web2d';
import type SizeType from './SizeType';

/*
 * The box of a topic. Its own module, without the canvas, so that the canvas (Topic) and the
 * preview of a map draw the same.
 */

/** The gap at each side of the text, after the icons. */
export const textIconSpacing = (fontHeight: number): number => fontHeight / 50;

/** The size of a topic with that text, before it is rounded up. */
export const topicBoxSize = (
  text: SizeType,
  fontHeight: number,
  padding: number,
  iconsWidth = 0,
): SizeType => ({
  width: iconsWidth + 2 * textIconSpacing(fontHeight) + text.width + padding * 2,
  height: text.height + padding * 2,
});

/** The stroke of a border style as a map stores it. An unknown one is solid. */
export const borderStrokeStyle = (borderStyle: string | undefined): StrokeStyle => {
  switch (borderStyle) {
    case 'dashed':
      return 'dash';
    case 'dotted':
      return 'dot';
    default:
      return 'solid';
  }
};
