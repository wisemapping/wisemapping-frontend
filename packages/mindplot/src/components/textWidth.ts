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
 * The width somebody gave to the text of a topic, which wraps at it. It is of the text and not of the
 * topic: an icon or another shape makes the topic wider, and the lines stay the same.
 */

/** Room for a few letters. */
export const MIN_TEXT_WIDTH = 40;

export const MAX_TEXT_WIDTH = 1000;

/** What a map may say. MindmapReader of the API has the same limits. */
export const isTextWidth = (value: number): boolean =>
  Number.isInteger(value) && value >= MIN_TEXT_WIDTH && value <= MAX_TEXT_WIDTH;

/** The nearest width that a text may have. */
export const toTextWidth = (value: number): number =>
  Math.min(MAX_TEXT_WIDTH, Math.max(MIN_TEXT_WIDTH, Math.round(value)));
