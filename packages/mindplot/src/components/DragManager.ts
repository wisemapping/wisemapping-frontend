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
import { $assert } from './util/assert';
import { isContextMenuPress } from './util/platform';
import type DragPivot from './DragPivot';
import DragTopic from './DragTopic';
import type EventBusDispatcher from './layout/EventBusDispatcher';
import type Topic from './Topic';
import type Canvas from './Canvas';

type DragEventType = 'startdragging' | 'dragging' | 'enddragging';

type DragListener = (event: MouseEvent, dragTopic: DragTopic) => void;

class DragManager {
  private _workspace: Canvas;

  private _isDragInProcess: boolean;

  private _eventDispatcher: EventBusDispatcher;

  private _listeners: Partial<Record<DragEventType, DragListener>>;

  private _mouseMoveListener: ((event: Event) => void) | undefined;

  private _mouseUpListener: ((event: Event) => void) | undefined;

  // Abandons the drag in progress: on window blur or Escape ...
  private _cancelListener: ((event: Event) => void) | undefined;

  private _keyDownListener: ((event: KeyboardEvent) => void) | undefined;

  private _dragPivot: DragPivot;

  private _guard: (topic: Topic) => boolean = () => true;

  private _mouseDownTime: number | undefined;

  private _mouseDownPosition: { x: number; y: number } | undefined;

  // Drag thresholds to prevent accidental dragging

  private static DRAG_TIME_THRESHOLD_MS = 100; // Minimum time before drag starts

  private static DRAG_DISTANCE_THRESHOLD = 5; // Minimum pixels moved before drag starts

  constructor(workspace: Canvas, eventDispatcher: EventBusDispatcher) {
    this._workspace = workspace;
    this._listeners = {};
    this._isDragInProcess = false;
    this._eventDispatcher = eventDispatcher;
    this._mouseDownTime = undefined;
    this._mouseDownPosition = undefined;
    this._cancelListener = undefined;
    this._keyDownListener = undefined;
    this._dragPivot = DragTopic.init(this._workspace);
  }

  /** @param guard whether a topic can be dragged now. */
  setGuard(guard: (topic: Topic) => boolean): void {
    this._guard = guard;
  }

  getDragPivot(): DragPivot {
    return this._dragPivot;
  }

  add(topic: Topic) {
    // The central topic has no drag shape (createDragNode throws for it): it can not be dragged ...
    if (topic.isCentralTopic()) {
      return;
    }

    // Add behaviour ...
    const workspace = this._workspace;
    const screen = workspace.getScreenManager();
    const dragManager = this;
    const me = this;
    const mouseDownListener = function mouseDownListener(event: Event) {
      // Only the main button drags a topic. The right click (a Ctrl press on a Mac) opens the
      // context menu, and the other buttons scroll or navigate: they may select the topic, which
      // the topic itself does, but no drag must wait for their next move. A plain Event, with no
      // button, is a press of the main button, as a MouseEvent defaults to ...
      const button = (event as MouseEvent).button ?? 0;
      if (button !== 0 || isContextMenuPress(event as MouseEvent)) {
        return;
      }
      if (workspace.isWorkspaceEventsEnabled()) {
        // Disable double drag...
        workspace.enableWorkspaceEvents(false);

        // Record mouse down time and position for drag threshold
        me._mouseDownTime = Date.now();
        const pos = screen.getWorkspaceMousePosition(event as MouseEvent);
        me._mouseDownPosition = { x: pos.x, y: pos.y };

        // Set initial position.
        const layoutManager = me._eventDispatcher.getLayoutManager();
        const dragNode: DragTopic = DragTopic.withPivot(me._dragPivot, () =>
          topic.createDragNode(layoutManager),
        );
        dragNode.setGrabPoint(me._mouseDownPosition);

        // Mouse events are listened on the document, so that a release outside the container
        // still ends the drag ...
        const { document } = window;

        // Register mouse move listener ...
        const mouseMoveListener = dragManager.buildMouseMoveListener(
          workspace,
          dragNode,
          dragManager,
        );
        document.addEventListener('mousemove', mouseMoveListener);

        // Register mouse up listeners ...
        const mouseUpListener = dragManager._buildMouseUpListener(workspace, dragNode, dragManager);
        document.addEventListener('mouseup', mouseUpListener);

        // The release may never reach the page if the window loses focus, and Escape abandons the
        // drag. Both leave the topic where it was ...
        const cancelListener = (cancelEvent: Event) =>
          me._endDrag(workspace, dragNode, cancelEvent, true);
        me._cancelListener = cancelListener;
        window.addEventListener('blur', cancelListener);
        me._keyDownListener = (keyEvent: KeyboardEvent) => {
          if (keyEvent.key === 'Escape') {
            cancelListener(keyEvent);
          }
        };
        document.addEventListener('keydown', me._keyDownListener);

        // Change cursor.
        window.document.body.style.cursor = 'move';
      }
    };
    topic.addEvent('mousedown', mouseDownListener);
  }

  /**
   * Abandons the drag in progress, if any, as Escape does: the topic stays where it was and the
   * document and window listeners are released. Called when the designer is disposed.
   */
  cancel(): void {
    if (this._cancelListener) {
      this._cancelListener(new Event('cancel'));
    }
  }

