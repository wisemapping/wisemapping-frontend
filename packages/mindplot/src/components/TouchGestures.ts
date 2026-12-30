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

import type { ViewportInsets } from './Designer';
import type Canvas from './Canvas';
import type PositionType from './PositionType';
import { type Grab, grabOf, isObjectTouch } from './util/objectTouch';
import isTouchDevice from './util/touchDevice';

/** How long a finger rests on a topic before it picks it up, in ms. */
const LONG_PRESS_MS = 400;

/** How far a finger moves, in pixels, before it is not a tap any more. */
const TAP_SLOP = 10;

/** The second tap of a double tap: how soon, in ms, and how near, in pixels. */
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DISTANCE = 30;

/** Dragging a topic this near an edge, in pixels, pans the map, by this much each frame. */
const EDGE_SIZE = 40;
const EDGE_PAN_STEP = 6;

/** What the gestures ask of the designer. */
export type TouchHost = {
  isReadOnly(): boolean;
  isMultiSelecting(): boolean;
  /** Shows the map with that zoom (kept in range), `position` drawn at `screenPoint`. */
  zoomAt(zoom: number, position: PositionType, screenPoint: PositionType): void;
  getViewportInsets(): ViewportInsets;
  editSelectedTopic(): void;
};

type Pinch = { distance: number; zoom: number; anchor: PositionType };

/** A finger that carries something, through the mouse events it sends. */
type Carry = { grab: Grab; from: PositionType; at: PositionType; moved: boolean; frame?: number };

type Tap = { time: number; at: PositionType };

const distanceOf = (a: PositionType, b: PositionType): number => Math.hypot(a.x - b.x, a.y - b.y);

const pointOf = (touch: Touch): PositionType => ({ x: touch.clientX, y: touch.clientY });

/**
 * What the fingers do on the canvas, besides the swipe that pans it (Canvas) and the tap that
 * selects (the mousedown the browser emulates):
 *
 * - two fingers zoom and pan, around the point between them;
 * - a finger that rests on a topic picks it up, and drags it as the mouse does. Near an edge the
 *   map pans under it;
 * - a finger drags the handles of a relationship at once;
 * - a double tap is a double click: it edits a topic, or adds one on the background.
 *
 * The drags and the double tap are sent as the mouse events the canvas already listens to, so
 * there is one way to move a topic, whatever moves it.
 */
class TouchGestures {
  private readonly _container: HTMLElement;

  private _pinch: Pinch | undefined;

  private _carry: Carry | undefined;

  private _longPress: number | undefined;

  private _start: (Tap & { grab: Grab | undefined; onObject: boolean }) | undefined;

  private _lastTap: (Tap & { target: Element | undefined }) | undefined;

  constructor(
    private readonly _host: TouchHost,
    private readonly _canvas: Canvas,
  ) {
    this._container = this._canvas.getScreenManager().getContainer();
    const options = { passive: false };
    this._container.addEventListener('touchstart', this._onStart, options);
    this._container.addEventListener('touchmove', this._onMove, options);
    this._container.addEventListener('touchend', this._onEnd, options);
    this._container.addEventListener('touchcancel', this._onCancel);
    this._container.addEventListener('contextmenu', this._onContextMenu);
    if (isTouchDevice()) {
      // The browser does nothing of its own with a finger on the map: no zoom of the page, no
      // text selected nor menu opened by one that rests on a topic.
      const { style } = this._container;
      style.touchAction = 'none';
      style.userSelect = 'none';
      style.setProperty('-webkit-user-select', 'none');
      style.setProperty('-webkit-touch-callout', 'none');
    }
  }

  dispose(): void {
    this._onCancel();
    this._container.removeEventListener('touchstart', this._onStart);
    this._container.removeEventListener('touchmove', this._onMove);
    this._container.removeEventListener('touchend', this._onEnd);
    this._container.removeEventListener('touchcancel', this._onCancel);
    this._container.removeEventListener('contextmenu', this._onContextMenu);
  }

  private _onStart = (event: TouchEvent): void => {
    this._stopLongPress();
    const [first, second] = [...event.touches];
    if (this._carry) {
      // Another finger does nothing while one carries a topic.
      event.preventDefault();
      return;
    }
    if (first && second) {
      this._start = undefined;
      this._lastTap = undefined;
      this._startPinch(pointOf(first), pointOf(second));
      event.preventDefault();
      return;
    }
    if (!first) {
      return;
    }

    const at = pointOf(first);
    const grab = this._host.isReadOnly() ? undefined : grabOf(event);
    this._start = { time: Date.now(), at, grab, onObject: isObjectTouch(event) };
    if (grab?.kind === 'handle') {
      this._pickUp(grab, at);
      event.preventDefault();
    } else if (grab && !this._host.isMultiSelecting()) {
      this._longPress = window.setTimeout(() => {
        this._longPress = undefined;
        // Told by touch, where the device can and the page may.
        if (navigator.userActivation?.hasBeenActive) {
          navigator.vibrate?.(10);
        }
        this._pickUp(grab, at);
      }, LONG_PRESS_MS);
    }
  };

  private _onMove = (event: TouchEvent): void => {
    const [first, second] = [...event.touches];
    if (!first) {
      return;
    }
    if (this._pinch && second) {
      this._movePinch(this._pinch, pointOf(first), pointOf(second));
      event.preventDefault();
      return;
    }
    const at = pointOf(first);
    if (this._carry) {
      this._moveCarried(this._carry, at);
      event.preventDefault();
      return;
    }
    if (this._start && distanceOf(at, this._start.at) > TAP_SLOP) {
      this._start = undefined;
      this._stopLongPress();
    }
  };

