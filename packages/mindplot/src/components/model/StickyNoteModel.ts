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
import type PositionType from '../PositionType';
import INodeModel from './INodeModel';

/** What of a sticky note may change. */
export const STICKY_NOTE_KEYS = ['text', 'color', 'position'] as const;

export type StickyNoteKey = (typeof STICKY_NOTE_KEYS)[number];

/**
 * A note stuck anywhere on the map: it hangs from no topic, and the layout does not move it. Its size
 * is that of its text, so it is not here.
 */
class StickyNoteModel {
  private readonly _id: number;

  private _text: string | undefined;

  private _color: string | undefined;

  // The top left corner: a note that grows while it is written stays where it is.
  private _position: PositionType;

  constructor(position: PositionType, id?: number) {
    // Two people who add one at the same time do not give the same id, as with topics.
    this._id = id ?? INodeModel._nextUUID();
    INodeModel.reserveId(this._id);
    this._position = StickyNoteModel.rounded(position);
  }

  // As it is saved, and without the negative zero, which is not the same as zero once compared.
  private static rounded({ x, y }: PositionType): PositionType {
    return { x: Math.round(x) + 0, y: Math.round(y) + 0 };
  }

  getId(): number {
    return this._id;
  }

  getText(): string | undefined {
    return this._text;
  }

  setText(text: string | undefined): void {
    this._text = text || undefined;
  }

  /** The background. Undefined for the usual one. */
  getColor(): string | undefined {
    return this._color;
  }

  setColor(color: string | undefined): void {
    this._color = color || undefined;
  }

  getPosition(): PositionType {
    return this._position;
  }

  setPosition(position: PositionType): void {
    this._position = StickyNoteModel.rounded(position);
  }

  /** What is not the same in another version of the note. */
  changedKeys(other: StickyNoteModel): StickyNoteKey[] {
    const { x, y } = this._position;
    const isSame: Record<StickyNoteKey, boolean> = {
      text: this._text === other._text,
      color: this._color === other._color,
      position: x === other._position.x && y === other._position.y,
    };
    return STICKY_NOTE_KEYS.filter((key) => !isSame[key]);
  }

  /** Takes what `keys` name from another version of the note. */
  take(other: StickyNoteModel, keys: readonly StickyNoteKey[] = STICKY_NOTE_KEYS): void {
    if (keys.includes('text')) {
      this._text = other._text;
    }
    if (keys.includes('color')) {
      this._color = other._color;
    }
    if (keys.includes('position')) {
      this._position = other._position;
    }
  }

  /** The same note, with its id, for another map. */
  clone(): StickyNoteModel {
    const result = new StickyNoteModel(this._position, this._id);
    result.take(this);
    return result;
  }
}

export default StickyNoteModel;