  remove() {
    throw new Error('Not implemented: DragManager.prototype.remove');
  }

  protected buildMouseMoveListener(
    workspace: Canvas,
    dragNode: DragTopic,
    dragManager: DragManager,
  ): (event: Event) => void {
    const screen = workspace.getScreenManager();
    const result = (event: Event) => {
      // The dragged topic was removed during the drag: cancel it instead of predicting against
      // nodes the layout no longer has (throws "node could not be found").
      if (dragNode.isDraggedTopicRemoved()) {
        dragManager._endDrag(workspace, dragNode, event, true);
        return;
      }

      if (!this._isDragInProcess) {
        // Check if drag threshold has been met
        const currentTime = Date.now();
        const timeSinceMouseDown = currentTime - (this._mouseDownTime || 0);

        const originalEvent = event;
        const currentPos = screen.getWorkspaceMousePosition(originalEvent as MouseEvent);

        let distanceMoved = 0;
        if (this._mouseDownPosition) {
          const dx = currentPos.x - this._mouseDownPosition.x;
          const dy = currentPos.y - this._mouseDownPosition.y;
          distanceMoved = Math.sqrt(dx ** 2 + dy ** 2);
        }

        // Only start drag if time threshold OR distance threshold is met
        const timeThresholdMet = timeSinceMouseDown >= DragManager.DRAG_TIME_THRESHOLD_MS;
        const distanceThresholdMet = distanceMoved >= DragManager.DRAG_DISTANCE_THRESHOLD;

        if (!timeThresholdMet && !distanceThresholdMet) {
          // Threshold not met yet, don't start dragging
          return;
        }

        // Somebody else may be working on it: a click would select it all the same.
        if (!this._guard(dragNode.getDraggedTopic())) {
          dragManager._endDrag(workspace, dragNode, event, true);
          return;
        }

        // Execute Listeners ..
        const startDragListener = dragManager._listeners.startdragging;
        if (startDragListener) {
          startDragListener(event as MouseEvent, dragNode);
        }

        // Add shadow node to the workspace.
        workspace.append(dragNode);
        this._isDragInProcess = true;
      }

      const originalEvent = event;
      const pos = screen.getWorkspaceMousePosition(originalEvent as MouseEvent);
      dragNode.setPosition(pos.x, pos.y);

      // Call mouse move listeners ...
      const dragListener = dragManager._listeners.dragging;
      if (dragListener) {
        dragListener(event as MouseEvent, dragNode);
      }

      event.preventDefault();
    };

    // allowed param reassign to avoid risks of existing code relying in this side-effect
    dragManager._mouseMoveListener = result;
    return result;
  }

  protected _buildMouseUpListener(
    workspace: Canvas,
    dragNode: DragTopic,
    dragManager: DragManager,
  ): (event: Event) => void {
    const result = (event: Event) => {
      dragManager._endDrag(workspace, dragNode, event, false);
    };
    dragManager._mouseUpListener = result;
    return result;
  }

  private _endDrag(workspace: Canvas, dragNode: DragTopic, event: Event, cancel: boolean) {
    $assert(dragNode.isDragTopic, 'dragNode must be an DragTopic');

    // Remove all the events.
    // Both listeners are set when the drag starts, before it can end.
    const { document } = window;
    if (this._mouseMoveListener) {
      document.removeEventListener('mousemove', this._mouseMoveListener);
    }
    if (this._mouseUpListener) {
      document.removeEventListener('mouseup', this._mouseUpListener);
    }
    if (this._cancelListener) {
      window.removeEventListener('blur', this._cancelListener);
    }
    if (this._keyDownListener) {
      document.removeEventListener('keydown', this._keyDownListener);
    }

    // Help GC
    this._mouseMoveListener = undefined;
    this._mouseUpListener = undefined;
    this._cancelListener = undefined;
    this._keyDownListener = undefined;

    workspace.enableWorkspaceEvents(true);
    // Change the cursor to the default.
    window.document.body.style.cursor = 'default';

    if (this._isDragInProcess) {
      // A cancelled drag still ends, so that listeners can restore their state, but it does not
      // move the topic ...
      // A topic removed during the drag can not be dropped either ...
      if (cancel || dragNode.isDraggedTopicRemoved()) {
        dragNode.cancel();
      }

      // Execute Listeners only if the node has been moved.
      const endDragListener = this._listeners.enddragging;
      if (endDragListener) {
        endDragListener(event as MouseEvent, dragNode);
      }

      // Remove drag node from the workspace.
      dragNode.removeFromWorkspace(workspace);

      this._isDragInProcess = false;
    } else {
      // Even if drag didn't fully start, ensure drag pivot is hidden
      // This handles cases where mouse up happens before threshold is met
      dragNode.setVisibility(false);
    }

    // Reset drag threshold trackers
    this._mouseDownTime = undefined;
    this._mouseDownPosition = undefined;
  }

  /**
   * enddragging is also fired when the drag is cancelled (window blur, Escape). The drag topic is
   * then cancelled: see DragTopic.isCancelled().
   */
  addEvent(type: DragEventType, listener: DragListener) {
    this._listeners[type] = listener;
  }
}

export default DragManager;
