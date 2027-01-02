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
import type ChildrenSorterStrategy from './ChildrenSorterStrategy';

/**
 * The sorters of a layout, which are what it is made of: a layout can not be defined without them
 * (see AbstractLayout), and only it gives them to its topics, always the two together.
 */
type LayoutSorters<Sorter extends ChildrenSorterStrategy = ChildrenSorterStrategy> = {
  /** Places the main topics around the central one. */
  readonly central: Sorter;

  /** Places the children of every other topic, the floating ones included. */
  readonly topic: Sorter;
};

/** The sorters of a layout that treats the central topic as any other. */
export const sameSorter = <Sorter extends ChildrenSorterStrategy>(
  sorter: Sorter,
): LayoutSorters<Sorter> => ({ central: sorter, topic: sorter });

export default LayoutSorters;
