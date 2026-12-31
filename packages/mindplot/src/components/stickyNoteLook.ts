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
import ColorUtil from './theme/ColorUtil';
import type SizeType from './SizeType';

/*
 * How a sticky note looks. Its own module, without the canvas, so that the canvas (StickyNote) and
 * the preview of a map draw the same. It is of paper: no theme changes it, nor the dark mode.
 */

export const STICKY_NOTE_FONT = { family: 'Verdana', size: 10 } as const;

/** Between the text and the border. */
export const STICKY_NOTE_PADDING = 14;

export const STICKY_NOTE_ARC = 0.04;

export const STICKY_NOTE_COLOR = '#fff2a8';

/** Square until its text needs more. */
const MIN_SIZE = 110;

const DARK_TEXT = '#33302a';
const LIGHT_TEXT = '#ffffff';

/** How much darker than the note its border is. */
const BORDER_SHADE = -35;

/** The size of a note with a text of that size. */
export const stickyNoteSize = (text: SizeType): SizeType => ({
  width: Math.max(MIN_SIZE, Math.ceil(text.width) + STICKY_NOTE_PADDING * 2),
  height: Math.max(MIN_SIZE, Math.ceil(text.height) + STICKY_NOTE_PADDING * 2),
});

export type StickyNoteColors = { fill: string; border: string; text: string };

export const stickyNoteColors = (color: string | undefined): StickyNoteColors => {
  const fill = color ?? STICKY_NOTE_COLOR;
  // Whatever its colour, the text can be read.
  const contrast = (text: string) => ColorUtil.contrastRatio(fill, text) ?? 0;
  return {
    fill,
    border: ColorUtil.lightenColor(fill, BORDER_SHADE),
    text: contrast(LIGHT_TEXT) > contrast(DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT,
  };
};
