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
import type CommandContext from './CommandContext';
import type Mindmap from './model/Mindmap';

/**
 * A change that a person does. It only says what the map has after it: what goes to the canvas, to
 * the rest of the people and to the undo is worked out from that (see DesignerActionRunner), in the
 * same way as for a change that comes from somebody else.
 */
abstract class Command {
  private _id: number;

  static _uuid: number | undefined;

  private _discardDuplicated: string | undefined;

  constructor() {
    this._id = Command._nextUUID();
    this._discardDuplicated = undefined;
  }

  /**
   * Changes the data of the map.
   *
   * @param mindmap a copy of the map, to be changed. Its features are not: replace them.
   * @param canvas only to read what is shown and is not in the map, such as what the theme gives.
   * @throws when it can not be done. Nothing changes then.
   */
  abstract change(mindmap: Mindmap, canvas: CommandContext): void;

  /** What this person sees of the map and is not a change of it, before the change is shown. */
  prepare(_canvas: CommandContext): void {}

  /** The same, such as the selection, once it is shown. Also when nothing changed. */
  finish(_canvas: CommandContext): void {}

  getId(): number {
    return this._id;
  }

  static _nextUUID() {
    if (this._uuid === undefined) {
      this._uuid = 1;
    }
    this._uuid += 1;
    return this._uuid;
  }

  getDiscardDuplicated(): string | undefined {
    return this._discardDuplicated;
  }

  setDiscardDuplicated(value: string) {
    this._discardDuplicated = value;
  }

  /**
   * Called when this command has just been executed right after a command with the same
   * discardDuplicated key. Returning true means this command now also covers the previous
   * one (its undo restores the state before both), so the previous one can be dropped.
   */
  mergeWith(_previous: Command): boolean {
    return false;
  }
}

export default Command;
