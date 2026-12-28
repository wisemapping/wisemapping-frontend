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
import EventDispispatcher from '../EventDispatcher';
import type { RaphaelPaper } from './RootedTreeSet';
import RootedTreeSet from './RootedTreeSet';
import OriginalLayout from './OriginalLayout';
import TreeLayout from './TreeLayout';
import ListLayout from './ListLayout';
import type NodeLayout from './NodeLayout';
import ChangeEvent from './ChangeEvent';
import type SizeType from '../SizeType';
import type Node from './Node';
import type PositionType from '../PositionType';
import type LayoutEventType from './LayoutEventType';
import type ChildrenSorterStrategy from './ChildrenSorterStrategy';
import type { SorterPrediction } from './ChildrenSorterStrategy';

import { LAYOUT_ORIENTATION, type LayoutType, type OrientationType } from './LayoutType';

/** Snapshot captured when a node temporarily becomes a visual root in focus mode. */
export interface FocusLayoutSnapshot {
  rootId: number;
  parentId: number | undefined;
  originalPosition: PositionType;
  originalOrder: number | undefined;
  originalSorter: ChildrenSorterStrategy;
  childrenOrders: Array<{ id: number; order: number | undefined }>;
}

/** The events of the layout manager: 'change' sends each node the layout moved. */
type LayoutManagerEvents = Record<LayoutEventType, ChangeEvent>;

/**
 * A layout node as LayoutManager.find gives it: without its setters. The manager tracks what
 * changes through its own methods (see needsLayout); a node changed behind its back would not be
 * laid out by the next forceLayout.
 */
type NodeView = Omit<
  Node,
  | 'setShrunken'
  | 'setOrder'
  | 'resetPositionState'
  | 'resetOrderState'
  | 'setSize'
  | 'setPosition'
  | 'setSorter'
  | '_children'
  | '_parent'
>;

class LayoutManager extends EventDispispatcher<LayoutManagerEvents> {
  private _treeSet: RootedTreeSet;

  // Keyed by the union, so the compiler reports a layout type without a layout.
  private _layouts: Record<LayoutType, NodeLayout>;

  private _layoutType: LayoutType;

  // The central topic: the root created with the manager. Floating topics are roots too.
  private _rootNodeId: number;

  private _events: ChangeEvent[];

  // The pending change of each node in _events: a layout that is not flushed leaves its changes
  // for the next one to update.
  private _eventsById: Map<number, ChangeEvent>;

  // Whether something the layout depends on (the trees, the orders, sizes, shrink states and the
  // positions of the roots) changed since it last ran. The layout is idempotent: without such a
  // change it would move nothing (see needsLayout).
  private _changedSinceLayout = true;

  constructor(rootNodeId: number, rootSize: SizeType, layoutType: LayoutType = 'mindmap') {
    super();
    $assert(typeof rootNodeId === 'number', 'rootNodeId can not be null');
    $assert(rootSize, 'rootSize can not be null');

    this._treeSet = new RootedTreeSet();
    this._layouts = {
      mindmap: new OriginalLayout(this._treeSet),
      tree: new TreeLayout(this._treeSet),
      list: new ListLayout(this._treeSet),
    };
    this._layoutType = layoutType;
    this._rootNodeId = rootNodeId;

    const rootNode = this._getCurrentLayout().createNode(
      rootNodeId,
      rootSize,
      { x: 0, y: 0 },
      'root',
    );
    this._treeSet.setRoot(rootNode);
    this._events = [];
    this._eventsById = new Map();
  }

  private _getCurrentLayout(): NodeLayout {
    return this._layouts[this._layoutType];
  }

  updateNodeSize(id: number, size: SizeType): void {
    $assert(typeof id === 'number', 'id can not be null');

    const node = this._treeSet.find(id);
    const before = node.getSize();
    node.setSize(size);
    // Node.setSize ignores a change of half a pixel or less: the layout would not see it either.
    if (node.getSize() !== before) {
      this._changedSinceLayout = true;
    }
  }

  updateShrinkState(id: number, value: boolean): void {
    $assert(typeof id === 'number', 'id can not be null');
    $assert(typeof value === 'boolean', 'value can not be null');

    const node = this._treeSet.find(id);
    if (node.areChildrenShrunken() !== value) {
      node.setShrunken(value);
      this._changedSinceLayout = true;
    }
  }

  /** A node, to read: change it through the manager's methods, which needsLayout tracks. */
  find(id: number): NodeView {
    return this._treeSet.find(id);
  }

