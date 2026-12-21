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
/*
 * The measures of the list layout, shared by its sorter, which places the topics, and its strategy,
 * which draws the lines between them and reads where a topic is dropped.
 */

/** How far right of the left edge of a topic its children start. */
export const LIST_INDENT = 40;

/** Half the gap between a row and the next one. */
export const LIST_ROW_PADDING = 8;

/** The width of the curved lines, which taper off, before their stroke. */
export const LIST_LINE_WIDTH = 1;

/** Width of the mark that shows where a dragged topic would go: the drag pivot's. */
export const LIST_DROP_MARK_WIDTH = 50;

/**
 * How far right of the left edge of a topic of the given width the line to its children comes
 * down: half an indent, or the middle of a topic narrower than that.
 */
export const listSpineOffset = (width: number): number => Math.min(LIST_INDENT / 2, width / 2);
