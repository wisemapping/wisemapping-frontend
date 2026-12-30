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
import { Workspace as Workspace2D } from '@wisemapping/web2d';
import type {
  CustomEventMap,
  ElementEventListener,
  ElementClass,
  ElementPeer,
} from '@wisemapping/web2d';
import { $assert } from './util/assert';
import { isObjectTouch } from './util/objectTouch';
import { isContextMenuPress } from './util/platform';
import type ScreenManager from './ScreenManager';
import type SizeType from './SizeType';
import type CanvasElement from './CanvasElement';
import LayoutEventBus from './layout/LayoutEventBus';
import type PositionType from './PositionType';

const DEFAULT_VISIBILITY_PADDING = 80;

/** Elements a map load adds to the canvas before it lets the browser paint (its spinner). */
const RENDER_QUEUE_BATCH = 300;

/** How long to wait for a paint where animation frames don't run (a hidden tab). */
const NO_FRAME_TIMEOUT = 100;
const VISIBILITY_PADDING_RATIO = 0.08;
type BoundsType = { left: number; right: number; top: number; bottom: number };

/** How long animateViewport() takes, in milliseconds, unless told otherwise. */
const VIEWPORT_ANIMATION_MS = 450;

/**
 * What the canvas shows: its zoom (workspace units per screen pixel) and the workspace point
 * drawn at the container's top-left corner.
 */
export type ViewportType = { zoom: number; origin: PositionType };

/** Whether the person asked their system for less motion. */
const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Slow at both ends, fast in the middle. */
const easeInOut = (t: number): number => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

class Canvas {
  private _zoom: number;

  private _screenManager: ScreenManager;

  private _isReadOnly: boolean;

  private _containerSize: SizeType;

  private _workspace: Workspace2D;

  private _eventsEnabled: boolean;

  private _renderQueue: (ElementClass<ElementPeer> | CanvasElement)[];

  private _queueRenderEnabled: boolean;

  private _mouseMoveListener: ((event: Event) => void) | undefined;

  // Ends the pan in progress without treating it as a release (window blur, dispose) ...
  private _cancelPan: (() => void) | undefined;

  private _mouseDownListener: ((event: Event) => void) | undefined;

  // Stops observing the container size (registerEvents); undefined before or after.
  private _stopResizeObserver: (() => void) | undefined;

  private _resizeHandler: (() => void) | undefined;

  // Receives canvasPanned and canvasZoomed: the bus of the designer the canvas belongs to.
  private _layoutEventBus: LayoutEventBus;

  // The animateViewport() in progress: where it goes, and how to stop it. Undefined otherwise.
  private _viewportAnimation: { target: ViewportType; cancel: () => void } | undefined;

  constructor(
    screenManager: ScreenManager,
    zoom: number,
    isReadOnly: boolean,
    delayRenderQueue: boolean,
    layoutEventBus: LayoutEventBus = new LayoutEventBus(),
  ) {
    // Create a suitable container ...
    $assert(screenManager, 'Div container can not be null');
    $assert(zoom, 'zoom container can not be null');

    this._zoom = zoom;
    this._screenManager = screenManager;
    this._layoutEventBus = layoutEventBus;
    this._isReadOnly = isReadOnly;

    const divContainer = screenManager.getContainer();
    this._containerSize = {
      width: screenManager.getContainerWidth(),
      height: screenManager.getContainerHeight(),
    };
    // Initialize web2d workspace.
    const workspace = this._createWorkspace();
    this._workspace = workspace;

    // Append to the workspace...
    workspace.addItAsChildTo(divContainer);
    // Mouse positions map through the workspace screen matrix ...
    screenManager.setWorkspace(workspace);

    this.setZoom(zoom, true);
    this._renderQueue = [];
    this._eventsEnabled = false;
    this._queueRenderEnabled = delayRenderQueue;
    this._mouseMoveListener = undefined;
    this._cancelPan = undefined;
    this._mouseDownListener = undefined;
    this._stopResizeObserver = undefined;
  }