  /**
   * @param id
   * @param position
   * @throws will throw an error if id is null or undefined
   * @throws will throw an error if position is null or undefined
   * @throws will throw an error if the position's x property is null or undefined
   * @throws will throw an error if the position's y property is null or undefined
   */
  moveNode(id: number, position: PositionType) {
    $assert(typeof id === 'number', 'id cannot be null');
    $assert(position, 'position cannot be null');
    $assert(typeof position.x === 'number', 'x can not be null');
    $assert(typeof position.y === 'number', 'y can not be null');

    const node = this._treeSet.find(id);
    const before = node.getPosition();
    node.setPosition(position);
    if (node.getPosition() !== before) {
      this._changedSinceLayout = true;
    }
  }

  connectNode(parentId: number, childId: number, order: number) {
    this._getCurrentLayout().connectNode(parentId, childId, order);
    this._changedSinceLayout = true;

    return this;
  }

  disconnectNode(id: number): void {
    $assert(typeof id === 'number', 'id can not be null');
    this._getCurrentLayout().disconnectNode(id);
    this._changedSinceLayout = true;
  }

  /**
   * @param id
   * @param size
   * @param position
   * @throws will throw an error if id is null or undefined
   * @throws will throw an error if position is missing, or its x or y is not a finite number
   * @return this
   */
  addNode(id: number, size: SizeType, position: PositionType) {
    $assert(typeof id === 'number', 'id can not be null');
    $assert(
      position !== undefined && Number.isFinite(position.x) && Number.isFinite(position.y),
      'position must have finite x and y',
    );
    const result = this._getCurrentLayout().createNode(id, size, position, 'topic');
    this._treeSet.add(result);
    this._changedSinceLayout = true;

    return this;
  }

  removeNode(id: number): LayoutManager {
    const node = this._treeSet.find(id);

    // Is It connected ?
    if (this._treeSet.getParent(node)) {
      this.disconnectNode(id);
    }

    // Remove the all the branch ...
    this._treeSet.remove(id);
    this._changedSinceLayout = true;

    return this;
  }

  predict(
    parentId: number,
    nodeId: number | undefined,
    position: PositionType | undefined,
  ): SorterPrediction {
    const parent = this._treeSet.find(parentId);
    const node = nodeId !== undefined ? this._treeSet.find(nodeId) : undefined;
    const sorter = parent.getSorter();

    return sorter.predict(this._treeSet, parent, node, position);
  }

  /**
   * Order that inserts a new child of the parent right after its child with the given order.
   */
  getOrderAfter(parentId: number, order: number): number {
    const parent = this._treeSet.find(parentId);
    return parent.getSorter().getOrderAfter(order);
  }

  /** Orders for `count` new children of `parentId` added in one go (see the sorter). */
  getOrdersForNewChildren(parentId: number, count: number): number[] {
    const parent = this._treeSet.find(parentId);
    return parent.getSorter().getOrdersForNewChildren(this._treeSet, parent, count);
  }

  dump() {
    console.log(this._treeSet.dump());
  }

  plot(containerId: string, size = { width: 200, height: 200 }) {
    // this method is only used from tests that include Raphael

    const global = globalThis as typeof globalThis & {
      Raphael?: (container: string, width: number, height: number) => RaphaelPaper;
    };
    if (!global.Raphael) {
      console.warn('Raphael.js not found, exiting plot()');
      return undefined;
    }
    $assert(containerId, 'containerId cannot be null');
    const squaresize = 10;
    const canvas = global.Raphael(containerId, size.width, size.height);
    canvas.drawGrid(
      0,
      0,
      size.width,
      size.height,
      size.width / squaresize,
      size.height / squaresize,
    );
    this._treeSet.plot(canvas);

    return canvas;
  }

  /**
   * Whether a layout would do anything: something it depends on changed since it last ran, through
   * this manager, or a layout that was not flushed left changes to fire. find() gives the nodes
   * without their setters, so that they are not changed behind the manager's back.
   */
  needsLayout(): boolean {
    return this._changedSinceLayout || this._events.length > 0;
  }

  layout(flush?: boolean): LayoutManager {
    // File repositioning ...
    this._getCurrentLayout().layout();
    this._changedSinceLayout = false;

    // Collect changes ...
    this._collectChanges(this._treeSet.getTreeRoots());

    if (flush) {
      this._flushEvents();
    }

    return this;
  }

  /** The order of every topic that has one, by id, to give back to setLayoutType. */
  getOrders(): ReadonlyMap<number, number> {
    const result = new Map<number, number>();
    this._treeSet.traverse((node) => {
      const order = node.getOrder();
      if (order !== undefined) {
        result.set(node.getId(), order);
      }
    });
    return result;
  }

