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
import { FONT_PT_TO_PX } from '@wisemapping/web2d';
import type SizeType from '../SizeType';

/*
 * The text of a topic in a preview: shortened, and measured without a browser. Being a guess is
 * enough, as the real layout then places the topics for the sizes guessed.
 */

/** The longest line, and how many of them, before the text is cut: a paragraph would fill it all. */
const MAX_LINE_LENGTH = 32;
const MAX_LINES = 3;

const ELLIPSIS = '\u2026';

/** The height of a line, by its font size, as the browsers measure it. */
const LINE_HEIGHT = 1.2;

/**
 * The width of a character, by its font size: about those of Verdana, the font of most themes and
 * the widest of them, as a box with some room to spare looks better than a text out of it.
 */
const NARROW = 0.4;
const REGULAR = 0.62;
const UPPERCASE = 0.76;
const WIDE = 1;

/** How much wider a bold text is. */
const BOLD = 1.14;

const NARROW_CHARS = /[\s.,:;'"`!|()[\]{}/\\ijlftrI-]/;
// CJK, Hangul, full width forms and emojis take a square.
const WIDE_CHARS =
  /[\u1100-\u115f\u2e80-\u9fff\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u;
// Accents drawn over the previous character, and what joins the emojis.
const NO_WIDTH_CHARS = /\p{Mark}|\u200b|\u200c|\u200d/u;

const charWidth = (char: string): number => {
  if (NO_WIDTH_CHARS.test(char)) return 0;
  if (NARROW_CHARS.test(char)) return NARROW;
  if (WIDE_CHARS.test(char)) return WIDE;
  return char !== char.toLowerCase() || /[mwMW@%]/.test(char) ? UPPERCASE : REGULAR;
};

export type MeasuredText = SizeType & {
  /** The height of a line. */
  fontHeight: number;
};

export type PreviewFont = {
  /** In the points a map stores. */
  size: number;
  bold: boolean;
};

export type MeasureText = (lines: readonly string[], font: PreviewFont) => MeasuredText;

export const estimateText: MeasureText = (lines, { size, bold }) => {
  const px = size * FONT_PT_TO_PX;
  const widths = lines.map((line) =>
    Array.from(line).reduce((total, char) => total + charWidth(char), 0),
  );
  return {
    width: Math.max(0, ...widths) * px * (bold ? BOLD : 1),
    height: lines.length * LINE_HEIGHT * px,
    fontHeight: LINE_HEIGHT * px,
  };
};

/** Cut by characters, and not by UTF-16 units, which would break an emoji. */
const shorten = (line: string): string => {
  const chars = Array.from(line);
  if (chars.length <= MAX_LINE_LENGTH) {
    return line;
  }
  const kept = chars.slice(0, MAX_LINE_LENGTH - 1).join('');
  return `${kept.trimEnd()}${ELLIPSIS}`;
};

/**
 * The lines a preview shows of a text.
 * @param wrap splits a line in those it takes, when the text has a width
 */
export const previewLines = (text: string, wrap?: (line: string) => string[]): string[] => {
  const written = text.split(/\r\n|\r|\n/);
  const lines = wrap ? written.flatMap(wrap) : written;
  const shown = lines.slice(0, MAX_LINES).map(shorten);
  const last = shown[MAX_LINES - 1];
  if (lines.length > MAX_LINES && last !== undefined && !last.endsWith(ELLIPSIS)) {
    shown[MAX_LINES - 1] = `${last}${ELLIPSIS}`;
  }
  return shown;
};
