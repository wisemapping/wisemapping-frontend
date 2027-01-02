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
import type Mindmap from '../model/Mindmap';
import type NodeModel from '../model/NodeModel';
import type { LayoutType } from './LayoutType';
import { splitBySide } from './mindmap/mindmapSides';

/*
 * The orders of the topics in the data of a map, as the sorters of the layouts keep them for those
 * on a canvas: from zero, one after another, and in a mind map with those of each side of the
 * central topic apart, even on the right and odd on the left.
 */

const orderOf = (node: NodeModel): number => node.getOrder() ?? 0;

const hasSides = (mindmap: Mindmap, parent: NodeModel): boolean =>
  mindmap.getLayout() === 'mindmap' && parent.getType() === 'CentralTopic';

const sortByOrder = (nodes: readonly NodeModel[]): NodeModel[] =>
  [...nodes].sort((a, b) => orderOf(a) - orderOf(b));

/** Hangs a topic from another one, at an order: those from there on make room for it. */
export const connectAt = (
  mindmap: Mindmap,
  parent: NodeModel,
  node: NodeModel,
  order: number | undefined,
): void => {
  const all = parent.getChildren();
  const wanted = order ?? all.length;
  const step = hasSides(mindmap, parent) ? 2 : 1;
  // Those among which it goes.
  const siblings = step === 1 ? all : all.filter((child) => orderOf(child) % 2 === wanted % 2);
  const first = step === 1 ? 0 : wanted % 2;
  const end = first + siblings.length * step;
  const place = Number.isFinite(wanted) && wanted >= 0 ? Math.min(wanted, end) : end;
  siblings
    .filter((child) => orderOf(child) >= place)
    .forEach((child) => child.setOrder(orderOf(child) + step));
  node.connectTo(parent);
  node.setOrder(place);
};

/** Those after a topic that is about to leave its parent take its place. */
export const closeGap = (mindmap: Mindmap, node: NodeModel): void => {
  const parent = node.getParent();
  if (!parent) {
    return;
  }
  const order = orderOf(node);
  const step = hasSides(mindmap, parent) ? 2 : 1;
  parent
    .getChildren()
    .filter((child) => orderOf(child) > order && (orderOf(child) - order) % step === 0)
    .forEach((child) => child.setOrder(orderOf(child) - step));
};

/** Numbers the topics of a branch that comes from elsewhere, as its canvas or its document had them. */
export const numberBranch = (node: NodeModel): void => {
  sortByOrder(node.getChildren()).forEach((child, index) => {
    child.setOrder(index);
    numberBranch(child);
  });
};

/** Gives the main topics the orders of another layout: each one orders them in its own way. */
export const changeLayoutOf = (mindmap: Mindmap, layout: LayoutType): void => {
  const previous = mindmap.getLayout();
  mindmap.setLayout(layout);
  const [central] = mindmap.getBranches();
  if (!central || layout === previous) {
    return;
  }
  const sorted = sortByOrder(central.getChildren());
  if (layout === 'mindmap') {
    // The first half on the right.
    const half = Math.ceil(sorted.length / 2);
    sorted.forEach((child, index) =>
      child.setOrder(index < half ? index * 2 : (index - half) * 2 + 1),
    );
    return;
  }
  // All but the tree read one side and then the other.
  const reads = layout !== 'tree' && previous === 'mindmap' ? splitBySide(sorted).flat() : sorted;
  reads.forEach((child, index) => child.setOrder(index));
};
