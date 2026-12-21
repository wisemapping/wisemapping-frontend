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
import type Topic from '../../Topic';

/** The children of a topic, in the order of their rows. */
export const listChildren = (topic: Topic): Topic[] =>
  [...topic.getChildren()].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));

/** The topics of the branch of `root` that are on screen, from the top row to the bottom one. */
export const listRows = (root: Topic): Topic[] => {
  const rows: Topic[] = [];
  const visit = (topic: Topic): void => {
    rows.push(topic);
    if (!topic.areChildrenShrunken()) {
      listChildren(topic).forEach(visit);
    }
  };
  visit(root);
  return rows;
};