  /** Fits the viewport to the container's new size, keeping the zoom and the centre of the view. */
  adjustToContainer(): void {
    this.setZoom(this._zoom, false);
  }

  /** Handles a container resize instead of adjustToContainer(), or undefined for the default. */
  setResizeHandler(handler: (() => void) | undefined): void {
    this._resizeHandler = handler;
  }

  registerEvents() {
    // Called on every map load: the listeners must be registered only once ...
    if (!this._mouseDownListener) {
      // Register drag events ...
      this._registerDragEvents();

      // Readjust when the container is resized: by the window, or by the page layout around it
      // (a side panel opening), which a window resize listener missed (BL5-143) ...
      this._stopResizeObserver = this._workspace.observeResize(() => {
        if (this._resizeHandler) {
          this._resizeHandler();
        } else {
          this.adjustToContainer();
        }
      }, this._screenManager.getContainer());
    }
    this._eventsEnabled = true;
  }

  /**
   * Removes the listeners registered on the container, the workspace and every shape in it, stops
   * observing the container size, ends any pan in progress, and removes the workspace SVG from the
   * container: a designer built again on it adds its own.
   */
  dispose(): void {
    this._stopViewportAnimation();
    this.cancelPan();

    if (this._stopResizeObserver) {
      this._stopResizeObserver();
      this._stopResizeObserver = undefined;
    }

    if (this._mouseDownListener) {
      this._screenManager.removeEvent('mousedown', this._mouseDownListener);
      this._screenManager.removeEvent('touchstart', this._mouseDownListener);
      this._mouseDownListener = undefined;
    }
    this._eventsEnabled = false;

    // Every listener added to the workspace and the shapes in it, in one go ...
    this._workspace.dispose();
    this._workspace._getHtmlContainer().remove();
    this._screenManager.setWorkspace(undefined);
  }

  isReadOnly(): boolean {
    return this._isReadOnly;
  }

  private _createWorkspace(): Workspace2D {
    // Initialize workspace ...
    const browserVisibleSize = this._screenManager.getVisibleBrowserSize();
    const coordOriginX = -(browserVisibleSize.width / 2);
    const coordOriginY = -(browserVisibleSize.height / 2);

    const workspaceProfile = {
      width: `${this._containerSize.width}px`,
      height: `${this._containerSize.height}px`,
      coordSizeWidth: browserVisibleSize.width,
      coordSizeHeight: browserVisibleSize.height,
      coordOriginX,
      coordOriginY,
      fillColor: 'transparent',
      strokeWidth: 0,
    };

    return new Workspace2D(workspaceProfile);
  }

  append(shape: ElementClass<ElementPeer> | CanvasElement): void {
    if (this._queueRenderEnabled) {
      this._renderQueue.push(shape);
    } else {
      this.appendInternal(shape);
    }
  }

  private appendInternal(shape: CanvasElement | ElementClass<ElementPeer>): void {
    if (typeof (shape as Partial<CanvasElement>).addToWorkspace === 'function') {
      (shape as CanvasElement).addToWorkspace(this);
    } else {
      this._workspace.append(shape as ElementClass<ElementPeer>);
    }
  }

  enableQueueRender(value: boolean): Promise<void> {
    this._queueRenderEnabled = value;

    let result = Promise.resolve();
    if (!value) {
      result = Canvas.afterNextPaint().then(() =>
        this.processRenderQueue(this._renderQueue.reverse(), RENDER_QUEUE_BATCH),
      );
    }
    return result;
  }