  /**
   * Lays the map out with another layout.
   * @param orders the orders the topics had in that layout (see getOrders), to go back to it. A
   * layout renumbers the topics, so they can not be worked out from the current ones: the order
   * of a main topic is also its side in a mind map.
   */
  setLayoutType(layoutType: LayoutType, orders?: ReadonlyMap<number, number>): void {
    if (this._layoutType !== layoutType) {
      this._layoutType = layoutType;

      // The new layout sets its own sorters and orders on the nodes of the previous one.
      this._getCurrentLayout().migrateFromLayout(this._rootNodeId);
      orders?.forEach((order, id) => this._treeSet.find(id).setOrder(order));

      // Trigger re-layout with new layout type
      this.layout(true);
    }
  }

  getLayoutType(): LayoutType {
    return this._layoutType;
  }

  getOrientation(): OrientationType {
    return LAYOUT_ORIENTATION[this._layoutType];
  }

  /**
   * Temporarily promotes `rootId` to a centered root node in the layout tree
   * and (in mindmap layout) distributes its direct children evenly on both sides
   * using OriginalLayout.BALANCED_SORTER. Does not modify Mindmap or NodeModel.
   */
  enterFocusRoot(rootId: number): FocusLayoutSnapshot | undefined {
    const node = this._treeSet.find(rootId, false);
    if (!node) {
      return undefined;
    }

    const parent = this._treeSet.getParent(node);
    const children = this._treeSet.getChildren(node);
    const pos = node.getPosition();

    const snapshot: FocusLayoutSnapshot = {
      rootId,
      parentId: parent?.getId(),
      originalPosition: { x: pos.x, y: pos.y },
      originalOrder: node.getOrder(),
      originalSorter: node.getSorter(),
      childrenOrders: children.map((child) => ({ id: child.getId(), order: child.getOrder() })),
    };

    if (parent) {
      this._treeSet.disconnect(rootId);
    }

    node.setPosition({ x: 0, y: 0 });

    if (this._layoutType === 'mindmap') {
      node.setSorter(OriginalLayout.BALANCED_SORTER);
      const sorted = [...children].sort((a, b) => (a.getOrder() ?? 0) - (b.getOrder() ?? 0));
      const midpoint = Math.ceil(sorted.length / 2);
      sorted.forEach((child, index) => {
        if (index < midpoint) {
          child.setOrder(index * 2);
        } else {
          child.setOrder((index - midpoint) * 2 + 1);
        }
      });
    }

    this._changedSinceLayout = true;
    return snapshot;
  }

  /**
   * Restores a node's original sorter, orders, position, and tree parent saved
   * by enterFocusRoot(). Safe if some nodes were deleted while in focus mode.
   */
  exitFocusRoot(snapshot: FocusLayoutSnapshot): void {
    const node = this._treeSet.find(snapshot.rootId, false);
    if (!node) {
      return;
    }

    node.setSorter(snapshot.originalSorter);
    node.setPosition({ x: snapshot.originalPosition.x, y: snapshot.originalPosition.y });
    if (snapshot.originalOrder !== undefined) {
      node.setOrder(snapshot.originalOrder);
    }

    snapshot.childrenOrders.forEach(({ id, order }) => {
      const child = this._treeSet.find(id, false);
      if (child && order !== undefined) {
        child.setOrder(order);
      }
    });

    if (snapshot.parentId !== undefined && !this._treeSet.getParent(node)) {
      const parent = this._treeSet.find(snapshot.parentId, false);
      if (parent) {
        this._treeSet.connect(snapshot.parentId, snapshot.rootId);
      }
    }

    this._changedSinceLayout = true;
  }

  private _flushEvents() {
    this._events.forEach((event) => {
      this.fireEvent('change', event);
    });
    this._events = [];
    this._eventsById.clear();
  }

  private _collectChanges(nodes: Node[]) {
    nodes.forEach((node) => {
      if (node.hasOrderChanged() || node.hasPositionChanged()) {
        // Find or create a event ...
        const id = node.getId();
        // A change left by a layout that was not flushed is queued already: update it only.
        let event = this._eventsById.get(id);
        if (!event) {
          event = new ChangeEvent(id);
          this._eventsById.set(id, event);
          this._events.push(event);
        }

        // Update nodes ...
        const nodeOrder = node.getOrder();
        if (nodeOrder !== undefined) {
          event.setOrder(nodeOrder);
        }
        event.setPosition(node.getPosition());

        node.resetPositionState();
        node.resetOrderState();
      }
      this._collectChanges(this._treeSet.getChildren(node));
    });
  }
}

export default LayoutManager;
