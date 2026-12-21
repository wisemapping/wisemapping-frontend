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
import { $assert } from '../util/assert';
import AbstractBasicSorter from './AbstractBasicSorter';
import type RootedTreeSet from './RootedTreeSet';
import type Node from './Node';

/**
 * A sorter whose children have the orders 0..n-1, in the sequence they are laid out in: all of them
 * go on the same side, so there are no sides to encode in their orders. An insert that would leave
 * a gap is repaired, and reported.
 */
abstract class ContiguousSorter extends AbstractBasicSorter {
  /** Names the sorter in the errors it reports. */
  protected abstract readonly name: string;

  insert(treeSet: RootedTreeSet, parent: Node, child: Node, order: number): void {
    const children = this._getSortedChildren(treeSet, parent);

    // Validate and fix order if invalid
    let recovered = false;

    // Check for invalid order values
    if (!Number.isFinite(order) || order < 0) {
      console.error(
        `[${this.name}] Invalid order value detected - attempting recovery.\n` +
          `  Child ID: ${child.getId()}\n` +
          `  Parent ID: ${parent.getId()}\n` +
          `  Invalid order: ${order} (${typeof order})\n` +
          `  Current children count: ${children.length}\n` +
          `  Recovering by adjusting order to: ${children.length}`,
      );
      order = children.length;
      recovered = true;
    } else if (order > children.length) {
      // Check for gaps/holes in sequence
      console.error(
        `[${this.name}] Order discontinuity detected - attempting recovery.\n` +
          `  Child ID: ${child.getId()}\n` +
          `  Parent ID: ${parent.getId()}\n` +
          `  Requested order: ${order}\n` +
          `  Current children count: ${children.length}\n` +
          `  Max valid order: ${children.length}\n` +
          `  Existing children orders: [${children.map((c) => c.getOrder()).join(', ')}]\n` +
          `  Recovering by adjusting order to: ${children.length}`,
      );
      order = children.length;
      recovered = true;
    }

    // Check if existing children have discontinuous orders
    if (!recovered && children.length > 0) {
      const expectedOrders = children.map((_, idx) => idx);
      const actualOrders = children.map((c) => c.getOrder());
      const hasHoles = !expectedOrders.every((exp, idx) => exp === actualOrders[idx]);

      if (hasHoles) {
        console.error(
          `[${this.name}] Existing children have discontinuous orders - repairing.\n` +
            `  Parent ID: ${parent.getId()}\n` +
            `  Expected orders: [${expectedOrders.join(', ')}]\n` +
            `  Actual orders: [${actualOrders.join(', ')}]\n` +
            '  Repairing by reassigning sequential orders...',
        );
        // Fix existing children orders
        children.forEach((c, idx) => c.setOrder(idx));
      }
    }

    // Shift all elements after insertion point
    children.forEach((node, i) => {
      if (i >= order) {
        node.setOrder(i + 1);
      }
    });
    child.setOrder(order);
  }

  detach(treeSet: RootedTreeSet, node: Node): void {
    const parent = treeSet.getParent(node);
    $assert(parent !== undefined, 'cannot detach node with null parent');
    const children = this._getSortedChildren(treeSet, parent);
    const order = node.getOrder();
    $assert(order !== undefined, 'Node must have an order to be detached');
    // TypeScript doesn't understand $assert narrows the type, so we use non-null assertion
    $assert(children[order] === node, 'Node seems not to be in the right position');

    // Shift all nodes after the removed node
    const nodeOrder = node.getOrder();
    if (nodeOrder !== undefined) {
      children.slice(nodeOrder + 1).forEach((child) => {
        const childOrder = child.getOrder();
        if (childOrder !== undefined) {
          child.setOrder(childOrder - 1);
        }
      });
    }
    node.setOrder(0);
  }

  verify(treeSet: RootedTreeSet, node: Node): void {
    // Check that all orders are consistent
    const children = this._getSortedChildren(treeSet, node);

    children.forEach((child, i) => {
      $assert(child.getOrder() === i, 'missing order elements');
    });
  }

  /** All the children go on the same side. */
  getChildDirection(_treeSet: RootedTreeSet, _child: Node): 1 | -1 {
    return 1;
  }
}

export default ContiguousSorter;
