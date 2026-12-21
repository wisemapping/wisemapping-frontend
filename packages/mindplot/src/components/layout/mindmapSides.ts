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
 * The two sides of a mind map. A main topic has no side of its own: the parity of its order says
 * it. It is known here only, for the sorter, which places the topics, and the strategy.
 */

/** The side of the topic with that order: 1 for the right one, -1 for the left. */
export const sideOfOrder = (order: number | undefined): 1 | -1 => ((order ?? 0) % 2 === 0 ? 1 : -1);

/** The topics on the right side and those on the left one, each in the sequence they come in. */
export function splitBySide<T extends { getOrder(): number | undefined }>(
  topics: readonly T[],
): [right: T[], left: T[]] {
  return [
    topics.filter((topic) => sideOfOrder(topic.getOrder()) > 0),
    topics.filter((topic) => sideOfOrder(topic.getOrder()) < 0),
  ];
}
