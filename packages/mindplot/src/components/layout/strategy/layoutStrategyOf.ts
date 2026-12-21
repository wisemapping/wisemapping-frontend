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
import type { OrientationType } from '../LayoutType';
import type { LayoutStrategy } from './LayoutStrategy';
import ListStrategy from './ListStrategy';
import MindmapStrategy from './MindmapStrategy';
import TreeStrategy from './TreeStrategy';

// Keyed by the union, so the compiler reports an orientation without a strategy.
const LAYOUT_STRATEGIES: Record<OrientationType, LayoutStrategy> = {
  horizontal: new MindmapStrategy(),
  vertical: new TreeStrategy(),
  indented: new ListStrategy(),
};

/** The strategy of the layout that gives its topics `orientation`. */
export const layoutStrategyOf = (orientation: OrientationType): LayoutStrategy =>
  LAYOUT_STRATEGIES[orientation];

export default layoutStrategyOf;