  private _onEnd = (event: TouchEvent): void => {
    this._stopLongPress();
    if (this._carry) {
      if (event.touches.length === 0) {
        this._drop(this._carry);
      }
      event.preventDefault();
      return;
    }
    if (this._pinch) {
      if (event.touches.length < 2) {
        this._pinch = undefined;
      }
      event.preventDefault();
      return;
    }
    const start = this._start;
    this._start = undefined;
    if (start && event.touches.length === 0 && Date.now() - start.time < LONG_PRESS_MS) {
      this._tapped(event, start);
    }
  };

  private _onCancel = (): void => {
    this._stopLongPress();
    this._start = undefined;
    this._pinch = undefined;
    if (this._carry) {
      this._stopEdgePan(this._carry);
      this._carry = undefined;
      // As Escape: the topic stays where it was.
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    }
  };

  /** Android asks for the menu of a finger that rests, and takes the touch away if it opens. */
  private _onContextMenu = (event: Event): void => {
    if (this._start || this._carry || this._pinch) {
      event.preventDefault();
    }
  };

  private _stopLongPress(): void {
    window.clearTimeout(this._longPress);
    this._longPress = undefined;
  }

  // Double tap ...

  private _tapped(event: TouchEvent, start: NonNullable<TouchGestures['_start']>): void {
    const target = start.grab?.element;
    const last = this._lastTap;
    const isSecond =
      last !== undefined &&
      last.target === target &&
      start.time - last.time < DOUBLE_TAP_MS &&
      distanceOf(last.at, start.at) < DOUBLE_TAP_DISTANCE;
    this._lastTap = isSecond ? undefined : { time: Date.now(), at: start.at, target };
    // A relationship, which has nothing to open, is not the background either.
    if (!isSecond || this._host.isReadOnly() || (start.onObject && !target)) {
      return;
    }
    // No click nor double click of the browser's own after this one.
    event.preventDefault();
    // The press is over for the canvas too, which takes no double click during one.
    this._canvas.cancelPan();
    this._send('dblclick', target ?? this._canvas.getSVGElement(), start.at);
    if (!target) {
      this._host.editSelectedTopic();
    }
  }

  // Pinch ...

  private _startPinch(a: PositionType, b: PositionType): void {
    this._canvas.cancelPan();
    const centre = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    this._pinch = {
      distance: Math.max(distanceOf(a, b), 1),
      zoom: this._canvas.getZoom(),
      anchor: this._canvas.clientToWorld(centre.x, centre.y),
    };
  }

  private _movePinch(pinch: Pinch, a: PositionType, b: PositionType): void {
    const { left, top } = this._container.getBoundingClientRect();
    const zoom = (pinch.zoom * pinch.distance) / Math.max(distanceOf(a, b), 1);
    this._host.zoomAt(zoom, pinch.anchor, {
      x: (a.x + b.x) / 2 - left,
      y: (a.y + b.y) / 2 - top,
    });
  }

  // Drag ...

  private _pickUp(grab: Grab, at: PositionType): void {
    this._canvas.cancelPan();
    this._start = undefined;
    this._lastTap = undefined;
    this._carry = { grab, from: at, at, moved: false };
    this._send('mousedown', grab.element, at);
  }

  private _moveCarried(carry: Carry, at: PositionType): void {
    carry.at = at;
    // A finger never rests quite still: until it goes somewhere, it only selected the topic.
    if (!carry.moved && carry.grab.kind === 'topic' && distanceOf(carry.from, at) <= TAP_SLOP) {
      return;
    }
    carry.moved = true;
    this._send('mousemove', document, at);
    if (carry.grab.kind === 'topic' && carry.frame === undefined) {
      this._panAtEdge(carry);
    }
  }

  private _drop(carry: Carry): void {
    this._stopEdgePan(carry);
    this._carry = undefined;
    this._send('mouseup', document, carry.at);
  }

  /** While the finger is at an edge of what can be seen of the map, the map goes on under it. */
  private _panAtEdge(carry: Carry): void {
    const rect = this._container.getBoundingClientRect();
    const insets = this._host.getViewportInsets();
    const side = (value: number, low: number, high: number): number => {
      if (value < low + EDGE_SIZE) {
        return -EDGE_PAN_STEP;
      }
      return value > high - EDGE_SIZE ? EDGE_PAN_STEP : 0;
    };
    const { x, y } = carry.at;
    const dx = side(x, rect.left + (insets.left ?? 0), rect.right - (insets.right ?? 0));
    const dy = side(y, rect.top + (insets.top ?? 0), rect.bottom - (insets.bottom ?? 0));
    if (dx === 0 && dy === 0) {
      delete carry.frame;
      return;
    }
    carry.frame = requestAnimationFrame(() => {
      this._canvas.panBy(dx, dy);
      this._send('mousemove', document, carry.at);
      this._panAtEdge(carry);
    });
  }

  private _stopEdgePan(carry: Carry): void {
    if (carry.frame !== undefined) {
      cancelAnimationFrame(carry.frame);
      delete carry.frame;
    }
  }

  private _send(type: string, target: EventTarget, { x, y }: PositionType): void {
    target.dispatchEvent(
      new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: window,
        clientX: x,
        clientY: y,
        button: 0,
        buttons: type === 'mouseup' ? 0 : 1,
      }),
    );
  }
}

export default TouchGestures;
