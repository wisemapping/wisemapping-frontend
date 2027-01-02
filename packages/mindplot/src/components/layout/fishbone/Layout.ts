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
import ContiguousLayout from '../ContiguousLayout';
import CentralSorter from './CentralSorter';
import type LayoutSorters from '../LayoutSorters';
import type ContiguousSorter from '../ContiguousSorter';
import TopicSorter from './TopicSorter';
import Strategy from './Strategy';

const fishboneSorters = (): LayoutSorters<ContiguousSorter> => {
  const central = new CentralSorter();
  return { central, topic: new TopicSorter(central) };
};

/** The fishbone, or Ishikawa: the causes, on slanted bones, of the effect in the central topic. */
class Layout extends ContiguousLayout {
  protected readonly sorters = fishboneSorters();

  readonly strategy = new Strategy();
}

export default Layout;
