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

import { $msg } from './Messages';
import type { TopicEdge } from './TopicWidthDrag';
import { markGrabTouch } from './util/objectTouch';
import isTouchDevice from './util/touchDevice';

/**
 * How wide the handle is, in screen pixels: a finger needs more than a mouse. It ends before the
 * button that adds a topic, which starts 16 px from the topic.
 */
const WIDTH = 9;
const WIDTH_TOUCH = 14;

/** What is left between the handle and the topic, whose edge has the button that collapses it. */
const GAP = 1;

/** With less room than this past the edge, the handle does not go there. */
const MIN_WIDTH = 5;

const GRIP_WIDTH = 4;
const GRIP_HEIGHT = 18;

/** A topic drawn smaller than this has no handle: it would be all of it. */
const MIN_TOPIC_WIDTH = 30;

/** The outer edge of a topic, in the pixels of the container. */
export type EdgeBox = {
  edge: TopicEdge;
  x: number;
  top: number;
  width: number;
  height: number;
  /** How far the next topic is past the edge, if there is one. */
  room: number;
  /** Whether the button that collapses the branch is on that edge: the handle never covers it. */
  hasButton: boolean;
};

/**
 * Where the handle goes from left to right: past the edge, as wide as there is room for, or else on
 * the topic. Undefined where it does not fit.
 */
const handleSpan = ({
  edge,
  x,
  room,
  hasButton,
}: EdgeBox): { left: number; right: number } | undefined => {
  const full = isTouchDevice() ? WIDTH_TOUCH : WIDTH;
  const past = Math.min(full, room - GAP);
  const outwards = edge === 'right' ? 1 : -1;
  const span = (from: number, to: number) => ({
    left: Math.min(from, to),
    right: Math.max(from, to),
  });
  if (past >= MIN_WIDTH) {
    return span(x + outwards * GAP, x + outwards * (GAP + past));
  }
  return hasButton ? undefined : span(x, x - outwards * full);
};

/**
 * The handle on the outer edge of the selected topic: dragging it changes the width of its text, and
 * a double click makes the topic as wide as its text again. With a mouse, its grip shows while the
 * pointer is over the topic; on a touch screen, always.
 */
class TopicWidthHandle {
  private readonly _element: HTMLDivElement;

  private readonly _grip: HTMLDivElement;

  private _edge: TopicEdge = 'right';

  constructor(
    container: HTMLElement,
    /** What is drawn of the topic, for the pointer over it. */
    private readonly _topicNode: Element,
    zIndex: string,
    onDrag: (edge: TopicEdge, press: MouseEvent) => void,
    onReset: () => void,
  ) {
    const element = document.createElement('div');
    element.setAttribute('test-id', 'topic-width-handle');
    const tooltip = $msg('TOPIC_WIDTH_TOOLTIP');
    element.setAttribute('title', tooltip);
    element.setAttribute('aria-label', tooltip);
    Object.assign(element.style, {
      position: 'absolute',
      display: 'none',
      alignItems: 'center',
      cursor: 'ew-resize',
      zIndex,
    });

    const grip = document.createElement('div');
    Object.assign(grip.style, {
      boxSizing: 'border-box',
      width: `${GRIP_WIDTH}px`,
      borderRadius: `${GRIP_WIDTH / 2}px`,
      outline: '1px solid white',
      pointerEvents: 'none',
      transition: 'opacity 0.15s ease',
    });
    element.appendChild(grip);
    this._element = element;
    this._grip = grip;
    this.showGrip(isTouchDevice());

    element.addEventListener('mousedown', (event) => {
      // On the canvas it would start a pan, whose release unselects the topic.
      event.stopPropagation();
      event.preventDefault();
      onDrag(this._edge, event);
    });
    element.addEventListener('click', (event) => event.stopPropagation());
    element.addEventListener('dblclick', (event) => {
      event.stopPropagation();
      onReset();
    });
    element.addEventListener('touchstart', (event) =>
      markGrabTouch(event, { element, kind: 'handle' }),
    );
    if (!isTouchDevice()) {
      element.addEventListener('mouseenter', this._onOver);
      element.addEventListener('mouseleave', this._onOut);
      // Not mouseenter: the click that selects the topic comes with the pointer already over it.
      _topicNode.addEventListener('mousemove', this._onOver);
      _topicNode.addEventListener('mouseleave', this._onOut);
    }
    container.appendChild(element);
  }

  private _onOver = (): void => this.showGrip(true);

  private _onOut = (): void => this.showGrip(false);

  private showGrip(shown: boolean): void {
    this._grip.style.opacity = shown ? '1' : '0';
  }

  /** Places it on that edge, or hides it. */
  update(box: EdgeBox | undefined, color: string): void {
    const { style } = this._element;
    const span = box && box.width >= MIN_TOPIC_WIDTH ? handleSpan(box) : undefined;
    if (!box || !span) {
      style.display = 'none';
      return;
    }
    const { left, right } = span;
    this._edge = box.edge;
    style.display = 'flex';
    // The grip is at the edge, on whichever side of it the handle is.
    style.justifyContent = left < box.x ? 'flex-end' : 'flex-start';
    style.left = `${left}px`;
    style.top = `${box.top}px`;
    style.width = `${right - left}px`;
    style.height = `${box.height}px`;
    this._grip.style.height = `${Math.min(GRIP_HEIGHT, box.height * 0.6)}px`;
    this._grip.style.backgroundColor = color;
  }

  hide(): void {
    this._element.style.display = 'none';
  }

  dispose(): void {
    this._topicNode.removeEventListener('mousemove', this._onOver);
    this._topicNode.removeEventListener('mouseleave', this._onOut);
    this._element.remove();
  }
}

export default TopicWidthHandle;
