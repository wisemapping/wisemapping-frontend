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

/**
 * The children of a topic by their order, the one the layout sorts by: `getChildren()` may give
 * them in any other. Those without an order go last, in the sequence they came in, which keeps the
 * result stable for a branch that is mid-construction.
 */
const childrenByOrder = (parent: Topic): Topic[] =>
  [...parent.getChildren()].sort((a, b) => {
    const left = a.getOrder();
    const right = b.getOrder();
    if (left === undefined && right === undefined) return 0;
    if (left === undefined) return 1;
    if (right === undefined) return -1;
    return left - right;
  });

export default childrenByOrder;
