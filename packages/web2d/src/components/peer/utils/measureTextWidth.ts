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

import type FontPeer from '../svg/FontPeer';

/** The usual width of a character, by the size of its font, where nothing can measure it. */
const CHARACTER_WIDTH = 0.6;

// Undefined until it is needed, and null where there is no canvas (outside a browser).
let context: CanvasRenderingContext2D | null | undefined;

/**
 * The width of a text in one line. On a canvas, which does not lay the page out: wrapping a text
 * measures it many times.
 */
export const measureTextWidth = (text: string, font: FontPeer): number => {
  if (context === undefined) {
    context =
      typeof CanvasRenderingContext2D === 'undefined'
        ? null
        : document.createElement('canvas').getContext('2d');
  }
  if (!context) {
    return text.length * Number(font.getGraphSize()) * CHARACTER_WIDTH;
  }
  context.font = `${font.getStyle()} ${font.getWeight()} ${font.getGraphSize()}px ${font.getFontName()}`;
  return context.measureText(text).width;
};
