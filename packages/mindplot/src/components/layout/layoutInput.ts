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
import type INodeModel from '../model/INodeModel';
import type PositionType from '../PositionType';

/*
 * What the layout is told of the topics of a map: the same for the canvas, which tells it topic by
 * topic as they are drawn, and for the preview, which has no canvas.
 */

/**
 * A model may have no position (getPosition() is then undefined). As the Tango loader does,
 * fall back to the closest ancestor position, or the origin, so the layout gets real numbers.
 */
export const initialPosition = (node: INodeModel): PositionType => {
  let model: INodeModel | undefined = node;
  while (model) {
    const position = model.getPosition();
    if (position) {
      return position;
    }
    model = model.getParent();
  }
  return { x: 0, y: 0 };
};

/**
 * The order to connect `child` with. A map may have topics without one: they take the next one
 * available, which is set on the child for future consistency.
 */
export const orderToConnect = (parent: INodeModel, child: INodeModel): number => {
  let order = child.getOrder();
  if (order === undefined) {
    order = parent.getChildren().filter((sibling) => sibling !== child).length;
    child.setOrder(order);
  }
  return order;
};

/** The children in the order they are connected in. */
export const childrenToConnect = <T extends { getOrder(): number | undefined }>(
  children: readonly T[],
): T[] => [...children].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));
