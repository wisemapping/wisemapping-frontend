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

import type { PositionType } from '@wisemapping/mindplot';
import type { ParticipantCursor } from '../../types/Collaboration';

/** The cursor of somebody else that is on the map now. */
export type ShownCursor = { cursorId: string; personId: string };

/**
 * The cursors of the others. The list of those on the map changes seldom and is React state; where
 * each one is changes many times a second, and its element listens to it directly.
 */
export class RemoteCursors {
  private readonly positions = new Map<string, PositionType>();

  /** The last position of each person: where a click on their avatar goes. */
  private readonly lastOf = new Map<string, PositionType>();

  private shown: ShownCursor[] = [];

  private highlighted: string | undefined;

  private readonly listeners = new Set<() => void>();

  private readonly moveListeners = new Map<string, Set<() => void>>();

  /** Called when a cursor appears or goes, or the highlighted person changes. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getShown = (): ShownCursor[] => this.shown;

  getHighlighted = (): string | undefined => this.highlighted;

  /** Calls the listener each time the cursor moves. */
  onMove(cursorId: string, listener: () => void): () => void {
    const listeners = this.moveListeners.get(cursorId) ?? new Set();
    listeners.add(listener);
    this.moveListeners.set(cursorId, listeners);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        this.moveListeners.delete(cursorId);
      }
    };
  }

  positionOf(cursorId: string): PositionType | undefined {
    return this.positions.get(cursorId);
  }

  /** Where the person is on the map: the last of their cursors that moved. */
  whereIs(personId: string): PositionType | undefined {
    return this.shown.some((cursor) => cursor.personId === personId)
      ? this.lastOf.get(personId)
      : undefined;
  }

  update({ cursorId, personId, position }: ParticipantCursor): void {
    if (!position) {
      this.hide((cursor) => cursor.cursorId === cursorId);
      return;
    }
    const isNew = !this.positions.has(cursorId);
    this.positions.set(cursorId, position);
    this.lastOf.set(personId, position);
    if (isNew) {
      this.shown = [...this.shown, { cursorId, personId }];
      this.changed();
    } else {
      this.moveListeners.get(cursorId)?.forEach((listener) => listener());
    }
  }

  /** Takes off the map the cursors of whoever left it. */
  keepOnly(personIds: string[]): void {
    this.hide((cursor) => !personIds.includes(cursor.personId));
  }

  highlight(personId: string | undefined): void {
    if (this.highlighted !== personId) {
      this.highlighted = personId;
      this.changed();
    }
  }

  private hide(matches: (cursor: ShownCursor) => boolean): void {
    const hidden = this.shown.filter(matches);
    if (hidden.length === 0) {
      return;
    }
    hidden.forEach(({ cursorId }) => this.positions.delete(cursorId));
    this.shown = this.shown.filter((cursor) => !matches(cursor));
    this.changed();
  }

  private changed(): void {
    this.listeners.forEach((listener) => listener());
  }
}
