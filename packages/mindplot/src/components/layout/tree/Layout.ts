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
import type ChildrenSorterStrategy from '../ChildrenSorterStrategy';
import ContiguousLayout from '../ContiguousLayout';
import { sameSorter } from '../LayoutSorters';
import type Node from '../Node';
import Sorter from './Sorter';
import Strategy from './Strategy';

/** The tree: every topic is over its children, which sit side by side. */
class Layout extends ContiguousLayout {
  protected readonly sorters = sameSorter(new Sorter());

  readonly strategy = new Strategy();

  /** The same one, also from a mind map: it does not read one side after the other. */
  protected override orderFrom(_previousSorter: ChildrenSorterStrategy, children: Node[]): Node[] {
    return Layout.byOrder(children);
  }
}

export default Layout;
