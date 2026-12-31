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

import type Canvas from './Canvas';
import layoutStrategyOf from './layout/strategy/layoutStrategyOf';
import { toTextWidth } from './textWidth';
import type Topic from './Topic';

/** The edge of the topic that is dragged. */
export type TopicEdge = 'left' | 'right';

/**
 * Changes the width of a topic with the mouse: its edge goes with the pointer, and the text wraps.
 * The map changes once, on release. Escape leaves it as it was.
 */
class TopicWidthDrag {
  private readonly _canvas: Canvas;

  private readonly _onDrop: (topic: Topic, width: number) => void;

  private _dragged: { topic: Topic; cancel: () => void } | undefined;

  constructor(canvas: Canvas, onDrop: (topic: Topic, width: number) => void) {
    this._canvas = canvas;
    this._onDrop = onDrop;
  }

  start(topic: Topic, edge: TopicEdge, press: MouseEvent): void {
    if (press.button !== 0 || !this._canvas.isWorkspaceEventsEnabled()) {
      return;
    }
    this.cancel();
    this._canvas.enableWorkspaceEvents(false);
    const screen = this._canvas.getScreenManager();
    const from = screen.getWorkspaceMousePosition(press).x;
    const original = topic.getModel().getTextWidth();
    const startWidth = original ?? topic.getOrBuildTextShape().getShapeWidth();
    const outwards = edge === 'right' ? 1 : -1;
    const perStep = layoutStrategyOf(topic.getOrientation()).widthPerStep(topic);
    let width = original;
    let pendingLayout: number | undefined;

    const show = (next: number | undefined): void => {
      topic.setTextWidth(next);
      topic.getLayoutEventBus().fireEvent('forceLayout');
    };
    const onMove = (event: MouseEvent): void => {
      const step = (screen.getWorkspaceMousePosition(event).x - from) * outwards;
      width = step === 0 ? original : toTextWidth(startWidth + step * perStep);
      event.preventDefault();
      // The whole map makes room for it: once per frame, however many moves there are in one.
      pendingLayout ??= requestAnimationFrame(() => {
        pendingLayout = undefined;
        show(width);
      });
    };
    const end = (): void => {
      this._dragged = undefined;
      if (pendingLayout !== undefined) {
        cancelAnimationFrame(pendingLayout);
      }
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onRelease);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', cancel);
      this._canvas.enableWorkspaceEvents(true);
      // The command changes the map from how it was.
      if (topic.getModel().getTextWidth() !== original) {
        show(original);
      }
    };
    const cancel = (): void => end();
    const onRelease = (): void => {
      end();
      if (width !== undefined && width !== original) {
        this._onDrop(topic, width);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        cancel();
      }
    };

    this._dragged = { topic, cancel };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onRelease);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', cancel);
  }

  /** Abandons the drag in progress, if there is one, or only if it is of that topic. */
  cancel(topic?: Topic): void {
    if (topic === undefined || this._dragged?.topic === topic) {
      this._dragged?.cancel();
    }
  }
}

export default TopicWidthDrag;
