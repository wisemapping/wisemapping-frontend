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
import type PositionType from './PositionType';
import type StickyNote from './StickyNote';
import { isContextMenuPress } from './util/platform';

/** How far the pointer goes, in map units, before a press is a drag. */
const DRAG_DISTANCE = 5;

/**
 * Drags a sticky note with the mouse, or with a finger through the mouse events it sends. As a
 * topic, it stays where it was when the drag is cancelled: with Escape, or when the window loses the
 * focus.
 */
class StickyNoteDrag {
  private readonly _canvas: Canvas;

  private readonly _onStart: () => void;

  private readonly _onDrop: (note: StickyNote, position: PositionType) => void;

  private _dragged: { note: StickyNote; cancel: () => void } | undefined;

  constructor(
    canvas: Canvas,
    onStart: () => void,
    onDrop: (note: StickyNote, position: PositionType) => void,
  ) {
    this._canvas = canvas;
    this._onStart = onStart;
    this._onDrop = onDrop;
  }

  start(note: StickyNote, press: MouseEvent): void {
    // The other buttons, and the press of the context menu, only select.
    if (
      press.button !== 0 ||
      isContextMenuPress(press) ||
      !this._canvas.isWorkspaceEventsEnabled()
    ) {
      return;
    }
    this._canvas.enableWorkspaceEvents(false);
    const screen = this._canvas.getScreenManager();
    const from = screen.getWorkspaceMousePosition(press);
    const corner = note.getModel().getPosition();
    let dropAt: PositionType | undefined;

    const onMove = (event: MouseEvent) => {
      const at = screen.getWorkspaceMousePosition(event);
      const dx = at.x - from.x;
      const dy = at.y - from.y;
      if (!dropAt && Math.hypot(dx, dy) < DRAG_DISTANCE) {
        return;
      }
      if (!dropAt) {
        this._onStart();
      }
      dropAt = { x: corner.x + dx, y: corner.y + dy };
      note.showAt(dropAt);
      event.preventDefault();
    };
    const end = () => {
      this._dragged = undefined;
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onRelease);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', cancel);
      this._canvas.enableWorkspaceEvents(true);
    };
    const cancel = () => {
      end();
      if (dropAt) {
        note.showAt(note.getModel().getPosition());
      }
    };
    const onRelease = () => {
      end();
      if (dropAt) {
        this._onDrop(note, dropAt);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        cancel();
      }
    };

    this._dragged = { note, cancel };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onRelease);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', cancel);
  }

  /** Abandons the drag in progress, if there is one, or only if it is of that note. */
  cancel(note?: StickyNote): void {
    if (note === undefined || this._dragged?.note === note) {
      this._dragged?.cancel();
    }
  }
}

export default StickyNoteDrag;