  /**
   * Resolves once the browser could paint: just after the next animation frame, or after a
   * timeout where frames don't run (a hidden tab, no requestAnimationFrame).
   *
   * A map load adds its elements in batches so that the page (the editor's loading spinner)
   * keeps painting. It used to wait 100 ms before the first batch and 30 ms after each one,
   * which made most of a load waiting; a frame is all a paint needs.
   */
  private static afterNextPaint(): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          clearTimeout(timeout);
          resolve();
        }
      };
      const timeout = setTimeout(finish, NO_FRAME_TIMEOUT);
      if (typeof requestAnimationFrame === 'function') {
        // The frame callback runs before the paint: continue in the task after it.
        requestAnimationFrame(() => setTimeout(finish, 0));
      }
    });
  }

  /** Adds the queued elements, a batch per paint, in the order they were queued (popped). */
  private processRenderQueue(
    renderQueue: (ElementClass<ElementPeer> | CanvasElement)[],
    batch: number,
  ): Promise<void> {
    try {
      for (let i = 0; i < batch; i++) {
        const elem = renderQueue.pop();
        if (elem === undefined) {
          break;
        }
        this.appendInternal(elem);
      }
    } catch (e) {
      return Promise.reject(e);
    }
    if (renderQueue.length === 0) {
      return Promise.resolve();
    }
    return Canvas.afterNextPaint().then(() => this.processRenderQueue(renderQueue, batch));
  }

  removeChild(shape: ElementClass<ElementPeer> | CanvasElement): void {
    if (typeof (shape as Partial<CanvasElement>).removeFromWorkspace === 'function') {
      (shape as CanvasElement).removeFromWorkspace(this);
    } else {
      this._workspace.removeChild(shape as ElementClass<ElementPeer>);
    }
  }

  /** Listens to the workspace: a native type gives its DOM event ('mousemove' a MouseEvent). */
  addEvent<K extends string>(type: K, listener: ElementEventListener<CustomEventMap, K>): void {
    this._workspace.addEvent(type, listener);
  }

  removeEvent<K extends string>(type: K, listener: ElementEventListener<CustomEventMap, K>): void {
    $assert(type, 'type can not be null');
    $assert(listener, 'listener can not be null');
    this._workspace.removeEvent(type, listener);
  }

  getSize(): SizeType {
    return this._workspace.getCoordSize();
  }

  setZoom(zoom: number, center = false): void {
    this._stopViewportAnimation();
    const workspace = this._workspace;

    const containerWidth = this._screenManager.getContainerWidth();
    const containerHeight = this._screenManager.getContainerHeight();
    const newVisibleAreaSize = { width: containerWidth, height: containerHeight };

    // - svg viewPort must fit container size with zoom adjustment
    const newCoordWidth = containerWidth * zoom;
    const newCoordHeight = containerHeight * zoom;

    let coordOriginX: number;
    let coordOriginY: number;
    if (center) {
      // Center and define a new center of coordinates ...
      coordOriginX = -(newVisibleAreaSize.width / 2) * zoom;
      coordOriginY = -(newVisibleAreaSize.height / 2) * zoom;
    } else {
      // Default behavior: Calculate the center of what the user actually sees in the workspace
      const oldCoordOrigin = workspace.getCoordOrigin();
      const oldCoordSize = workspace.getCoordSize();

      // The center of the visible area in workspace coordinates is:
      // The coordinate origin plus half the coordinate size (which represents the visible area)
      const visibleCenterX = oldCoordOrigin.x + oldCoordSize.width / 2;
      const visibleCenterY = oldCoordOrigin.y + oldCoordSize.height / 2;

      // Calculate new coordinate origin to keep this center point in the same place
      // after zoom change
      coordOriginX = visibleCenterX - newCoordWidth / 2;
      coordOriginY = visibleCenterY - newCoordHeight / 2;
    }

    this._applyViewport(zoom, coordOriginX, coordOriginY);
  }

  /**
   * Sets the zoom and pans so that `position` (in workspace coordinates) is drawn at
   * `screenPoint` (in pixels from the container's top-left corner).
   */
  setZoomAt(zoom: number, position: PositionType, screenPoint: PositionType): void {
    this._stopViewportAnimation();
    this._applyViewport(zoom, position.x - screenPoint.x * zoom, position.y - screenPoint.y * zoom);
  }

  /** The viewport that `position` drawn at `screenPoint` with `zoom` gives (see setZoomAt). */
  viewportAt(zoom: number, position: PositionType, screenPoint: PositionType): ViewportType {
    return {
      zoom,
      origin: { x: position.x - screenPoint.x * zoom, y: position.y - screenPoint.y * zoom },
    };
  }

  /** What the canvas shows now. */
  getViewport(): ViewportType {
    const origin = this._workspace.getCoordOrigin();
    return { zoom: this._zoom, origin: { x: origin.x, y: origin.y } };
  }

  /** Where the view is going: the end of the animation in progress, or the view itself. */
  getViewportTarget(): ViewportType {
    return this._viewportAnimation?.target ?? this.getViewport();
  }

  /** Shows `viewport` at once, stopping any animation. */
  setViewport(viewport: ViewportType): void {
    this._stopViewportAnimation();
    this._applyViewport(viewport.zoom, viewport.origin.x, viewport.origin.y);
  }

  /**
   * Glides to `target` over `duration` milliseconds: the centre of the view moves in a straight
   * line and the zoom changes at a steady rate (geometrically), so the motion reads as one camera
   * move. Another viewport change stops it where it is. It shows `target` at once where the
   * person asked for less motion, or where animation frames do not run.
   */
  animateViewport(target: ViewportType, duration = VIEWPORT_ANIMATION_MS): void {
    this._stopViewportAnimation();
    if (duration <= 0 || prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      this._applyViewport(target.zoom, target.origin.x, target.origin.y);
      return;
    }

    const width = this._screenManager.getContainerWidth();
    const height = this._screenManager.getContainerHeight();
    const centreOf = ({ zoom, origin }: ViewportType): PositionType => ({
      x: origin.x + (width * zoom) / 2,
      y: origin.y + (height * zoom) / 2,
    });
    const from = this.getViewport();
    const fromCentre = centreOf(from);
    const toCentre = centreOf(target);

    let start: number | undefined;
    let frame = 0;
    const step = (now: number): void => {
      start ??= now;
      const progress = Math.min((now - start) / duration, 1);
      const t = easeInOut(progress);
      const zoom = from.zoom * (target.zoom / from.zoom) ** t;
      const centre = {
        x: fromCentre.x + (toCentre.x - fromCentre.x) * t,
        y: fromCentre.y + (toCentre.y - fromCentre.y) * t,
      };
      if (progress < 1) {
        this._applyViewport(zoom, centre.x - (width * zoom) / 2, centre.y - (height * zoom) / 2);
        frame = requestAnimationFrame(step);
      } else {
        this._viewportAnimation = undefined;
        this._applyViewport(target.zoom, target.origin.x, target.origin.y);
      }
    };
    frame = requestAnimationFrame(step);
    this._viewportAnimation = { target, cancel: () => cancelAnimationFrame(frame) };
  }

  /** Whether animateViewport() is still moving the view. */
  isViewportAnimating(): boolean {
    return this._viewportAnimation !== undefined;
  }

  private _stopViewportAnimation(): void {
    this._viewportAnimation?.cancel();
    this._viewportAnimation = undefined;
  }

  /**
   * The one place the viewport changes zoom: the SVG fills the container, the viewBox is the
   * container scaled by `zoom` (workspace units per screen pixel), and the zoom kept here, the
   * screen manager's scale and the viewBox all agree.
   */
  private _applyViewport(zoom: number, coordOriginX: number, coordOriginY: number): void {
    const workspace = this._workspace;
    const containerWidth = this._screenManager.getContainerWidth();
    const containerHeight = this._screenManager.getContainerHeight();

    // - svg must fit container size. Go through the workspace so its size stays in sync: the inline
    // editor's font size is scaled by it (W-HTMLFONT).
    workspace.setSize(`${containerWidth}px`, `${containerHeight}px`);

    this._zoom = zoom;
    workspace.setCoordOrigin(coordOriginX, coordOriginY);
    workspace.setCoordSize(containerWidth * zoom, containerHeight * zoom);

    // Some changes in the screen. Let's fire an update event...
    this._screenManager.fireEvent('update');
    // Also fire LayoutEventBus event for canvas zooming
    this._layoutEventBus.fireEvent('canvasZoomed', { zoom });
  }

  getScreenManager(): ScreenManager {
    return this._screenManager;
  }

  setCoordOrigin(x: number, y: number): void {
    this._workspace.setCoordOrigin(x, y);
  }

  getCoordOrigin(): PositionType {
    return this._workspace.getCoordOrigin();
  }

  panBy(deltaX: number, deltaY: number): void {
    if (deltaX === 0 && deltaY === 0) return;
    this._stopViewportAnimation();
    const origin = this._workspace.getCoordOrigin();
    const newOriginX = origin.x + deltaX * this._zoom;
    const newOriginY = origin.y + deltaY * this._zoom;

    this._workspace.setCoordOrigin(newOriginX, newOriginY);
    this._screenManager.fireEvent('update');
    this._layoutEventBus.fireEvent('canvasPanned');
  }

  /** Ends the pan in progress, if any: what started it is not a click on the background either. */
  cancelPan(): void {
    this._cancelPan?.();
  }

  /**
   * As panBy, for a map that moves on its own while a topic is edited: what is open over the map
   * stays open.
   */
  shiftBy(deltaX: number, deltaY: number): void {
    this._stopViewportAnimation();
    const origin = this._workspace.getCoordOrigin();
    this._workspace.setCoordOrigin(origin.x + deltaX * this._zoom, origin.y + deltaY * this._zoom);
    this._layoutEventBus.fireEvent('canvasPanned');
  }

  setCoordSize(width: number, height: number): void {
    this._workspace.setCoordSize(width, height);
  }

  setZoomValue(zoom: number): void {
    this._zoom = zoom;
  }

  enableWorkspaceEvents(value: boolean) {
    this._eventsEnabled = value;
  }

  isWorkspaceEventsEnabled(): boolean {
    return this._eventsEnabled;
  }

  getSVGElement(): Element {
    return this._workspace.getSVGElement();
  }

  setBackgroundStyle(css: string): void {
    // A canvas that already left the page (disposed) has no container to style.
    const elem = this.getSVGElement().parentElement?.parentElement;
    elem?.setAttribute('style', css);
  }

  private _registerDragEvents() {
    const workspace = this._workspace;
    const screenManager = this._screenManager;
    const mWorkspace = this;
    let panUpdateScheduled = false;
    const schedulePanUpdate = () => {
      if (!panUpdateScheduled) {
        panUpdateScheduled = true;
        requestAnimationFrame(() => {
          this._layoutEventBus.fireEvent('canvasPanned');
          panUpdateScheduled = false;
        });
      }
    };

    const mouseDownListener = (event: Event) => {
      if (!this._mouseMoveListener) {
        if (mWorkspace.isWorkspaceEventsEnabled()) {
          // Don't prevent default on touchstart to allow node selection
          // Multi-touch (pinch-zoom) should not trigger panning
          if (event.type === 'touchstart') {
            const touchEvent = event as TouchEvent;
            if (touchEvent.touches.length > 1) {
              // Multi-touch detected (pinch), don't handle it - let browser handle zoom.
              // Checked before disabling workspace events, as nothing would re-enable them.
              return;
            }
          }

          // The left button pans, and its release with no move is a click on the background. The
          // middle button pans too, but its release is no click. The right button, a Ctrl press
          // on a Mac (its right click) and the back and forward buttons do neither: they open a
          // menu or navigate, and must not move the map or lose the selection.
          let isPrimaryPress = true;
          if (event.type === 'mousedown') {
            const button = (event as MouseEvent).button ?? 0;
            if ((button !== 0 && button !== 1) || isContextMenuPress(event as MouseEvent)) {
              return;
            }
            isPrimaryPress = button === 0;
            if (button === 1) {
              // A middle press starts the browser's autoscroll (Chrome on Windows and Linux),
              // which would take the moves of the pan. A left press is left to the browser.
              event.preventDefault();
            }
          }

          mWorkspace.enableWorkspaceEvents(false);

          const originalEvent = event;
          // The pan follows the pointer in screen pixels, scaled by the zoom (workspace units per
          // pixel). Mapping each move to workspace coordinates would read them through the very
          // viewBox the pan is moving, so the canvas would lag behind the pointer.
          const mouseDownPosition = screenManager.getClientPosition(originalEvent as MouseEvent);
          // The drag moves the view from where it is: an animation would fight it.
          this._stopViewportAnimation();
          const originalCoordOrigin = workspace.getCoordOrigin();

          // A tap on a topic or a relationship selects it through the mousedown the browser
          // emulates after the touch: its release is no click on the background.
          const isObjectTap = event.type === 'touchstart' && isObjectTouch(event);

          let wasDragged = false;
          const mouseMoveListener = (mouseMoveEvent: Event) => {
            const currentMousePosition = screenManager.getClientPosition(
              mouseMoveEvent as MouseEvent,
            );

            const offsetX = (currentMousePosition.x - mouseDownPosition.x) * this._zoom;
            const coordOriginX = -offsetX + originalCoordOrigin.x;

            const offsetY = (currentMousePosition.y - mouseDownPosition.y) * this._zoom;
            const coordOriginY = -offsetY + originalCoordOrigin.y;

            workspace.setCoordOrigin(coordOriginX, coordOriginY);

            // Change cursor.
            window.document.body.style.cursor = 'move';

            // Prevent default behavior for mouse and single-touch events
            // This prevents pull-to-refresh and text selection during drag
            if (mouseMoveEvent.type !== 'touchmove') {
              mouseMoveEvent.preventDefault();
            } else {
              const touchEvent = mouseMoveEvent as TouchEvent;
              if (touchEvent.touches.length === 1) {
                mouseMoveEvent.preventDefault();
              }
            }

            // Fire drag event ...
            screenManager.fireEvent('update');
            // Also fire LayoutEventBus event for canvas panning (throttled via requestAnimationFrame)
            schedulePanUpdate();
            wasDragged = true;
          };
          // Mouse events are listened on the document, so that a release outside the container
          // still ends the pan. Touch events always go to the element the touch started on.
          this._mouseMoveListener = mouseMoveListener;
          window.document.addEventListener('mousemove', mouseMoveListener);
          screenManager.addEvent('touchmove', mouseMoveListener);

          const endPan = (isRelease: boolean) => {
            // The listeners are all set together when the pan starts, before it can end.
            window.document.removeEventListener('mousemove', mouseMoveListener);
            window.document.removeEventListener('mouseup', mouseUpListener);
            screenManager.removeEvent('touchmove', mouseMoveListener);
            screenManager.removeEvent('touchend', mouseUpListener);
            screenManager.removeEvent('touchcancel', cancelPan);
            window.removeEventListener('blur', cancelPan);
            this._mouseMoveListener = undefined;
            this._cancelPan = undefined;
            window.document.body.style.cursor = 'default';

            mWorkspace.enableWorkspaceEvents(true);

            if (isRelease && !wasDragged && !isObjectTap && isPrimaryPress) {
              // With the modifiers of the press: a Ctrl or Cmd click keeps the selection.
              screenManager.fireEvent('click', originalEvent as UIEvent);
            }
          };
          // The button can be released where no mouseup reaches the page (another window) ...
          const cancelPan = () => endPan(false);
          this._cancelPan = cancelPan;

          // Register mouse up listeners ...
          const mouseUpListener = () => endPan(true);
          window.document.addEventListener('mouseup', mouseUpListener);
          screenManager.addEvent('touchend', mouseUpListener);
          screenManager.addEvent('touchcancel', cancelPan);
          window.addEventListener('blur', cancelPan);
        }
      } else {
        // A press while a pan is in progress (the release never reached the page, or a second
        // button or finger): end the pan, but it is not a release, so it must not fire a click.
        this._cancelPan?.();
      }
    };
    this._mouseDownListener = mouseDownListener;
    screenManager.addEvent('mousedown', mouseDownListener);
    screenManager.addEvent('touchstart', mouseDownListener);
  }

  ensureVisible(bounds: BoundsType, minPadding = DEFAULT_VISIBILITY_PADDING): boolean {
    const workspace = this._workspace;
    const origin = workspace.getCoordOrigin();
    const coordSize = workspace.getCoordSize();

    const computePadding = (length: number) => {
      const relativePadding = length * VISIBILITY_PADDING_RATIO;
      const desiredPadding = Math.max(relativePadding, minPadding);
      return Math.min(desiredPadding, length / 2);
    };

    const paddingX = computePadding(coordSize.width);
    const paddingY = computePadding(coordSize.height);

    const viewLeft = origin.x;
    const viewTop = origin.y;
    const viewRight = origin.x + coordSize.width;
    const viewBottom = origin.y + coordSize.height;

    const paddedLeft = viewLeft + paddingX;
    const paddedRight = viewRight - paddingX;
    const paddedTop = viewTop + paddingY;
    const paddedBottom = viewBottom - paddingY;

    const centerX = (bounds.left + bounds.right) / 2;
    const centerY = (bounds.top + bounds.bottom) / 2;

    const needsBothHorizontal = bounds.left < paddedLeft && bounds.right > paddedRight;
    const needsBothVertical = bounds.top < paddedTop && bounds.bottom > paddedBottom;

    let newOriginX = origin.x;
    if (needsBothHorizontal) {
      newOriginX = centerX - coordSize.width / 2;
    } else if (bounds.right > paddedRight) {
      newOriginX += bounds.right - paddedRight;
    } else if (bounds.left < paddedLeft) {
      newOriginX += bounds.left - paddedLeft;
    }

    let newOriginY = origin.y;
    if (needsBothVertical) {
      newOriginY = centerY - coordSize.height / 2;
    } else if (bounds.bottom > paddedBottom) {
      newOriginY += bounds.bottom - paddedBottom;
    } else if (bounds.top < paddedTop) {
      newOriginY += bounds.top - paddedTop;
    }

    if (newOriginX !== origin.x || newOriginY !== origin.y) {
      this._stopViewportAnimation();
      workspace.setCoordOrigin(newOriginX, newOriginY);
      this._screenManager.fireEvent('update');
      this._layoutEventBus.fireEvent('canvasPanned');
      return true;
    }
    return false;
  }

  /**
   * Pans the viewport so `position` (in workspace coordinates) sits exactly at
   * the centre of the visible area.
   *
   * This is the unconditional counterpart of `ensureVisible()`: that method only
   * pans when the bounds fall outside the padded viewport and then moves by the
   * smallest amount that brings them back in, which is the right behaviour for
   * keyboard navigation. Revealing a deep-linked node instead wants the node
   * parked in the middle of the screen regardless of where it already was.
   *
   * Returns true when the viewport actually moved.
   */
  centerOnPosition(position: PositionType): boolean {
    this._stopViewportAnimation();
    const workspace = this._workspace;
    const coordSize = workspace.getCoordSize();
    const origin = workspace.getCoordOrigin();

    const newOriginX = position.x - coordSize.width / 2;
    const newOriginY = position.y - coordSize.height / 2;
    if (newOriginX === origin.x && newOriginY === origin.y) {
      return false;
    }

    workspace.setCoordOrigin(newOriginX, newOriginY);
    this._screenManager.fireEvent('update');
    this._layoutEventBus.fireEvent('canvasPanned');
    return true;
  }

  getZoom() {
    return this._zoom;
  }

  /** The map position under a point of the page, in client pixels (as a mouse event gives them). */
  clientToWorld(clientX: number, clientY: number): PositionType {
    return this._workspace.clientToWorld(clientX, clientY);
  }

  /** Where a map position is on the page, in client pixels: the reverse of clientToWorld(). */
  worldToClient(x: number, y: number): PositionType {
    return this._workspace.worldToClient(x, y);
  }
}

export default Canvas;
